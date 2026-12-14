function toVendorTransaction(earning) {
  const refundedAmount = Number(earning.refundedAmount || 0);
  const status = String(earning.status || "pending").toLowerCase();
  const buyer = earning.buyerId;
  const orderId = earning.orderId ? String(earning.orderId._id || earning.orderId) : "";
  const bookingId = earning.bookingId ? String(earning.bookingId._id || earning.bookingId) : "";

  return {
    _id: earning._id,
    transactionId: earning.razorpayPaymentId || String(earning.paymentId || earning._id),
    orderId: orderId || bookingId,
    sellerId: earning.vendorId,
    serviceName: earning.vendorName || `${earning.vendorType || "Vendor"} order`,
    customerName: buyer && typeof buyer === "object"
      ? buyer.name || buyer.fullName || buyer.nameEn || buyer.email || "Guest Customer"
      : "Guest Customer",
    amount: Number(earning.grossAmount || 0),
    commission: Number(earning.commission || 0),
    net: Math.max(0, Number(earning.netPayable || 0) - refundedAmount),
    status: status === "paid" ? "Paid" : status === "refunded" ? "Refunded" : "Completed",
    transactionDate: earning.createdAt || new Date(),
    createdAt: earning.createdAt || new Date(),
  };
}

function mergeVendorAndLegacyEarnings(vendorEarnings, legacyEarnings) {
  const vendorTransactions = vendorEarnings.map(toVendorTransaction);
  const vendorOrderIds = new Set(
    vendorTransactions.map((transaction) => String(transaction.orderId || "")).filter(Boolean),
  );
  const uniqueLegacy = legacyEarnings.filter(
    (earning) => !earning.orderId || !vendorOrderIds.has(String(earning.orderId)),
  );
  return [...vendorTransactions, ...uniqueLegacy].sort(
    (left, right) => new Date(right.transactionDate || right.createdAt || 0).valueOf()
      - new Date(left.transactionDate || left.createdAt || 0).valueOf(),
  );
}

function calculateWithdrawableBalance({ vendorEarnings = [], legacyEarnings = [], settlements = [] }) {
  const vendorOrderIds = new Set(
    vendorEarnings.map((earning) => String(earning.orderId || "")).filter(Boolean),
  );
  const payableVendorEarnings = vendorEarnings.filter((earning) =>
    !["paid", "refunded"].includes(String(earning.status || "").toLowerCase()),
  );
  const payableLegacyEarnings = legacyEarnings.filter((earning) =>
    String(earning.status || "").toLowerCase() === "completed" &&
    (!earning.orderId || !vendorOrderIds.has(String(earning.orderId))),
  );
  const vendorNet = payableVendorEarnings.reduce(
    (sum, earning) => sum + Math.max(0, Number(earning.netPayable || 0) - Number(earning.refundedAmount || 0)),
    0,
  );
  const legacyNet = payableLegacyEarnings.reduce((sum, earning) => sum + Number(earning.net || 0), 0);
  const committedPayouts = settlements
    .filter((settlement) => String(settlement.status || "").toLowerCase() !== "failed")
    .reduce((sum, settlement) => sum + Number(settlement.netPayable || 0), 0);

  return {
    availableBalance: Math.max(0, Math.round((vendorNet + legacyNet - committedPayouts) * 100) / 100),
    totalSales: payableVendorEarnings.reduce((sum, earning) => sum + Number(earning.grossAmount || 0), 0)
      + payableLegacyEarnings.reduce((sum, earning) => sum + Number(earning.amount || 0), 0),
    commissionDeducted: payableVendorEarnings.reduce((sum, earning) => sum + Number(earning.commission || 0), 0)
      + payableLegacyEarnings.reduce((sum, earning) => sum + Number(earning.commission || 0), 0),
    orderCount: payableVendorEarnings.length + payableLegacyEarnings.length,
    committedPayouts,
  };
}

module.exports = {
  calculateWithdrawableBalance,
  mergeVendorAndLegacyEarnings,
  toVendorTransaction,
};
