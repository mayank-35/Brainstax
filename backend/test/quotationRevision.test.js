const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const { once } = require("node:events");
const { Types } = require("mongoose");
const Quotation = require("../models/Quotation");

test("quotation PUT revisions with isolated model calls", async t => {
  const id = () => new Types.ObjectId().toString();
  const user = { id: id(), organizationId: id(), name: "Test author", role: "Employee" };
  const quoteId = id();
  const updatedAt = new Date();
  let status = "Draft";
  const auth = require.resolve("../middleware/authMiddleware");
  require(auth);
  const original = require.cache[auth].exports;
  require.cache[auth].exports = (req, res, next) => { req.user = user; next(); };
  const app = express();
  app.use(express.json(), require("../routes/quotationRoutes"));
  require.cache[auth].exports = original;
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const put = async (body, notes = false) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/${quoteId}${notes ? "/notes" : ""}`, {
      method: notes ? "POST" : "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    return response.status;
  };
  const filter = { _id: quoteId, organizationId: user.organizationId, createdBy: user.id };
  t.mock.method(Quotation, "findOne", async query => {
    assert.deepEqual(query, filter);
    return new Quotation({
      ...filter, status, updatedAt, customer: "Test", customerId: id(),
      validUntil: new Date(Date.now() + 86400000),
      items: [{ product: "Test item", price: 100, quantity: 1 }],
      gst: 18, subtotal: 100, gstAmount: 18, totalAmount: 118,
    });
  });
  let conflict = false;
  const write = t.mock.method(Quotation, "findOneAndUpdate", async (query, update) => {
    assert.equal(query.organizationId, user.organizationId);
    assert.equal(query.createdBy, user.id);
    assert.equal(query.status, status);
    assert.deepEqual(query.updatedAt, updatedAt);
    if (conflict) return null;
    const doc = await Quotation.findOne(filter);
    doc.set(update.$set);
    for (const [key, value] of Object.entries(update.$push)) doc.set(key, [value]);
    await doc.validate();
    return doc;
  });
  const revision = { revisionReason: "Rate correction", expectedRevision: 0,
    expectedUpdatedAt: updatedAt.toISOString(), gst: 12 };
  await t.test("rejects blank, unchanged and stale revisions before writing", async () => {
    assert.equal(await put({ ...revision, revisionReason: " " }), 400);
    assert.equal(await put({ ...revision, gst: 18 }), 400);
    assert.equal(await put({ ...revision, expectedRevision: 1 }), 409);
    assert.equal(await put({ ...revision, expectedUpdatedAt: "" }), 409);
    status = "Approved";
    assert.equal(await put(revision), 400);
    status = "Draft";
    assert.equal(write.mock.callCount(), 0);
  });
  await t.test("records the authenticated author and calculated totals atomically", async () => {
    assert.equal(await put({ ...revision, totalAmount: 1, revisedBy: id() }), 200);
    const { $set, $push } = write.mock.calls.at(-1).arguments[1];
    assert.equal($set.revisionNumber, 1);
    assert.equal($push.revisions.previous.totalAmount, 118);
    assert.equal($push.revisions.current.totalAmount, 112);
    assert.equal($push.revisions.revisedBy, user.id);
    assert.equal($push.activityHistory.action, "Revised");
  });
  await t.test("ordinary edits retain existing behavior", async () => {
    assert.equal(await put({ gst: 5 }), 200);
    const { $push } = write.mock.calls.at(-1).arguments[1];
    assert.equal($push.revisions, undefined);
    assert.equal($push.activityHistory.action, "Updated");
  });
  await t.test("validates custom fields and rejects duplicate names", async () => {
    const field = { label: "Region", kind: "Drop-down", options: ["East", "West"], value: "West" };
    assert.equal(await put({customFields:[field,field]}), 400);
    assert.equal(await put({customFields:[{...field,value:"Other"}]}), 400);
    assert.equal(await put({customFields:[field]}), 200);
    assert.equal(write.mock.calls.at(-1).arguments[1].$set.customFields[0].value, "West");
  });
  await t.test("concurrent change returns conflict", async () => {
    conflict = true;
    assert.equal(await put(revision), 409);
  });
  await t.test("scopes notes, rejects duplicate writes and validates attachment ownership", async () => {
    const note = {category:"Internal", text:"Review", requestId:id(), attachmentId:id()};
    const read = t.mock.method(Quotation, "findOne", query => {
      assert.deepEqual(query, filter);
      return { select: () => ({createdBy:user.id}) };
    });
    let duplicate = false;
    const append = t.mock.method(Quotation, "findOneAndUpdate", (query, update) => {
      assert.deepEqual(query, {...filter, "attachments._id":note.attachmentId, "quoteNotes._id":{$ne:note.requestId}});
      assert.equal(update.$push.quoteNotes.author, user.id);
      assert.equal(update.$push.activityHistory.action,"Note Added");
      return {select: () => duplicate ? null : {quoteNotes:[update.$push.quoteNotes]}};
    });
    assert.equal(await put({...note, text:"  "},true),400);
    assert.equal(await put({...note, category:"Invalid"},true),400);
    assert.equal(await put({...note, author:id()},true),201);
    duplicate = true;
    assert.equal(await put(note,true),409);
    assert.equal(append.mock.callCount(),2);
    read.mock.restore();
    append.mock.restore();
  });
});
