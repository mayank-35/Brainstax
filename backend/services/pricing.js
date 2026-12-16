// Integers in paise. Round half up only at a defined component boundary.
const rates = [0, 5, 12, 18, 28, 40];
function check(ok, message) {
  if (!ok) throw Object.assign(new Error(message), { statusCode: 400 });
}
function cents(value) {
  check(["string","number"].includes(typeof value) && /^\d+(\.\d{1,2})?$/.test(String(value)), "Enter a non-negative amount with at most two decimals");
  const [whole, fraction = ""] = String(value).split(".");
  const result = Number(whole) * 100 + Number(fraction.padEnd(2,"0"));
  check(Number.isSafeInteger(result) && result <= 1e14, "Amount too large");
  return result;
}
function portion(total, part, whole) {
  check(Number.isSafeInteger(total) && total >= 0 && Number.isSafeInteger(part) && part >= 0 &&
    Number.isSafeInteger(whole) && whole > 0 && part <= whole, "Invalid allocation");
  return Number((BigInt(total)*BigInt(part) + BigInt(whole)/2n)/BigInt(whole));
}
function rentalDays(start,end) {
  for (const value of [start,end]) {
    check(value instanceof Date || (typeof value === "string" && /^\d{4}-\d\d-\d\d$/.test(value) &&
      Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value), "Select valid rental dates");
  }
  const days = 1+(new Date(end)-new Date(start))/86400000;
  check(Number.isSafeInteger(days) && days>0,"Rental end must not precede rental start");
  return days;
}
function price(items, gst, freight = 0, freightGST = gst, days = 1) {
  check(Number.isSafeInteger(days) && days>0,"Invalid rental duration");
  check(Array.isArray(items) && items.length > 0 && items.length <= 100, "Supply 1 to 100 products");
  check(rates.includes(gst) && rates.includes(freightGST), "Invalid GST");
  const shipping = cents(freight);
  let net = 0, tax = 0, quantity = 0;
  const lines = items.map(item => {
    const { quantity: count, discountType = "percent", discount = 0 } = item;
    const rate = item.taxRate ?? gst;
    check(Number.isSafeInteger(count) && count > 0 && rates.includes(rate), "Invalid quantity or GST");
    const gross = cents(item.price) * count * days;
    check(Number.isSafeInteger(gross) && gross <= 1e14, "Line amount too large");
    const amount = cents(discount);
    check(["percent","fixed"].includes(discountType), "Invalid discount type");
    const off = discountType === "percent" ? portion(gross, amount, 10000) : amount;
    check(off <= gross, "Discount exceeds line amount");
    const base = gross - off;
    const gstAmount = portion(base, rate, 100);
    net += base;
    tax += gstAmount;
    quantity += count;
    check(net + tax + shipping <= 1e14 && Number.isSafeInteger(quantity), "Order too large");
    return { base, tax: gstAmount, quantity: count, rate };
  });
  const shippingTax = portion(shipping, freightGST, 100);
  let cumulative = 0;
  for (const line of lines) {
    const next = cumulative + (net ? line.base : line.quantity);
    for (const [key, amount] of [["shipping",shipping],["shippingTax",shippingTax]]) {
      line[key] = portion(amount,next,net || quantity) - portion(amount,cumulative,net || quantity);
    }
    cumulative = next;
  }
  return { lines, subtotal: net/100, gstAmount: (tax+shippingTax)/100, totalAmount: (net+tax+shipping+shippingTax)/100 };
}
// Cumulative differences allocate the final paise exactly once, even after many partial invoices.
function slice(line, used, quantity) {
  check(Number.isSafeInteger(quantity) && quantity > 0 && Number.isSafeInteger(used) &&
    used >= 0 && used + quantity <= line.quantity, "Quantity exceeds remaining balance");
  const result = { quantity };
  for (const key of ["base","tax","shipping","shippingTax"]) {
    result[key] = portion(line[key],used+quantity,line.quantity) - portion(line[key],used,line.quantity);
  }
  return result;
}
function invoiceAmounts(invoice) {
  const lines = invoice.installments.flatMap(i => i.items);
  const subtotal = lines.reduce((n,i)=>n+i.base+i.shipping,0);
  const gstAmount = lines.reduce((n,i)=>n+i.tax+i.shippingTax,0);
  return {subtotal:subtotal/100,gstAmount:gstAmount/100,totalAmount:(subtotal+gstAmount)/100};
}
function received(invoice,totalAmount) {
  if (!invoice.installments?.length) return invoice.status === "Paid" ? totalAmount : 0;
  return invoice.installments.reduce((n,i)=>n+(i.paidAt?cents(i.totalAmount):0),0)/100;
}
module.exports = { rentalDays, price, slice, cents, check, rates, invoiceAmounts, received };
