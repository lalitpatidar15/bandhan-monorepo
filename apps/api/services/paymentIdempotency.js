const crypto = require("node:crypto");

function createProductCheckoutKey({ userId, cartId, cartRevision, items, summary }) {
  const fingerprint = JSON.stringify({
    userId: String(userId),
    cartId: String(cartId),
    cartRevision: Number(cartRevision || 0),
    items,
    summary,
  });
  return `product:${crypto.createHash("sha256").update(fingerprint).digest("hex")}`;
}

function createBookingPaymentKey(bookingId) {
  return `booking:${String(bookingId)}`;
}

function createCoursePaymentKey(studentId, courseId) {
  return `course:${String(studentId)}:${String(courseId)}`;
}

module.exports = {
  createProductCheckoutKey,
  createBookingPaymentKey,
  createCoursePaymentKey,
};
