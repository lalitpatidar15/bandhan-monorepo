const test = require("node:test");
const assert = require("node:assert/strict");
const Payment = require("../models/shared/Payment.js");
const {
  createBookingPaymentKey,
  createCoursePaymentKey,
  createProductCheckoutKey,
} = require("../services/paymentIdempotency.js");
const Settlement = require("../models/shared/Settlement.js");

test("product checkout keys are stable for retries but change when the cart changes", () => {
  const checkout = {
    userId: "buyer-1",
    cartId: "cart-1",
    cartRevision: 7,
    items: [{ productId: "item-1", quantity: 1, unitPrice: 125 }],
    summary: { total: 125 },
  };

  assert.equal(createProductCheckoutKey(checkout), createProductCheckoutKey(checkout));
  assert.notEqual(
    createProductCheckoutKey(checkout),
    createProductCheckoutKey({ ...checkout, items: [{ ...checkout.items[0], quantity: 2 }] })
  );
  assert.notEqual(
    createProductCheckoutKey(checkout),
    createProductCheckoutKey({ ...checkout, cartRevision: 8 })
  );
});

test("booking payment keys are deterministic and stored with a unique sparse index", () => {
  assert.equal(createBookingPaymentKey("booking-1"), createBookingPaymentKey("booking-1"));
  assert.notEqual(createBookingPaymentKey("booking-1"), createBookingPaymentKey("booking-2"));
  assert.ok(Payment.schema.path("idempotencyKey"));
  assert.ok(Payment.schema.indexes().some(([index, options]) =>
    index.idempotencyKey === 1 && options.unique === true && options.sparse === true
  ));
});

test("course payment keys isolate each student and course", () => {
  assert.equal(createCoursePaymentKey("student-1", "course-1"), createCoursePaymentKey("student-1", "course-1"));
  assert.notEqual(createCoursePaymentKey("student-1", "course-1"), createCoursePaymentKey("student-2", "course-1"));
  assert.notEqual(createCoursePaymentKey("student-1", "course-1"), createCoursePaymentKey("student-1", "course-2"));
});

test("settlement idempotency is unique per seller while legacy rows remain indexable", () => {
  assert.ok(Settlement.schema.path("idempotencyKey"));
  assert.ok(Settlement.schema.indexes().some(([index, options]) =>
    index.sellerId === 1 &&
    index.idempotencyKey === 1 &&
    options.unique === true &&
    options.partialFilterExpression?.idempotencyKey?.$type === "string"
  ));
});
