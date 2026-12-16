const test = require("node:test");
const assert = require("node:assert/strict");
const { price, slice, invoiceAmounts, rentalDays } = require("../services/pricing");
const { allocate } = require("../routes/orderLedger");
const Quotation = require("../models/Quotation");
const {Types} = require("mongoose");

const rows = [
  {product:"A",quantity:3,price:10,discountType:"percent",discount:10,taxRate:5},
  {product:"B",quantity:2,price:12,discountType:"fixed",discount:4},
];

test("rental duration includes both dates and handles leap days",()=>{
  assert.equal(rentalDays("2028-02-29","2028-02-29"),1);
  assert.equal(rentalDays("2028-02-28","2028-03-01"),3);
  assert.equal(rentalDays("2026-12-31","2027-01-01"),2);
  assert.throws(()=>rentalDays("2026-02-29","2026-03-01"));
  assert.throws(()=>rentalDays("2026-03-01","2026-02-28"));
  assert.throws(()=>rentalDays(undefined,"2026-02-28"));
});

test("rental discounts apply to the full line and freight is taxed once",()=>{
  const result=price(rows,18,10,12,3);
  assert.deepEqual(result.lines.map(l=>l.base),[8100,6800]);
  assert.equal(result.subtotal,149);
  assert.equal(result.gstAmount,17.49);
  assert.equal(result.totalAmount,176.49);
  assert.throws(()=>price(rows,18,10,12,0));
});

test("mixed GST, fixed and percentage discounts and separately taxed freight", () => {
  const result = price(rows,18,10,12);
  assert.equal(result.subtotal,47);
  assert.equal(result.gstAmount,6.15);
  assert.equal(result.totalAmount,63.15);
  assert.equal(invoiceAmounts({installments:[{items:result.lines}]}).totalAmount,63.15);
});
test("invalid discounts, unsafe amounts and fractional quantities fail", () => {
  for (const change of [{discount:100.01},{discount:-1},{discountType:"fixed",discount:30.01},
    {quantity:0},{quantity:1.5},{price:0.001},{price:Infinity},{price:1e14},{taxRate:99}]) {
    assert.throws(()=>price([{...rows[0],...change}],18));
  }
  assert.throws(()=>price(rows,18,-1));
});
test("partial bills and returns conserve every paise over uneven splits", () => {
  for(let count=1;count<=100;count++) {
    const [line] = price([{quantity:count, price:1.03, discount:7.75}],18,0.53).lines;
    const parts = Array.from({length:count},(_,i)=>slice(line,i,1));
    for (const key of ["base","tax","shipping","shippingTax"])
      assert.equal(parts.reduce((n,p)=>n+p[key],0), line[key]);
  }
});
test("duplicate lines, overbilling, excess returns and unknown indexes fail", () => {
  const source = price(rows,18).lines.map((line,index)=>({...line,index}));
  const entries = [{index:0,quantity:2}];
  const first = allocate(source,[],entries);
  assert.throws(()=>allocate(source,[],[...entries,...entries]));
  assert.throws(()=>allocate(source,[{items:first}],entries));
  assert.throws(()=>allocate(first,[],[{index:0,quantity:3}]));
  assert.throws(()=>allocate(source,[],[{index:2,quantity:1}]));
  assert.equal(allocate(source,[{items:first}],[{index:0,quantity:1}])[0].quantity,1);
});
test("Mongoose recalculates totals and preserves legacy quote math", async () => {
  const id = new Types.ObjectId();
  const doc = new Quotation({customer:"Test",organizationId:id,createdBy:id,customerId:id,validUntil:new Date(Date.now()+86400000),
    items:[{product:"Test",price:10,quantity:2}],totalAmount:0});
  await doc.validate();
  assert.equal(doc.totalAmount,23.6);
  doc.items=rows;
  doc.freight=10;
  doc.freightGST=12;
  await doc.validate();
  assert.equal(doc.totalAmount,63.15);
  assert.equal(doc.items[0].lineSubtotal,27);
});
