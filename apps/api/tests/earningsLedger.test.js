const test = require("node:test");
const assert = require("node:assert/strict");
const {
  calculateWithdrawableBalance,
  mergeVendorAndLegacyEarnings,
  toVendorTransaction,
} = require("../services/earningsLedger.js");

test("vendor transactions replace legacy records for the same order", () => {
  const vendorEarning = {
    _id: "vendor-earning-1",
    orderId: "order-1",
    vendorId: "seller-1",
    grossAmount: 100,
    commission: 10,
    netPayable: 90,
    status: "pending",
    createdAt: new Date("2026-03-01T00:00:00Z"),
  };
  const transactions = mergeVendorAndLegacyEarnings([vendorEarning], [
    { orderId: "order-1", amount: 100, commission: 8, net: 92, status: "Completed" },
    { orderId: "legacy-order", amount: 50, commission: 5, net: 45, status: "Completed" },
  ]);

  assert.equal(transactions.length, 2);
  assert.equal(transactions[0].transactionId, "vendor-earning-1");
  assert.equal(transactions[1].orderId, "legacy-order");
});

test("withdrawable balance accounts for refunds, committed settlements, and legacy earnings", () => {
  const result = calculateWithdrawableBalance({
    vendorEarnings: [
      { orderId: "order-1", grossAmount: 100, commission: 10, netPayable: 90, refundedAmount: 20, status: "partially_refunded" },
      { orderId: "order-2", grossAmount: 60, commission: 6, netPayable: 54, status: "paid" },
    ],
    legacyEarnings: [
      { orderId: "order-1", amount: 100, commission: 8, net: 92, status: "Completed" },
      { orderId: "order-3", amount: 40, commission: 4, net: 36, status: "Completed" },
      { amount: 100, commission: 10, net: 90, status: "Pending" },
    ],
    settlements: [
      { netPayable: 25, status: "processing" },
      { netPayable: 100, status: "failed" },
    ],
  });

  assert.deepEqual(result, {
    availableBalance: 81,
    totalSales: 140,
    commissionDeducted: 14,
    orderCount: 2,
    committedPayouts: 25,
  });
});

test("vendor transactions expose buyer identity and net of refund", () => {
  const transaction = toVendorTransaction({
    paymentId: "payment-1",
    buyerId: { fullName: "Buyer Name" },
    grossAmount: 100,
    commission: 10,
    netPayable: 90,
    refundedAmount: 30,
    status: "partially_refunded",
  });

  assert.equal(transaction.customerName, "Buyer Name");
  assert.equal(transaction.net, 60);
  assert.equal(transaction.status, "Completed");
});
