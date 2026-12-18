'use strict';

// A sale belongs to a purchase record, even if that purchase contained several bottles.
function readSale(row, issue) {
  function cents(field) {
    const text = row[field]?.trim();
    if (!text) return null;
    const value = Math.round(Number(text) * 100);
    if (!/^-?\d+(?:\.\d{1,2})?$/.test(text) || !Number.isSafeInteger(value) ||
        (field !== 'net_proceeds_cny' && value < 0)) {
      throw issue(ledgerColumnLabel(field) + '需要有效金额，最多两位小数。');
    }
    return value;
  }

  const grossCents = cents('sale_amount_cny');
  const recordedNet = cents('net_proceeds_cny');
  if (grossCents === null && recordedNet === null) return null;

  const shippingCents = cents('outbound_shipping_cny');
  let feeCents = cents('platform_fee_cny');
  const rate = row.platform_fee_percent?.trim();
  if (feeCents === null && grossCents !== null && rate) {
    if (!/^\d+(?:\.\d{1,4})?$/.test(rate) || Number(rate) > 100) {
      throw issue('平台费率应为 0 至 100 之间的百分数。');
    }
    const rateMillionths = Math.round(Number(rate) * 10000);
    feeCents = Math.round(grossCents * rateMillionths / 1000000);
  }
  // The recorded payout already includes all deductions.
  const netCents = recordedNet ?? (grossCents - (shippingCents ?? 0) - (feeCents ?? 0));
  return { grossCents, shippingCents, feeCents, netCents };
}

function summarizeSpending(purchases) {
  const sales = purchases.filter(purchase => purchase.sale);
  const paidCents = purchases.reduce((sum, purchase) => sum + Math.round(purchase.paid * 100), 0);
  const proceedsCents = sales.reduce((sum, purchase) => sum + purchase.sale.netCents, 0);
  return { sales, paidCents, proceedsCents, spendingCents: paidCents - proceedsCents };
}
