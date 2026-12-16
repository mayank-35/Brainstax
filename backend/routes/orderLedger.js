const mongoose = require("mongoose");
const Order = require("../models/SalesOrder");
const Billing = require("../models/SalesBilling");
const Return = require("../models/SalesReturn");
const { check, slice } = require("../services/pricing");

const sum = (rows, fn) => rows.reduce((n,row) => n + fn(row), 0);
const amount = item => item.base + item.tax + item.shipping + item.shippingTax;
const used = (rows, index) => sum(rows.flatMap(row => row.items).filter(i => i.index === index), i => i.quantity);

function allocate(source, previous, entries) {
  check(Array.isArray(entries) && entries.length && entries.length <= source.length, "Choose quantities");
  const seen = new Set();
  return entries.map(entry => {
    const index = entry?.index;
    const line = source.find(i => i.index === index);
    check(line && !seen.has(index), "Invalid or duplicate order line");
    seen.add(index);
    return { index, product:line.product, sku:line.sku, rate:line.rate,
      ...slice(line,used(previous,index),entry.quantity) };
  });
}

function dateValue(value) {
  check(typeof value === "string" && /^\d{4}-\d\d-\d\d$/.test(value) && Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0,10) === value, "Enter a valid date");
  return value;
}
function reason(value) {
  check(typeof value === "string" && value.trim() && value.length <= 1000,"Provide a reason or reference");
  return value.trim();
}
async function processAction(req,scope,session) {
  const { action, requestId, entries, installmentId } = req.body || {};
  const admin = req.user.role === "Admin";
  const actor = req.ownerId;
  const now = new Date();
  // All financial changes contend on the same order, including cancellation decisions.
  const order = await Order.findOneAndUpdate(scope,{$inc:{financeVersion:1}},{returnDocument:"after",session});
  check(order && order.status !== "Cancelled","Order unavailable");
  const filter = {organizationId:req.organizationId, orderId:order._id};
  let bill = await Billing.findOne(filter).session(session);
  if (["request","approve","reject"].includes(action)) {
    const pending = order.cancellation?.state === "Requested";
    check(!bill && order.payment === "Unpaid" && !order.movements?.length,
      "Orders with shipments, invoices or payments cannot be cancelled");
    if (action === "request") {
      check(!pending,"Cancellation already requested");
      order.cancellation = {state:"Requested",reason:reason(req.body.reason),requestedBy:actor,requestedAt:now};
    } else {
      check(admin && pending && order.cancellation.requestedAt.toISOString() === req.body.requestedAt,
        "Admin approval of the current request is required");
      order.cancellation.state = action === "approve" ? "Approved" : "Rejected";
      order.cancellation.decidedBy = actor;
      order.cancellation.decidedAt = now;
      if (action === "approve") order.status = "Cancelled";
    }
    order.cancellationHistory = [...(order.cancellationHistory || []),order.toObject().cancellation];
    await order.save({session});
    return;
  }
  check(order.cancellation?.state !== "Requested" && order.approvalStatus === "Approved" &&
    order.items?.length && (!bill || bill.installments?.length),"Approved line order required");
  check(typeof requestId === "string" && /^[a-f\d-]{24,40}$/i.test(requestId),"Invalid request identifier");
  const invoices = bill?.installments || [];
  check(!invoices.some(row => row.id === requestId),"Invoice already submitted");
  if (action === "bill") {
    const date = dateValue(req.body.date);
    const dueDate = dateValue(req.body.dueDate);
    check(date >= order.date && dueDate >= date, "Check order, invoice and due dates");
    const items = allocate(order.items.map((i,index)=>({...i,index})),invoices,entries);
    if (!bill) bill = new Billing({...filter,createdBy:order.createdBy,quotationId:order.quotationId,
      company:order.company, customer:order.customer, product:order.product, gst:order.gst, date, price:0});
    bill.installments = [...invoices,{id:requestId,date,dueDate,items,createdBy:actor,createdAt:now,
      totalAmount:sum(items,amount)/100}];
    bill.dueDate = dueDate;
    bill.quantity = sum(bill.installments,r=>sum(r.items,i=>i.quantity));
    bill.totalAmount = sum(bill.installments,r=>sum(r.items,amount))/100;
  } else {
    const invoice = invoices.find(i => i.id === installmentId);
    check(invoice, "Invoice unavailable");
    if (action === "recordPayment") {
      check(admin && !invoice.paidAt, "Only admins can record an unpaid invoice payment");
      const reference = reason(req.body.reference);
      check(!invoices.some(i => i.reference === reference), "Payment reference already used");
      bill.installments = invoices.map(i => i === invoice ?
        {...i,paidAt:now,paidBy:actor,reference} : i);
      bill.markModified("installments");
    } else {
      check(action === "return" && invoice.paidAt, "Select a paid invoice");
      const previous = await Return.find({...filter, installmentId}).session(session);
      check(!previous.some(r=>r.requestId===requestId),"Return already submitted");
      const items = allocate(invoice.items,previous.filter(r=>r.approvalStatus!=="Rejected"),entries);
      const returnDate = dateValue(req.body.date);
      check(returnDate >= invoice.date,"Return predates invoice");
      await Return.create([{...filter, invoiceId:bill._id, installmentId, requestId, items,
        customer:order.customer,company:order.company,product:items.map(i=>i.product).join(", "),
        originalQuantity:sum(invoice.items,i=>i.quantity),returnQuantity:sum(items,i=>i.quantity),
        price:0,gst:order.gst,subtotal:sum(items,i=>i.base+i.shipping)/100,
        gstAmount:sum(items,i=>i.tax+i.shippingTax)/100,refundAmount:sum(items,amount)/100,
        returnDate,reason:reason(req.body.reason),createdBy:order.createdBy,
        approvalHistory:[{action:"Created",performedBy:actor,date:now}]}],{session});
      return;
    }
  }
  bill.status = bill.installments.every(i=>i.paidAt) ? "Paid" : "Unpaid";
  order.payment = bill.status === "Paid" && bill.quantity === order.quantity ? "Paid" :
    bill.installments.some(i=>i.paidAt) ? "Partial" : "Unpaid";
  await bill.save({session});
  await order.save({session});
}

module.exports = function register(router,access) {
  router.post("/:id/ledger",async (req,res) => {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.status(400).json({message:"Invalid order ID"});
    if (["approve","reject","recordPayment"].includes(req.body?.action) && req.user.role !== "Admin")
      return res.status(403).json({message:"Admin access required"});
    try {
      await mongoose.connection.transaction(session => processAction(req,{_id:req.params.id,...access(req)},session));
      res.json({success:true});
    } catch (err) {
      if (err.statusCode === 400) return res.status(400).json({message:err.message});
      if (err.code === 11000) return res.status(409).json({message:"Duplicate invoice"});
      if (err.name === "ValidationError") return res.status(400).json({message:"Invalid transaction details"});
      throw err;
    }
  });
};
module.exports.allocate = allocate;
