import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const checkout = await readFile(new URL("../app/checkout/page.tsx", import.meta.url), "utf8");
const paymentHandler = checkout.match(/handler:\s*async\s*\(response:[\s\S]*?\n\s*modal:/)?.[0];

assert.ok(paymentHandler, "checkout must define a Razorpay payment handler");
assert.match(paymentHandler, /await verifyPayment\(response\)\.unwrap\(\)/);
assert.match(paymentHandler, /if \(!verifyData\.success\) throw/);
assert.match(paymentHandler, /catch \(paymentError: unknown\)[\s\S]*?setLoading\(false\)/);
assert.match(paymentHandler, /If you were charged, check your orders before trying again/);
assert.match(
  checkout,
  /description=\{getErrorMessage\(quoteFailure\) \|\|/,
  "checkout should show actionable API quote errors instead of hiding them",
);

console.log("Checkout exposes quote failures and recovers from payment verification errors.");
