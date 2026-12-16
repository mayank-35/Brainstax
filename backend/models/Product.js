const mongoose = require("mongoose");
const { rates } = require("../services/pricing");
const schema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, required: true, immutable: true },
  sku: { type: String, required: true, uppercase: true, trim: true, maxlength: 60 },
  name: { type: String, required: true, trim: true, maxlength: 200 },
  hsn: { type: String, trim: true, maxlength: 30 },
  category: { type: String, trim: true, maxlength: 100 },
  unit: { type: String, required: true, trim: true, maxlength: 30 },
  sellingPrice: { type: Number, required: true, min: 0 },
  rentalPrice: { type: Number, required: true, min: 0 },
  gst: { type: Number, required: true, enum: rates },
  description: { type: String, maxlength: 4000 },
  images: [String],
  bundle: [{ _id: false, productId: {type: mongoose.Schema.Types.ObjectId, ref: "Product"}, quantity: Number }],
  active: { type: Boolean, default: true },
}, { timestamps: true, optimisticConcurrency: true });
schema.index({ organizationId: 1, sku: 1 }, { unique: true });
module.exports = mongoose.model("Product", schema);
