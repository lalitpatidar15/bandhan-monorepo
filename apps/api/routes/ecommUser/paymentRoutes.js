const crypto = require("crypto");
const express = require("express");
const razorpay = require("../../config/razorpay.js");
const auth = require("../../middlewares/auth.js");
const { requireRole } = require("../../middlewares/role.js");
const Payment = require("../../models/shared/Payment.js");
const Booking = require("../../models/shared/Booking.js");
const Service = require("../../models/shared/Service.js");
const Venue = require("../../models/shared/Venue.js");
const User = require("../../models/shared/User.js");
const { buildProductCartQuote } = require("../../services/checkoutService.js");
const { recordBookingEarnings } = require("../../services/vendorEarningsService.js");
const { createProductCheckoutKey, createBookingPaymentKey } = require("../../services/paymentIdempotency.js");

const router = express.Router();
const customerRoles = ["buyer", "admin", "eventOwner", "learner", "jobSeeker"];

function sendPaymentOrder(res, payment, quote) {
  return res.json({
    success: true,
    order: {
      id: payment.orderId,
      amount: Math.round(Number(payment.totalAmount) * 100),
      currency: payment.currency || "INR",
      receipt: payment.receipt,
    },
    quote,
  });
}

async function createPaymentOnce(paymentData) {
  try {
    return await Payment.create(paymentData);
  } catch (error) {
    if (error?.code !== 11000 || !paymentData.idempotencyKey) throw error;
    const existing = await Payment.findOne({
      userId: paymentData.userId,
      paymentFor: paymentData.paymentFor,
      idempotencyKey: paymentData.idempotencyKey,
    });
    if (!existing) throw error;
    return existing;
  }
}

router.get("/quote", auth, requireRole(...customerRoles), async (req, res) => {
  try {
    const quote = await buildProductCartQuote(req.user.id);
    res.json({ success: true, items: quote.items, quote: quote.summary });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode ? error.message : "Unable to prepare checkout quote",
    });
  }
});

router.post("/create-order", auth, requireRole(...customerRoles), async (req, res) => {
  try {
    if (!razorpay) {
      return res.status(503).json({ success: false, message: "Payment service not configured" });
    }

    const quote = await buildProductCartQuote(req.user.id);
    const idempotencyKey = createProductCheckoutKey({
      userId: req.user.id,
      cartId: quote.cartId,
      cartRevision: quote.cartRevision,
      items: quote.items,
      summary: quote.summary,
    });
    const existingPayment = await Payment.findOne({
      userId: req.user.id,
      paymentFor: "product_order",
      idempotencyKey,
    });
    if (existingPayment) {
      if (!["pending", "completed"].includes(existingPayment.status)) {
        return res.status(409).json({ success: false, message: "This checkout attempt cannot be reused" });
      }
      return sendPaymentOrder(res, existingPayment, existingPayment.metadata?.summary || quote.summary);
    }

    const currency = "INR";
    const receipt = `cart_${String(req.user.id).slice(-8)}_${Date.now()}`;
    const order = await razorpay.orders.create({
      amount: Math.round(quote.summary.total * 100),
      currency,
      receipt,
    });

    const paymentMethod = ["card", "upi", "wallet", "netbanking", "emi"].includes(req.body.paymentMethod)
      ? req.body.paymentMethod
      : "pending";
    const payment = await createPaymentOnce({
      userId: req.user.id,
      paymentFor: "product_order",
      idempotencyKey,
      subtotal: quote.summary.subtotal,
      platformFee: quote.summary.serviceFee,
      gst: quote.summary.tax,
      totalAmount: quote.summary.total,
      currency,
      paymentMethod,
      orderId: order.id,
      receipt: order.receipt || receipt,
      status: "pending",
      metadata: {
        cartId: quote.cartId,
        items: quote.items,
        summary: quote.summary,
        emiMonths: Number(req.body.emi?.months) || 0,
      },
    });

    return sendPaymentOrder(res, payment, payment.metadata?.summary || quote.summary);
  } catch (error) {
    console.error("Razorpay order creation failed:", error);
    res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode ? error.message : "Payment order creation failed",
    });
  }
});

router.post("/verify", auth, requireRole(...customerRoles), async (req, res) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ success: false, message: "Incomplete payment verification data" });
    }
    if (!process.env.RAZORPAY_KEY_SECRET) {
      return res.status(503).json({ success: false, message: "Payment service not configured" });
    }

    const payment = await Payment.findOne({
      userId: req.user.id,
      orderId: razorpay_order_id,
      paymentFor: "product_order",
    });
    if (!payment) return res.status(404).json({ success: false, message: "Payment order not found" });

    if (payment.status === "completed" && payment.transactionId === razorpay_payment_id) {
      return res.json({ success: true, message: "Payment already verified", paymentId: String(payment._id) });
    }

    const expected = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest("hex");
    const suppliedBuffer = Buffer.from(String(razorpay_signature));
    const expectedBuffer = Buffer.from(expected);
    const valid = suppliedBuffer.length === expectedBuffer.length && crypto.timingSafeEqual(suppliedBuffer, expectedBuffer);
    if (!valid) return res.status(400).json({ success: false, message: "Invalid payment signature" });
    if (!razorpay) return res.status(503).json({ success: false, message: "Payment service not configured" });

    const razorpayPayment = await fetchCapturedPayment(
      razorpay_payment_id,
      razorpay_order_id,
      payment.totalAmount,
      payment.currency
    );
    if (!razorpayPayment) {
      return res.status(409).json({ success: false, message: "Payment is not captured for this checkout order" });
    }

    payment.transactionId = razorpay_payment_id;
    payment.signature = razorpay_signature;
    payment.status = "completed";
    payment.paidAt = new Date();
    await payment.save();

    res.json({ success: true, message: "Payment verified successfully", paymentId: String(payment._id) });
  } catch (error) {
    console.error("Payment verification failed:", error);
    res.status(500).json({ success: false, message: "Payment verification failed" });
  }
});

router.get("/key", (_req, res) => {
  res.json({ key: process.env.RAZORPAY_KEY_ID });
});

function signatureIsValid(orderId, paymentId, signature) {
  const expected = crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");
  const supplied = Buffer.from(String(signature));
  const expectedBuffer = Buffer.from(expected);
  return supplied.length === expectedBuffer.length && crypto.timingSafeEqual(supplied, expectedBuffer);
}

async function fetchCapturedPayment(paymentId, orderId, totalAmount, currency) {
  if (!razorpay) return null;
  const payment = await razorpay.payments.fetch(paymentId);
  if (
    payment.status !== "captured" ||
    String(payment.order_id || "") !== String(orderId) ||
    Number(payment.amount) !== Math.round(Number(totalAmount) * 100) ||
    String(payment.currency || "") !== String(currency || "INR")
  ) {
    return null;
  }
  return payment;
}

async function resolveBookingProvider(booking) {
  if (booking.bookingType === "service") {
    const items = Array.isArray(booking.items) ? booking.items : [];
    if (!items.length) return null;
    const serviceIds = [...new Set(items
      .map((item) => String(item.serviceId?._id || item.serviceId || ""))
      .filter(Boolean))];
    const services = serviceIds.length
      ? await Service.find({ _id: { $in: serviceIds } }).select("_id sellerId title").lean()
      : [];
    const servicesById = new Map(services.map((service) => [String(service._id), service]));
    const vendorIds = [...new Set(items.map((item) => {
      const service = servicesById.get(String(item.serviceId?._id || item.serviceId || ""));
      return String(service?.sellerId || item.providerId || "");
    }).filter(Boolean))];
    if (!vendorIds.length || items.some((item) => {
      const service = servicesById.get(String(item.serviceId?._id || item.serviceId || ""));
      return !service?.sellerId && !item.providerId;
    })) return null;

    const providers = await User.find({ _id: { $in: vendorIds } }).select("fullName name").lean();
    const providersById = new Map(providers.map((provider) => [String(provider._id), provider]));
    if (vendorIds.some((vendorId) => !providersById.has(vendorId))) return null;
    const vendors = vendorIds.map((vendorId) => {
      const provider = providersById.get(vendorId);
      const service = services.find((entry) => String(entry.sellerId) === vendorId);
      return {
        vendorId,
        vendorName: provider?.fullName || provider?.name || service?.title || "Service provider",
        vendorType: "service",
      };
    });
    return { ...vendors[0], vendors };
  }

  const venue = await Venue.findById(booking.venueId).select("sellerId name").lean();
  if (venue?.sellerId) {
    const provider = await User.findById(venue.sellerId).select("fullName name").lean();
    const vendor = { vendorId: venue.sellerId, vendorName: provider?.fullName || provider?.name || venue.name || "Venue provider", vendorType: "venue" };
    return { ...vendor, vendors: [vendor] };
  }
  // Platform-owned venues have no external vendor; the admin receives the
  // venue share so the money is still attributed correctly.
  const admin = await User.findOne({ role: "admin" }).select("fullName name email").sort({ createdAt: 1 });
  if (!admin) return null;
  const vendor = { vendorId: admin._id, vendorName: admin.fullName || admin.name || "Bandhan Admin", vendorType: "venue" };
  return { ...vendor, vendors: [vendor] };
}

router.post("/booking/create-order", auth, requireRole(...customerRoles), async (req, res) => {
  try {
    if (!razorpay) return res.status(503).json({ success: false, message: "Payment service not configured" });
    const booking = await Booking.findOne({ _id: req.body.bookingId, userId: req.user.id });
    if (!booking) return res.status(404).json({ success: false, message: "Booking not found" });
    if (["paid", "refunded"].includes(String(booking.paymentStatus))) {
      return res.status(409).json({ success: false, message: "This booking is already paid" });
    }
    if (["cancelled"].includes(String(booking.status))) {
      return res.status(409).json({ success: false, message: "This booking was cancelled" });
    }
    const provider = await resolveBookingProvider(booking);
    if (!provider) {
      return res.status(409).json({ success: false, message: "This listing has no payment provider assigned" });
    }
    const amount = Number(booking.pricing?.total || 0);
    if (!(amount > 0)) return res.status(400).json({ success: false, message: "Booking has no payable amount" });

    const idempotencyKey = createBookingPaymentKey(booking._id);
    const existingPayment = await Payment.findOne({
      userId: req.user.id,
      paymentFor: "booking",
      idempotencyKey,
    });
    if (existingPayment) {
      if (!["pending", "completed"].includes(existingPayment.status)) {
        return res.status(409).json({ success: false, message: "This booking payment attempt cannot be reused" });
      }
      return sendPaymentOrder(res, existingPayment, existingPayment.metadata?.pricing || booking.pricing);
    }

    const receipt = `booking_${String(booking._id).slice(-8)}_${Date.now()}`;
    const order = await razorpay.orders.create({
      amount: Math.round(amount * 100),
      currency: "INR",
      receipt,
    });
    const payment = await createPaymentOnce({
      userId: req.user.id,
      paymentFor: "booking",
      idempotencyKey,
      subtotal: Number(booking.pricing?.subtotal || 0),
      platformFee: Number(booking.pricing?.serviceFee || 0),
      gst: Number(booking.pricing?.tax || 0),
      totalAmount: amount,
      currency: "INR",
      paymentMethod: ["card", "upi", "wallet", "netbanking", "emi"].includes(req.body.paymentMethod)
        ? req.body.paymentMethod
        : "pending",
      orderId: order.id,
      receipt: order.receipt || receipt,
      status: "pending",
      metadata: {
        bookingId: String(booking._id),
        bookingType: booking.bookingType,
        vendorId: String(provider.vendorId),
        vendorType: provider.vendorType,
        vendorName: provider.vendorName,
        vendors: provider.vendors.map((vendor) => ({
          ...vendor,
          vendorId: String(vendor.vendorId),
        })),
        pricing: booking.pricing,
      },
    });
    return sendPaymentOrder(res, payment, payment.metadata?.pricing || booking.pricing);
  } catch (error) {
    console.error("Booking payment order creation failed:", error);
    return res.status(500).json({ success: false, message: "Unable to create booking payment order" });
  }
});

router.post("/booking/verify", auth, requireRole(...customerRoles), async (req, res) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ success: false, message: "Incomplete payment verification data" });
    }
    if (!process.env.RAZORPAY_KEY_SECRET) {
      return res.status(503).json({ success: false, message: "Payment service not configured" });
    }
    if (!razorpay) return res.status(503).json({ success: false, message: "Payment service not configured" });
    const payment = await Payment.findOne({
      userId: req.user.id,
      orderId: razorpay_order_id,
      paymentFor: "booking",
    });
    if (!payment) return res.status(404).json({ success: false, message: "Booking payment order not found" });
    if (payment.status === "completed" && payment.transactionId === razorpay_payment_id) {
      const existingBooking = await Booking.findOne({ _id: payment.metadata?.bookingId, userId: req.user.id });
      if (!existingBooking) {
        return res.status(404).json({ success: false, message: "Booking not found for this payment" });
      }
      await recordBookingEarnings({ payment, booking: existingBooking });
      return res.json({ success: true, message: "Payment already verified", paymentId: String(payment._id) });
    }
    if (!signatureIsValid(razorpay_order_id, razorpay_payment_id, razorpay_signature)) {
      return res.status(400).json({ success: false, message: "Invalid payment signature" });
    }
    const razorpayPayment = await fetchCapturedPayment(
      razorpay_payment_id,
      razorpay_order_id,
      payment.totalAmount,
      payment.currency
    );
    if (!razorpayPayment) {
      return res.status(409).json({ success: false, message: "Payment is not captured for this booking order" });
    }

    payment.transactionId = razorpay_payment_id;
    payment.signature = razorpay_signature;
    payment.status = "completed";
    payment.paidAt = new Date();
    await payment.save();

    const booking = await Booking.findOne({ _id: payment.metadata?.bookingId, userId: req.user.id });
    if (!booking) return res.status(404).json({ success: false, message: "Booking not found for this payment" });
    booking.paymentStatus = "paid";
    booking.status = "confirmed";
    await booking.save();
    await recordBookingEarnings({ payment, booking });
    return res.json({ success: true, message: "Booking payment verified", paymentId: String(payment._id) });
  } catch (error) {
    console.error("Booking payment verification failed:", error);
    return res.status(500).json({ success: false, message: "Booking payment verification failed" });
  }
});

module.exports = router;
