const User = require("../models/User");

module.exports = function recordNotes(router, { Model, getAccessFilter, createActivity, apiError, handleError }) {
  router.post("/:id/notes", async (req, res) => {
    try {
      const { text, category, mentions = [], attachmentId, requestId } = req.body || {};
      const validId = value => typeof value === "string" && /^[a-f\d]{24}$/i.test(value);
      if (typeof text !== "string" || !text.trim() || text.length > 4000 ||
          !["Internal", "Client", "Operations", "Finance"].includes(category) ||
          !Array.isArray(mentions) || mentions.length > 10 || !mentions.every(validId) ||
          (attachmentId !== undefined && !validId(attachmentId)) || !validId(requestId)) {
        throw apiError(400, "Invalid note, category, mentions or attachment");
      }
      const filter = { _id: req.params.id, ...getAccessFilter(req) };
      const quote = await Model.findOne(filter).select("createdBy");
      if (!quote) throw apiError(404, "Record not found");
      const users = mentions.length ? await User.find({
        organizationId: req.organizationId, isActive: true,
        _id: { $in: mentions }, ...(req.user.role !== "Admin" && { _id: { $in: mentions, $eq: req.ownerId } }),
        $or: [{ role: "Admin" }, { role: "Employee", _id: quote.createdBy }],
      }).select("_id name") : [];
      if (users.length !== mentions.length) throw apiError(400, "Mention only users with record access");
      const note = {
        _id: requestId, text: text.trim(), category, attachmentId,
        author: req.ownerId, authorName: req.user.name, mentions: users.map(u => ({ _id: u._id, name: u.name })),
      };
      const updated = await Model.findOneAndUpdate({
        ...filter, "quoteNotes._id": { $ne: requestId },
        ...(attachmentId && { "attachments._id": attachmentId }),
      }, {
        $push: { quoteNotes: note, activityHistory: createActivity(req, "Note Added", category + " note added.") },
      }, { returnDocument: "after", runValidators: true }).select("quoteNotes updatedAt");
      if (!updated) throw apiError(409, "Note already saved or attachment changed. Refresh the record.");
      res.status(201).json({ quoteNotes: updated.quoteNotes, updatedAt: updated.updatedAt });
    } catch (error) {
      handleError(res, error);
    }
  });
};
