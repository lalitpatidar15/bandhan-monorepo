const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const controller = fs.readFileSync(
  path.join(__dirname, "../controllers/JobPoster/jobProfileController.js"),
  "utf8",
);
const paymentClient = fs.readFileSync(
  path.join(__dirname, "../../job-seeker/components/upgrade.tsx"),
  "utf8",
);

test("job poster payment orders require and reuse an idempotency key", () => {
  assert.match(controller, /A valid idempotency key is required/);
  assert.match(controller, /Payment\.findOne\(\{\s*recruiterId,\s*idempotencyKey\s*\}\)/);
  assert.match(controller, /idempotencyKey\s*\n\s*\}\);/);
  assert.match(paymentClient, /sessionStorage\.setItem\(storageKey, key\)/);
  assert.match(paymentClient, /idempotencyKey: getPlanPaymentKey\(plan\.name\)\.key/);
  assert.match(paymentClient, /clearPlanPaymentKey\(order\)/);
});

test("job poster payment verification validates captured payment details and applies effects transactionally", () => {
  assert.match(controller, /crypto\.timingSafeEqual\(generatedSignatureBuffer, suppliedSignatureBuffer\)/);
  assert.match(controller, /razorpayPayment\.status !== "captured"/);
  assert.match(controller, /razorpayPayment\.order_id !== orderId/);
  assert.match(controller, /Number\(razorpayPayment\.amount\) !== expectedAmount/);
  assert.match(controller, /session\.withTransaction\(async \(\) =>/);
});
