
const mongoose = require("mongoose");

const dateField = {
  type: String,
  required: true,
  match: /^\d{4}-\d{2}-\d{2}$/,
};

const salesBillingSchema = new mongoose.Schema(
  {
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "SalesOrder",
      required: true,
    },

    customer: {
      type: String,
      required: true,
      trim: true,
    },

    company: {
      type: String,
      required: true,
      trim: true,
    },

    product: {
      type: String,
      required: true,
      trim: true,
    },

    quantity: {
      type: Number,
      required: true,
      min: 1,
      validate: Number.isInteger,
    },

    price: {
      type: Number,
      required: true,
      min: 0,
    },

    gst: {
      type: Number,
      enum: [0, 5, 12, 18, 28, 40],
      default: 18,
    },

    date: dateField,

    dueDate: dateField,

    status: {
      type: String,
      enum: ["Paid", "Unpaid", "Cancelled"],
      default: "Unpaid",
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

// Prevent duplicate invoices for the same order
salesBillingSchema.index(
  { orderId: 1, createdBy: 1 },
  { unique: true }
);

module.exports = mongoose.model(
  "SalesBilling",
  salesBillingSchema
);
