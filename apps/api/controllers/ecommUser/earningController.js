const Earning = require("../../models/shared/Earning.js");
const VendorEarning = require("../../models/shared/VendorEarning.js");
const Order = require("../../models/shared/Order.js");
const User = require("../../models/shared/User.js");
const Payment = require("../../models/shared/Payment.js");
const Course = require("../../models/student/Course.js");
const Settlement = require("../../models/shared/Settlement.js");
const { getAuthenticatedOwnerId, isAdmin } = require("../../utils/ownership.js");
const { calculateCommission } = require("../../services/commissionService.js");
const {
  calculateWithdrawableBalance,
  mergeVendorAndLegacyEarnings,
  toVendorTransaction,
} = require("../../services/earningsLedger.js");
const crypto = require("node:crypto");

function normalizeRange(value) {
  const normalized = String(value || "This Month").trim().toLowerCase();

  if (normalized === "today") return "Today";
  if (normalized === "this week" || normalized === "week") return "This Week";
  if (normalized === "this year" || normalized === "year") return "This Year";
  return "This Month";
}

function getRangeBounds(range) {
  const normalizedRange = normalizeRange(range);
  const now = new Date();
  const startOfDay = new Date(now);
  startOfDay.setHours(0, 0, 0, 0);

  const endOfDay = new Date(now);
  endOfDay.setHours(23, 59, 59, 999);

  if (normalizedRange === "Today") {
    return { start: startOfDay, end: endOfDay };
  }

  const start = new Date(now);
  if (normalizedRange === "This Week") {
    const day = start.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    start.setDate(start.getDate() + diff);
    start.setHours(0, 0, 0, 0);
    return { start, end: endOfDay };
  }

  if (normalizedRange === "This Year") {
    start.setMonth(0, 1);
    start.setHours(0, 0, 0, 0);
    return { start, end: endOfDay };
  }

  start.setDate(1);
  start.setHours(0, 0, 0, 0);
  return { start, end: endOfDay };
}

function buildSellerScope(req) {
  const userId = getAuthenticatedOwnerId(req) || req.user?.id || req.user?._id;
  const role = String(req.user?.role || "").toLowerCase();

  if (role === "admin" || !userId) {
    return { userId, role, filter: {} };
  }

  // Instructors are paid from course enrollments; their payments do not carry a
  // sellerId, so the authenticated id is the ownership key for both sources.
  const ownerFilter = role === "instructor"
    ? { $or: [{ sellerId: userId }, { instructorId: userId }] }
    : { sellerId: userId };

  return {
    userId,
    role,
    filter: ownerFilter,
    orderFilter: { $or: [{ sellerId: userId }, { "items.sellerId": userId }] },
  };
}

function buildDateFilter(range, fieldName = "transactionDate") {
  const { start, end } = getRangeBounds(range);
  return { [fieldName]: { $gte: start, $lte: end } };
}

async function loadEarningTransactions({ userId, role, filter, range }) {
  const dateFilter = range === "all" ? {} : buildDateFilter(range, "transactionDate");
  const legacyEarnings = await Earning.find({ ...filter, ...dateFilter })
    .populate({
      path: "userId",
      select: "name fullName nameEn email",
      strictPopulate: false,
    })
    .sort({ transactionDate: -1 })
    .lean();

  const vendorFilter = role === "admin" ? {} : { vendorId: userId };
  if (role === "instructor" || (!userId && role !== "admin")) {
    return { transactions: legacyEarnings, vendorEarnings: [] };
  }
  const vendorEarnings = await VendorEarning.find({
    ...vendorFilter,
    ...(range === "all" ? {} : buildDateFilter(range, "createdAt")),
  })
    .populate("buyerId", "name fullName nameEn email")
    .sort({ createdAt: -1 })
    .lean();

  return {
    transactions: mergeVendorAndLegacyEarnings(vendorEarnings, legacyEarnings),
    vendorEarnings,
  };
}

// Instructor payouts come from completed course payments, not from product
// orders. Resolve them through the courses owned by req.user.id.
async function getInstructorPayments(userId, range) {
  try {
    const courses = await Course.find({ instructorId: userId }).select("_id title").lean();
    if (!courses.length) return [];

    const courseTitles = new Map(courses.map((course) => [String(course._id), course.title || "Course"]));
    const paymentFilter = {
      courseId: { $in: [...courseTitles.keys()] },
      status: { $in: ["completed", "paid"] },
    };
    if (range !== "all") Object.assign(paymentFilter, buildDateFilter(range, "createdAt"));

    const payments = await Payment.find(paymentFilter)
      .populate({
        path: "userId",
        select: "name fullName nameEn email",
        strictPopulate: false,
      })
      .sort({ createdAt: -1 })
      .lean();

    return Promise.all(payments.map(async (payment) => {
      const amount = Number(payment.totalAmount || payment.amount || 0);
      const commission = payment.platformFee !== undefined && payment.platformFee !== null
        ? Number(payment.platformFee)
        : (await calculateCommission("Learning", amount)).commission;
      const net = Math.round((amount - commission) * 100) / 100;
      const courseId = payment.courseId?._id || payment.courseId;

      return {
        _id: payment._id,
        transactionId: payment.transactionId || payment.orderId || payment._id,
        sellerId: userId,
        serviceName: courseTitles.get(String(courseId)) || "Course",
        customerName: resolveCustomerName({ ...payment, userId: payment.userId || payment.studentId }),
        amount,
        commission,
        net,
        status: "Completed",
        transactionDate: payment.createdAt || new Date(),
        createdAt: payment.createdAt || new Date(),
      };
    }));
  } catch (error) {
    console.error("Unable to resolve instructor payments:", error);
    return [];
  }
}

// Safely extract customer name from User Population or Order Address
function resolveCustomerName(doc) {
  const user = doc.userId || doc.customerId || doc.user;
  if (user && typeof user === "object") {
    return user.name || user.fullName || user.nameEn || user.email || "Guest Customer";
  }
  if (doc.customerName && doc.customerName !== "Anonymous" && doc.customerName !== "Customer") {
    return doc.customerName;
  }
  if (doc.shippingAddress?.fullName) {
    return doc.shippingAddress.fullName;
  }
  if (doc.shippingAddress?.name) {
    return doc.shippingAddress.name;
  }
  return "Guest Customer";
}

function resolveOrderCategory(order) {
  return order?.category || order?.productCategory || order?.items?.[0]?.category || "";
}

async function orderToTransaction(order) {
  const amount = Number(order.amount || order.totalAmount || 0);
  const { commission, net } = await calculateCommission(resolveOrderCategory(order), amount);

  return {
    _id: order._id,
    transactionId: order.orderId || order._id,
    sellerId: order.sellerId,
    serviceName: order.service || order.productName || "Order",
    customerName: resolveCustomerName(order),
    amount,
    commission,
    net,
    status: order.orderStatus === "completed" || order.paymentStatus === "paid" ? "Completed" : "Pending",
    transactionDate: order.createdAt || order.updatedAt || new Date(),
    createdAt: order.createdAt || order.updatedAt || new Date(),
  };
}

async function toSummaryRecord(item) {
  const amount = Number(item.amount || 0);
  const fallback = await calculateCommission(resolveOrderCategory(item), amount);
  const commission = item.commission == null ? fallback.commission : Number(item.commission);
  const net = item.net == null ? fallback.net : Number(item.net);
  const status = String(item.status || item.orderStatus || "Pending");

  return {
    amount,
    commission,
    net,
    status,
    customerName: resolveCustomerName(item),
    createdAt: item.createdAt || item.transactionDate || item.updatedAt || new Date(),
  };
}

exports.getSummary = async (req, res) => {
  try {
    const { userId, role, filter, orderFilter } = buildSellerScope(req);
    const range = normalizeRange(req.query.range);
    const earningFilter = { ...filter, ...buildDateFilter(range, "transactionDate") };
    const orderQuery = {
      ...orderFilter,
      ...buildDateFilter(range, "createdAt"),
    };

    const loadedEarnings = await loadEarningTransactions({
      userId,
      role,
      filter: earningFilter,
      range,
    });
    let transactions = loadedEarnings.transactions;
    let source = loadedEarnings.vendorEarnings.length ? "vendor_earnings" : "earnings";

    if (!transactions.length && role === "instructor" && userId) {
      transactions = await getInstructorPayments(userId, range);
      source = "instructor_payments";
    }

    if (!transactions.length && userId) {
      const orders = await Order.find(orderQuery)
        .populate({
          path: "userId",
          select: "name fullName nameEn email",
          strictPopulate: false,
        })
        .sort({ createdAt: -1 })
        .lean();

      transactions = await Promise.all(orders.map(orderToTransaction));
      source = "orders";
    }

    const normalized = await Promise.all(transactions.map(toSummaryRecord));
    const totalEarnings = normalized.reduce((sum, item) => sum + item.net, 0);
    const orderRevenue = normalized.reduce((sum, item) => sum + item.amount, 0);
    const commission = normalized.reduce((sum, item) => sum + item.commission, 0);
    const allLegacyEarnings = await Earning.find(filter).lean();
    const allVendorEarnings = role === "instructor" || (!userId && role !== "admin")
      ? []
      : await VendorEarning.find(role === "admin" ? {} : { vendorId: userId }).lean();
    const instructorPayments = role === "instructor" && userId && allLegacyEarnings.length === 0
      ? await getInstructorPayments(userId, "all")
      : [];
    const settlements = await Settlement.find({
      ...(role === "admin" ? {} : { sellerId: userId }),
      status: { $nin: ["failed"] },
    }).select("netPayable status").lean();
    const payoutSummary = calculateWithdrawableBalance({
      vendorEarnings: allVendorEarnings,
      legacyEarnings: [...allLegacyEarnings, ...instructorPayments],
      settlements,
    });
    const pendingEarnings = normalized
      .filter((item) => String(item.status).toLowerCase() === "pending")
      .reduce((sum, item) => sum + item.net, 0);
    const pendingSettlements = settlements
      .filter((settlement) => ["pending", "processing"].includes(String(settlement.status).toLowerCase()))
      .reduce((sum, settlement) => sum + Number(settlement.netPayable || 0), 0);

    res.json({
      success: true,
      source,
      totalEarnings,
      availableBalance: payoutSummary.availableBalance,
      pendingPayouts: pendingEarnings + pendingSettlements,
      orderRevenue,
      commission,
      totalOrders: normalized.length,
    });
  } catch (error) {
    console.error("Error in getSummary", error);
    res.status(500).json({
      success: false,
      message: "Unable to load earnings summary",
    });
  }
};

exports.getTransactions = async (req, res) => {
  try {
    const { userId, role, filter, orderFilter } = buildSellerScope(req);
    const range = normalizeRange(req.query.range);
    const earningFilter = { ...filter, ...buildDateFilter(range, "transactionDate") };
    const orderQuery = {
      ...orderFilter,
      ...buildDateFilter(range, "createdAt"),
    };

    const loadedEarnings = await loadEarningTransactions({
      userId,
      role,
      filter: earningFilter,
      range,
    });
    let rawData = loadedEarnings.transactions;

    if (!rawData.length && role === "instructor" && userId) {
      rawData = await getInstructorPayments(userId, range);
    }

    if (!rawData.length && userId) {
      const orders = await Order.find(orderQuery)
        .populate({
          path: "userId",
          select: "name fullName nameEn email",
          strictPopulate: false,
        })
        .sort({ createdAt: -1 })
        .lean();

      rawData = await Promise.all(orders.map(orderToTransaction));
    }
    rawData = rawData.map((item) => ({
      ...item,
      customerName: item.customerName || resolveCustomerName(item),
    }));

    res.json({
      success: true,
      transactions: rawData,
    });
  } catch (error) {
    console.error("Error in getTransactions", error);
    res.status(500).json({
      success: false,
      message: "Unable to load earnings transactions",
    });
  }
};

exports.getRevenueChart = async (req, res) => {
  try {
    const { userId, role, filter } = buildSellerScope(req);
    const range = normalizeRange(req.query.range);
    const matchStage = { ...filter, ...buildDateFilter(range, "transactionDate") };

    let data;
    const loadedEarnings = await loadEarningTransactions({
      userId,
      role,
      filter: matchStage,
      range,
    });

    if (loadedEarnings.vendorEarnings.length) {
      const byMonth = new Map();
      for (const transaction of loadedEarnings.transactions) {
        const month = new Date(transaction.transactionDate || transaction.createdAt).getMonth() + 1;
        byMonth.set(month, (byMonth.get(month) || 0) + Number(transaction.net || 0));
      }
      data = [...byMonth.entries()]
        .sort(([left], [right]) => left - right)
        .map(([_id, revenue]) => ({ _id, revenue }));
    } else {
      data = await Earning.aggregate([
        { $match: matchStage },
        {
          $group: {
            _id: { $month: "$transactionDate" },
            revenue: { $sum: "$net" },
          },
        },
        { $sort: { _id: 1 } },
      ]);
    }

    if (!data.length && role === "instructor" && userId) {
      const payments = await getInstructorPayments(userId, range);
      const byMonth = new Map();
      for (const payment of payments) {
        const month = new Date(payment.transactionDate).getMonth() + 1;
        byMonth.set(month, (byMonth.get(month) || 0) + payment.net);
      }
      data = [...byMonth.entries()]
        .sort(([a], [b]) => a - b)
        .map(([_id, revenue]) => ({ _id, revenue }));
    }

    res.json({
      success: true,
      chart: data,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: "Chart loading failed" });
  }
};

exports.getCommissionBreakdown = async (req, res) => {
  try {
    const filter = isAdmin(req)
      ? { _id: req.params.id }
      : {
          _id: req.params.id,
          sellerId: req.user.id,
        };
    let data = await Earning.findOne(filter)
      .populate({
        path: "userId",
        select: "name fullName email",
        strictPopulate: false,
      })
      .lean();
    let vendorRecord = false;
    if (!data) {
      data = await VendorEarning.findOne({
        _id: req.params.id,
        ...(isAdmin(req) ? {} : { vendorId: req.user.id }),
      })
        .populate("buyerId", "name fullName nameEn email")
        .lean();
      vendorRecord = Boolean(data);
    }

    if (!data) {
      return res.status(404).json({ success: false, message: "Transaction not found" });
    }
    const breakdown = vendorRecord ? toVendorTransaction(data) : data;

    res.json({
      success: true,
      breakdown: {
        transactionId: breakdown.transactionId,
        customerName: breakdown.customerName || resolveCustomerName(breakdown),
        amount: breakdown.amount,
        commission: breakdown.commission,
        net: breakdown.net,
        gst: breakdown.gst,
        paymentGatewayFee: breakdown.paymentGatewayFee,
        discounts: breakdown.discounts,
        finalPayout: breakdown.net,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: "Failed to get breakdown" });
  }
};

exports.withdraw = async (req, res) => {
  try {
    const { userId, role, filter } = buildSellerScope(req);
    if (!userId) {
      return res.status(401).json({ success: false, message: "Authentication required" });
    }

    const idempotencyKey = String(req.get("Idempotency-Key") || req.body.idempotencyKey || "").trim();
    if (!idempotencyKey || idempotencyKey.length > 128) {
      return res.status(400).json({ success: false, message: "A valid idempotency key is required" });
    }
    const existingRequest = await Settlement.findOne({ sellerId: userId, idempotencyKey });
    if (existingRequest) {
      return res.status(200).json({
        success: true,
        message: "Withdrawal request was already submitted",
        data: existingRequest,
      });
    }

    const amount = Math.round(Number(req.body.amount || 0) * 100) / 100;
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ success: false, message: "Enter a withdrawal amount greater than 0" });
    }

    const lockId = crypto.randomUUID();
    const lockStartedAt = new Date();
    const lock = await User.findOneAndUpdate(
      {
        _id: userId,
        $or: [
          { payoutRequestLockExpiresAt: { $exists: false } },
          { payoutRequestLockExpiresAt: { $lte: lockStartedAt } },
        ],
      },
      {
        $set: {
          payoutRequestLockId: lockId,
          payoutRequestLockExpiresAt: new Date(lockStartedAt.getTime() + 120_000),
        },
      },
      { new: true }
    );
    if (!lock) {
      return res.status(409).json({ success: false, message: "Another payout request is being processed" });
    }

    try {
      const replayedRequest = await Settlement.findOne({ sellerId: userId, idempotencyKey });
      if (replayedRequest) {
        return res.status(200).json({
          success: true,
          message: "Withdrawal request was already submitted",
          data: replayedRequest,
        });
      }

      const legacyEarnings = await Earning.find(role === "instructor" ? filter : { sellerId: userId })
        .select("amount commission net status transactionId orderId")
        .lean();
      const vendorEarnings = role === "instructor"
        ? []
        : await VendorEarning.find({ vendorId: userId }).lean();
      const instructorPayments = role === "instructor" && legacyEarnings.length === 0
        ? await getInstructorPayments(userId, "all")
        : [];
      const settlements = await Settlement.find({
        sellerId: userId,
        status: { $nin: ["failed"] },
      }).select("netPayable").lean();
      const payoutSummary = calculateWithdrawableBalance({
        vendorEarnings,
        legacyEarnings: [...legacyEarnings, ...instructorPayments],
        settlements,
      });
      const mergedEarnings = mergeVendorAndLegacyEarnings(vendorEarnings, [
        ...legacyEarnings,
        ...instructorPayments,
      ]);
      const completedEarnings = mergedEarnings.filter(
        (earning) => String(earning.status || "").toLowerCase() === "completed"
      );
      const totalSales = completedEarnings.reduce((sum, earning) => sum + Number(earning.amount || 0), 0);
      const commissionDeducted = completedEarnings.reduce(
        (sum, earning) => sum + Number(earning.commission || 0),
        0
      );
      const availableBalance = payoutSummary.availableBalance;

      if (amount > availableBalance) {
        return res.status(400).json({
          success: false,
          message: `Amount exceeds your available balance of ₹${availableBalance.toLocaleString("en-IN")}`,
          availableBalance,
        });
      }

      const now = new Date();
      const period = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
      const paymentMethod = ["bank_transfer", "upi", "manual"].includes(req.body.paymentMethod)
        ? req.body.paymentMethod
        : "bank_transfer";
      const settlement = await Settlement.create({
        sellerId: userId,
        idempotencyKey,
        period,
        totalSales,
        commissionDeducted,
        netPayable: amount,
        orderCount: completedEarnings.length,
        status: "pending",
        paymentMethod,
        notes: String(req.body.notes || "Seller withdrawal request"),
      });

      return res.status(201).json({
        success: true,
        message: "Withdrawal request submitted",
        data: settlement,
        availableBalance: Math.max(0, Math.round((availableBalance - amount) * 100) / 100),
      });
    } catch (error) {
      if (error?.code === 11000) {
        const duplicateRequest = await Settlement.findOne({ sellerId: userId, idempotencyKey });
        if (duplicateRequest) {
          return res.status(200).json({
            success: true,
            message: "Withdrawal request was already submitted",
            data: duplicateRequest,
          });
        }
      }
      throw error;
    } finally {
      await User.updateOne(
        { _id: userId, payoutRequestLockId: lockId },
        { $unset: { payoutRequestLockId: "", payoutRequestLockExpiresAt: "" } }
      );
    }
  } catch (error) {
    console.error("Error in controllers/ecommUser/earningController.js withdraw:", error);
    res.status(500).json({ success: false, message: "Withdrawal failed" });
  }
};