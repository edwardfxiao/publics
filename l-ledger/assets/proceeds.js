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
    feeCents = Number((BigInt(grossCents) * BigInt(rateMillionths) + 500000n) / 1000000n);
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

const payoutFields = [
  'sale_recorded_on', 'sale_type', 'sold_quantity', 'sale_amount_cny',
  'outbound_shipping_cny', 'platform_fee_percent', 'platform_fee_cny', 'net_proceeds_cny',
];

function localSaleDate(date = new Date()) {
  const pad = part => String(part).padStart(2, '0');
  return [date.getFullYear(), pad(date.getMonth()+1), pad(date.getDate())].join('-');
}

// The editor records one complete transaction per physical bottle. Start from
// the inputs every time, so changing the amount never reuses the previous fee.
function calculatePayout({date, type, gross, shipping, rate}) {
  function fail(field, message) {
    const error = new Error(message);
    error.field = field;
    throw error;
  }
  const parsed = new Date(date + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date.startsWith('0000') ||
      !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0,10) !== date) {
    fail('date','请选择有效的回款日期。');
  }
  function amount(text, field, label) {
    if (!/^\d+(?:\.\d{1,2})?$/.test(text)) fail(field,label+'需为非负金额，最多两位小数。');
    const cents = Math.round(Number(text)*100);
    if (!Number.isSafeInteger(cents) || cents > Number.MAX_SAFE_INTEGER/100) fail(field,label+'过大。');
    return cents;
  }
  const grossCents = amount(gross, 'gross', '成交金额');
  if (!grossCents) fail('gross','请输入大于 0 的成交金额。');
  const shippingCents = amount(shipping || '0', 'shipping', '寄出邮费');
  if (!/^\d+(?:\.\d{1,4})?$/.test(rate) || Number(rate)>100) {
    fail('rate','平台费率需在 0% 到 100% 之间，最多四位小数。');
  }
  const fields = {
    sale_recorded_on:date, sale_type:type, sold_quantity:'1',
    sale_amount_cny:(grossCents/100).toFixed(2),
    outbound_shipping_cny:(shippingCents/100).toFixed(2),
    platform_fee_percent:String(Number(rate)),
  };
  const sale = readSale(fields, message => new Error(message));
  fields.platform_fee_cny = (sale.feeCents/100).toFixed(2);
  fields.net_proceeds_cny = (sale.netCents/100).toFixed(2);
  return {fields, ...sale};
}

function bottleCountFor(record) {
  // An originally purchased remnant is one physical bottle, regardless of its mL.
  const count = Number(record.r.quantity);
  return Number.isSafeInteger(count) && count > 0 ? count : 0;
}

function ledgerBottleCode(record, number) {
  return record.id + '-' + String(number).padStart(2,'0');
}

function isBottlePurchase(record) {
  return record.kind === '整瓶' || Boolean(record.remnant);
}

function canTrackBottles(record) {
  return (isBottlePurchase(record) || record.sales.length > 0) && bottleCountFor(record) > 0;
}

function checkBottleNumber(record, number) {
  if (!Number.isSafeInteger(number) || number < 1 || number > bottleCountFor(record)) {
    throw Error('瓶号超出本笔购入数量。');
  }
}

// Finishing a bottle affects availability only. It has no financial fields.
function setBottleEmpty(record, number, empty) {
  checkBottleNumber(record, number);
  if (!isBottlePurchase(record)) throw Error('此购买类型不支持标记空瓶。');
  if (empty && record.sales.some(sale => sale.number === number)) {
    throw Error('已登记回款的酒瓶不能标为空瓶。');
  }
  if (empty) record.emptyBottles.add(number);
  else record.emptyBottles.delete(number);
}

function updateRecordSales(record, sales) {
  record.sales = sales.sort((a,b) => a.number-b.number);
  record.sale = sales.length ? {
    netCents: sales.reduce((total,sale) => total + sale.netCents, 0),
  } : null;
  const first = sales.find(sale => sale.number === 1);
  for (const key of payoutFields) record.r[key] = first?.fields[key] ?? '';
  record.search = [record.purchaseSearch, ...sales.map(sale =>
    [ledgerBottleCode(record,sale.number), ...Object.values(sale.fields)].join(' ')
  )].join(' ').toLowerCase();
}

function setBottlePayout(record, number, fields) {
  checkBottleNumber(record, number);
  if (fields && record.emptyBottles.has(number)) throw Error('请先撤销空瓶标记，再登记回款。');
  const sales = record.sales.filter(sale => sale.number !== number);
  if (fields) {
    const saved = Object.fromEntries(payoutFields.map(key => [key,fields[key] ?? '']));
    const sale = readSale(saved, message => new Error(message));
    if (!sale || saved.sold_quantity !== '1') throw Error('每笔回款需对应一支酒瓶。');
    sales.push({number, fields:saved, ...sale});
  }
  updateRecordSales(record, sales);
}
