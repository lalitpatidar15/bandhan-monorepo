const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const optionalAuth = require("../middlewares/optionalAuth.js");

const read = (relativePath) =>
  fs.readFileSync(path.join(__dirname, "..", relativePath), "utf8");

const section = (source, exportName) => {
  const start = source.indexOf(`exports.${exportName} =`);
  const end = source.indexOf("\nexports.", start + 1);
  return source.slice(start, end === -1 ? undefined : end);
};

test("optional authentication continues as a guest after an invalid token", () => {
  const originalError = console.error;
  const req = { headers: { authorization: "Bearer invalid-token" } };
  let nextCalls = 0;
  console.error = () => {};

  try {
    assert.doesNotThrow(() => optionalAuth(req, {}, () => { nextCalls += 1; }));
  } finally {
    console.error = originalError;
  }

  assert.equal(req.user, undefined);
  assert.equal(nextCalls, 1);
});

test("instructor analytics and review routes require instructor authentication", () => {
  const routes = read("routes/instructor/instructordashboardRoutes.js");
  for (const route of [
    'router.get("/:courseId/reviews",auth, requireRole("instructor")',
    'router.get("/:courseId/reviews/stats",auth, requireRole("instructor")',
    'router.put("/reply/:reviewId",auth, requireRole("instructor")',
  ]) {
    assert.ok(routes.includes(route), `Missing authorization on ${route}`);
  }
});

test("instructor course data is scoped to the authenticated course owner", () => {
  const source = read("controllers/Instructor/instructordashboardController.js");
  assert.match(source, /async function findOwnedCourse\(courseId, instructorId\)[\s\S]*Course\.findOne\(\{\s*_id:\s*courseId,\s*instructorId\s*\}\)/);
  for (const handler of [
    "getInstructorDashboard",
    "getStudentProgress",
    "updateStudentProgress",
    "getStudentDetails",
    "getReviews",
    "getReviewStats",
  ]) {
    const handlerSource = section(source, handler);
    assert.match(handlerSource, /findOwnedCourse\(/, `${handler} must verify course ownership`);
  }
  assert.match(source, /findOwnedCourse\(existingReview\.courseId, req\.user\.id\)/);
});

test("student payments and progress creation are scoped to the authenticated student", () => {
  const controller = read("controllers/Student/courseController.js");
  const routes = read("routes/student/courseRoutes.js");
  const paymentSource = section(controller, "getPayment");
  const progressSource = section(controller, "createProgress");

  assert.match(paymentSource, /Payment\.findOne\(\{\s*_id:\s*req\.params\.paymentId,\s*studentId:\s*req\.user\.id/);
  assert.match(routes, /post\("\/create-progress",\s*auth,\s*requireRole\("student"\)/);
  assert.match(progressSource, /Enrollment\.findOne\(\{\s*studentId:\s*req\.user\.id,\s*courseId/);
  assert.match(progressSource, /\$setOnInsert:\s*\{\s*studentId:\s*req\.user\.id/);
  assert.doesNotMatch(progressSource, /Progress\.create\(req\.body\)/);
});

test("authorization uses persisted account roles and rejects blocked portal accounts", () => {
  const source = read("middlewares/auth.js");
  assert.match(source, /role:\s*user\.role\s*\|\|\s*"buyer"/);
  assert.match(source, /doc\.accountStatus === "blocked"/);
  assert.match(source, /doc\.accountStatus === "banned"/);
});

test("seller registration completion requires an authenticated seller owner", () => {
  const routes = read("routes/ecommUser/authRoutes.js");
  const controller = read("controllers/ecommUser/authController.js");
  assert.match(routes, /"\/register\/:id",\s*auth,\s*requireRole\("seller"\)/);
  assert.doesNotMatch(routes, /router\.post\("\/register"/);
  assert.match(controller, /req\.user\.role !== "seller"[\s\S]*String\(req\.user\.id\) !== String\(user\._id\)/);
  assert.match(controller, /isProfileComplete:\s*\{\s*\$ne:\s*true\s*\}/);
});

test("inventory writes require a seller or admin and scope products to their owner", () => {
  const routes = read("routes/ecommUser/inventoryRoutes.js");
  const controller = read("controllers/ecommUser/inventoryController.js");
  assert.match(routes, /router\.put\("\/draft\/:id",\s*auth,\s*requireRole\("seller",\s*"admin"\)/);
  assert.match(routes, /"\/update-stock\/:id",\s*auth,\s*requireRole\("seller",\s*"admin"\)/);
  assert.match(section(controller, "saveDraft"), /sellerId:\s*req\.user\.id/);
  assert.match(section(controller, "updateStock"), /sellerId:\s*req\.user\.id/);
  assert.match(section(controller, "getProduct"), /PUBLIC_PRODUCT_VISIBILITY/);
});

test("package mutations require an administrator", () => {
  const routes = read("routes/ecommUser/packageRoutes.js");
  for (const method of ["post", "put", "delete"]) {
    const route = routes.match(new RegExp(`router\\.${method}\\([^\\n]+`))?.[0] || "";
    assert.match(route, /auth,\s*requireRole\("admin"\)/);
  }
});

test("user profile and earnings detail are scoped to the requester", () => {
  const userController = read("controllers/ecommUser/userController.js");
  const earningController = read("controllers/ecommUser/earningController.js");
  assert.match(section(userController, "updateUser"), /req\.user\.role !== "admin"[\s\S]*String\(req\.user\.id\) !== String\(id\)/);
  assert.match(section(earningController, "getCommissionBreakdown"), /sellerId:\s*req\.user\.id/);
  assert.doesNotMatch(section(earningController, "getCommissionBreakdown"), /userId:\s*req\.user\.id/);
});

test("split orders authorize either buyer or seller independently", () => {
  const controller = read("controllers/ecommUser/orderController.js");
  const lookup = controller.slice(controller.indexOf("async function findOrderForUser"));

  assert.match(lookup, /const isBuyer = String\(order\.buyerId \|\| ""\) === String\(user\.id\)/);
  assert.match(lookup, /const isSeller = String\(order\.sellerId \|\| ""\) === String\(user\.id\)/);
  assert.match(lookup, /user\.role !== "admin" && !isBuyer && !isSeller/);
});

test("seller settlement summaries and payout writes are correctly scoped", () => {
  const routes = read("routes/ecommUser/settlementRoutes.js");
  const summary = routes.slice(routes.indexOf('router.get("/summary"'));

  assert.match(routes, /router\.post\("\/", auth, requireRole\("admin"\)/);
  assert.match(routes, /router\.put\("\/:id", auth, requireRole\("admin"\)/);
  assert.match(summary, /if \(!isAdmin\(req\)\)\s*\{\s*filter\.sellerId = getAuthenticatedOwnerId\(req\) \|\| req\.user\?\.id;/);
});

test("seller earnings client uses implemented API routes and response shapes", () => {
  const api = read("../seller/lib/store/api/earningsApi.ts");

  assert.match(api, /url: "\/earnings\/transactions"/);
  assert.match(api, /transactions: Earning\[\]/);
  assert.match(api, /url: "\/settlements"/);
  assert.match(api, /body: \{[\s\S]*amount: body\.amount,[\s\S]*paymentMethod: body\.method/);
  assert.doesNotMatch(api, /\/api\/earnings/);
});

test("clients cannot create or override payout ledger records", () => {
  const routes = read("routes/ecommUser/earningRoutes.js");
  const controller = read("controllers/ecommUser/earningController.js");

  assert.doesNotMatch(routes, /router\.post\("\/create"/);
  assert.doesNotMatch(controller, /exports\.createTransaction/);
});

test("multi-vendor earnings use verified product commissions and all booking providers", () => {
  const earnings = read("services/vendorEarningsService.js");
  const payments = read("routes/ecommUser/paymentRoutes.js");

  assert.match(earnings, /paidItemsByKey/);
  assert.match(earnings, /calculateCommission\(paidItem\?\.category \|\| item\.category, itemGross\)/);
  assert.match(earnings, /for \(const item of items\)/);
  assert.match(earnings, /groups\.set\(key, group\)/);
  assert.match(payments, /const vendors = vendorIds\.map/);
  assert.match(payments, /vendors: provider\.vendors\.map/);
});

test("a return cannot be marked refunded until an approved order refund is recorded", () => {
  const routes = read("routes/ecommUser/returnRoutes.js");
  const controller = read("controllers/ecommUser/returnController.js");
  const handler = section(controller, "refundReturn");

  assert.match(routes, /router\.put\("\/refund\/:id", auth, requireRole\("admin"\)/);
  assert.match(handler, /data\.status !== "Approved"/);
  assert.match(handler, /Number\(order\.refundedAmount \|\| 0\) < Number\(data\.amount \|\| order\.amount \|\| 0\) - 0\.01/);
  assert.ok(handler.indexOf("refundedAmount") < handler.indexOf('data.status = "Refunded"'));
});

test("product and booking payment order creation reuses idempotent payment attempts", () => {
  const routes = read("routes/ecommUser/paymentRoutes.js");
  const paymentModel = read("models/shared/Payment.js");
  const cartModel = read("models/shared/Cart.js");
  const cartController = read("controllers/ecommUser/cartController.js");

  assert.match(routes, /createProductCheckoutKey\(/);
  assert.match(routes, /createBookingPaymentKey\(booking\._id\)/);
  assert.match(routes, /async function createPaymentOnce\(paymentData\)/);
  assert.match(routes, /error\?\.code !== 11000/);
  assert.match(routes, /async function fetchCapturedPayment/);
  assert.match(routes, /payment\.status !== "captured"/);
  assert.match(paymentModel, /idempotencyKey:[\s\S]*type: String/);
  assert.match(paymentModel, /index\(\{ idempotencyKey: 1 \}, \{ unique: true, sparse: true \}\)/);
  assert.match(cartModel, /revision: \{ type: Number, default: 0 \}/);
  assert.match(cartController, /cart\.revision = Number\(cart\.revision \|\| 0\) \+ 1/);
});

test("refund requests claim an order atomically and replay the recorded refund", () => {
  const controller = read("controllers/admin/adminController.js");
  const handler = section(controller, "refundOrder");

  assert.match(handler, /Order\.findOneAndUpdate\([\s\S]*refundProcessing: \{ \$ne: true \}/);
  assert.match(handler, /order\.razorpayRefundId[\s\S]*alreadyProcessed: true/);
  assert.match(handler, /claimedOrder\.razorpayRefundId = refund\.id/);
  assert.match(handler, /refundProcessing: false/);
});

test("course checkout uses one payment order per student and course", () => {
  const controller = read("controllers/Student/courseController.js");
  const route = section(controller, "createOrder");
  const verify = section(controller, "verifyPayment");

  assert.match(route, /createCoursePaymentKey\(req\.user\.id, courseId\)/);
  assert.match(route, /idempotencyKey,/);
  assert.match(verify, /payment\.transactionId !== paymentId/);
  assert.match(verify, /razorpayPayment\.status !== "captured"/);
  assert.match(verify, /session\.withTransaction/);
  assert.match(verify, /Enrollment\.create\(\[/);
});

test("withdrawal requests require idempotency and serialize balance reservations", () => {
  const routes = read("routes/ecommUser/earningRoutes.js");
  const controller = read("controllers/ecommUser/earningController.js");
  const handler = section(controller, "withdraw");

  assert.match(routes, /router\.post\("\/withdraw", auth, requireRole\("seller", "instructor"\)/);
  assert.match(handler, /req\.get\("Idempotency-Key"\) \|\| req\.body\.idempotencyKey/);
  assert.match(handler, /Settlement\.findOne\(\{ sellerId: userId, idempotencyKey \}\)/);
  assert.match(handler, /payoutRequestLockExpiresAt/);
  assert.match(handler, /finally[\s\S]*payoutRequestLockId: lockId/);
});

test("refund ledger retries do not apply the same Razorpay refund twice", () => {
  const earnings = read("services/vendorEarningsService.js");
  const model = read("models/shared/VendorEarning.js");
  const admin = read("controllers/admin/adminController.js");
  const refundHandler = section(admin, "refundOrder");

  assert.match(model, /refundIds: \{ type: \[String\], default: \[\] \}/);
  assert.match(earnings, /refundIds: \{ \$ne: String\(refundId\) \}/);
  assert.match(refundHandler, /order\.razorpayRefundId/);
  assert.match(refundHandler, /syncOrderRefundAccounting\(/);
  assert.match(admin, /recordRefund\(\{ paymentId: payment\._id, orderId: order\._id, amount, refundId \}\)/);
});
