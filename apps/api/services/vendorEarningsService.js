const VendorEarning = require("../models/shared/VendorEarning.js");
const Service = require("../models/shared/Service.js");
const Venue = require("../models/shared/Venue.js");
const { calculateCommission } = require("./commissionService.js");

const round2 = (value) => Math.round((Number(value) || 0) * 100) / 100;

function groupOrderItems(orderItems) {
  const groups = new Map();
  for (const item of orderItems || []) {
    const vendorType = ["service", "venue"].includes(item.itemType) ? item.itemType : "product";
    const key = `${vendorType}:${String(item.sellerId || item.providerId || "")}`;
    const group = groups.get(key) || {
      vendorId: item.sellerId || item.providerId,
      vendorType,
      vendorName: item.sellerName || "",
      gross: 0,
    };
    group.gross += Number(item.price || 0) * Number(item.quantity || 1);
    groups.set(key, group);
  }
  return [...groups.values()].filter((group) => group.vendorId);
}

async function recordProductOrderEarnings({ payment, orders, session }) {
  if (!payment || !Array.isArray(orders) || orders.length === 0) return [];
  const paidItems = Array.isArray(payment.metadata?.items) ? payment.metadata.items : [];
  const paidItemsByKey = new Map(
    paidItems.map((item) => [`${String(item.productId)}:${String(item.variant || "")}`, item])
  );
  const summary = payment.metadata?.summary || {};
  const shippingByProduct = new Map(
    paidItems.map((item) => [String(item.productId), Number(item.shippingCost || 0) * Number(item.quantity || 1)])
  );
  const subtotalBase = Number(summary.subtotal || 0) || 0;
  const serviceFee = Number(summary.serviceFee || 0) || 0;
  const tax = Number(summary.tax || 0) || 0;
  const docs = [];

  for (const order of orders) {
    const groups = groupOrderItems(order.items);
    for (const group of groups) {
      const weight = subtotalBase > 0 ? group.gross / subtotalBase : 1 / groups.length;
      let shipping = 0;
      let commission = 0;
      let commissionWeightedRate = 0;
      for (const item of order.items || []) {
        if (String(item.sellerId || item.providerId) === String(group.vendorId)) {
          shipping += shippingByProduct.get(String(item.productId)) || 0;
          const itemGross = Number(item.price || 0) * Number(item.quantity || 1);
          const paidItem = paidItemsByKey.get(`${String(item.productId)}:${String(item.variant || "")}`);
          const quotedCommission = Number(paidItem?.commission);
          const quotedRate = Number(paidItem?.commissionRate);
          if (paidItem && Number.isFinite(quotedCommission) && quotedCommission >= 0) {
            commission += quotedCommission;
            commissionWeightedRate += itemGross * (Number.isFinite(quotedRate) ? quotedRate : 0);
          } else {
            const calculated = await calculateCommission(paidItem?.category || item.category, itemGross);
            commission += calculated.commission;
            commissionWeightedRate += itemGross * calculated.rate;
          }
        }
      }
      commission = round2(commission);
      const commissionRate = group.gross > 0 ? commissionWeightedRate / group.gross : 0;
      docs.push({
        vendorId: group.vendorId,
        vendorType: group.vendorType,
        vendorName: group.vendorName || order.sellerName || "",
        orderId: order._id,
        paymentId: payment._id,
        razorpayPaymentId: payment.transactionId || "",
        buyerId: payment.userId,
        currency: payment.currency || "INR",
        grossAmount: round2(group.gross),
        commissionRate,
        commission,
        shippingPassThrough: round2(shipping),
        taxPassThrough: round2(tax * weight),
        platformServiceFeeShare: round2(serviceFee * weight),
        netPayable: round2(Math.max(0, group.gross - commission)),
        note: "Derived from captured product order payment",
      });
    }
  }

  if (!docs.length) return [];
  const existing = await VendorEarning.find({
    paymentId: payment._id,
    orderId: { $in: docs.map((doc) => doc.orderId) },
  })
    .select("orderId vendorId vendorType")
    .session(session || null)
    .lean();
  const seen = new Set(existing.map((entry) => `${entry.orderId}:${entry.vendorId}:${entry.vendorType}`));
  const fresh = docs.filter((doc) => !seen.has(`${doc.orderId}:${doc.vendorId}:${doc.vendorType}`));
  if (!fresh.length) return [];
  return VendorEarning.create(fresh, session ? { session } : {});
}

async function recordBookingEarnings({ payment, booking, session }) {
  if (!payment || !booking) return [];
  const bookingType = booking.bookingType === "service" ? "service" : "venue";
  const groups = new Map();

  if (bookingType === "venue") {
    const venueId = booking.venueId?._id || booking.venueId;
    const venue = venueId ? await Venue.findById(venueId).select("sellerId name venueType").lean() : null;
    const vendorId = venue?.sellerId || payment.metadata?.vendorId;
    if (!vendorId) throw new Error("Cannot record venue earnings without an assigned provider");
    const gross = round2(booking.pricing?.subtotal || 0);
    const commission = await calculateCommission(venue?.venueType || "venue", gross);
    groups.set(`${vendorId}:venue`, {
      vendorId,
      vendorType: "venue",
      vendorName: payment.metadata?.vendorName || venue?.name || "Venue provider",
      gross,
      commission: commission.commission,
      weightedRate: gross * commission.rate,
    });
  } else {
    const items = Array.isArray(booking.items) ? booking.items : [];
    const serviceIds = [...new Set(items
      .map((item) => String(item.serviceId?._id || item.serviceId || ""))
      .filter(Boolean))];
    const services = serviceIds.length
      ? await Service.find({ _id: { $in: serviceIds } }).select("sellerId title category").lean()
      : [];
    const servicesById = new Map(services.map((service) => [String(service._id), service]));

    for (const item of items) {
      const serviceId = String(item.serviceId?._id || item.serviceId || "");
      const service = servicesById.get(serviceId);
      const vendorId = service?.sellerId || item.providerId ||
        (items.length === 1 ? payment.metadata?.vendorId : null);
      if (!vendorId) throw new Error("Cannot record service earnings without an assigned provider");
      const gross = Number(item.priceAtTime || 0) * Number(item.quantity || 1);
      const commission = await calculateCommission(service?.category, gross);
      const key = `${vendorId}:service`;
      const group = groups.get(key) || {
        vendorId,
        vendorType: "service",
        vendorName: service?.title || item.title || "Service provider",
        gross: 0,
        commission: 0,
        weightedRate: 0,
      };
      group.gross += gross;
      group.commission += commission.commission;
      group.weightedRate += gross * commission.rate;
      groups.set(key, group);
    }

    if (!groups.size && payment.metadata?.vendorId) {
      const gross = round2(booking.pricing?.subtotal || 0);
      const commission = await calculateCommission("", gross);
      groups.set(`${payment.metadata.vendorId}:service`, {
        vendorId: payment.metadata.vendorId,
        vendorType: "service",
        vendorName: payment.metadata?.vendorName || "Service provider",
        gross,
        commission: commission.commission,
        weightedRate: gross * commission.rate,
      });
    }
  }

  const totalGross = [...groups.values()].reduce((sum, group) => sum + group.gross, 0);
  const docs = [...groups.values()].map((group) => {
    const weight = totalGross > 0 ? group.gross / totalGross : 1 / groups.size;
    const commission = round2(group.commission);
    return {
      vendorId: group.vendorId,
      vendorType: group.vendorType,
      vendorName: group.vendorName,
      bookingId: booking._id,
      paymentId: payment._id,
      razorpayPaymentId: payment.transactionId || "",
      buyerId: payment.userId,
      currency: payment.currency || "INR",
      grossAmount: round2(group.gross),
      commissionRate: group.gross > 0 ? group.weightedRate / group.gross : 0,
      commission,
      shippingPassThrough: 0,
      taxPassThrough: round2(Number(booking.pricing?.tax || 0) * weight),
      platformServiceFeeShare: round2(Number(booking.pricing?.serviceFee || 0) * weight),
      netPayable: round2(Math.max(0, group.gross - commission)),
      note: "Derived from captured service/venue booking payment",
    };
  });
  if (!docs.length) throw new Error("No service providers found for this paid booking");

  const existing = await VendorEarning.find({
    paymentId: payment._id,
    bookingId: booking._id,
    vendorId: { $in: docs.map((doc) => doc.vendorId) },
  })
    .session(session || null)
    .lean();
  const seen = new Set(existing.map((entry) => `${entry.vendorId}:${entry.vendorType}`));
  const fresh = docs.filter((doc) => !seen.has(`${doc.vendorId}:${doc.vendorType}`));
  if (!fresh.length) return [];
  return VendorEarning.create(fresh, session ? { session } : {});
}

async function recordRefund({ paymentId, orderId, bookingId, amount, refundId, session }) {
  if (!refundId) throw new Error("Refund ID is required for idempotent vendor ledger updates");
  const filter = { paymentId, status: { $ne: "refunded" } };
  if (orderId) filter.orderId = orderId;
  if (bookingId) filter.bookingId = bookingId;
  const earnings = await VendorEarning.find(filter).session(session || null);
  if (!earnings.length) return 0;
  const totalOutstanding = earnings.reduce(
    (sum, entry) => sum + Math.max(0, Number(entry.netPayable || 0) - Number(entry.refundedAmount || 0)),
    0
  );
  if (totalOutstanding <= 0) return 0;
  const refundable = Math.min(Number(amount) || 0, totalOutstanding);
  let updatedCount = 0;
  for (const entry of earnings) {
    const outstanding = Math.max(0, Number(entry.netPayable || 0) - Number(entry.refundedAmount || 0));
    const share = round2(refundable * (outstanding / totalOutstanding));
    const refundedAmount = round2(Number(entry.refundedAmount || 0) + share);
    const update = await VendorEarning.updateOne(
      {
        _id: entry._id,
        refundIds: { $ne: String(refundId) },
        refundedAmount: Number(entry.refundedAmount || 0),
      },
      {
        $inc: { refundedAmount: share },
        $addToSet: { refundIds: String(refundId) },
        $set: {
          status: refundedAmount >= Number(entry.netPayable || 0) - 0.01
            ? "refunded"
            : "partially_refunded",
        },
      },
      session ? { session } : undefined
    );
    updatedCount += update.modifiedCount || 0;
  }
  return updatedCount ? refundable : 0;
}

module.exports = {
  recordProductOrderEarnings,
  recordBookingEarnings,
  recordRefund,
};
