const mongoose = require("mongoose");

const dateField = {
  type: String,
  required: true,
  match: /^\d{4}-\d{2}-\d{2}$/,
};

const salesBillingSchema = new mongoose.Schema(
  {
    installments: { type: [mongoose.Schema.Types.Mixed], default: undefined },
    totalAmount: Number,
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "SalesOrder",
      required: true,
    },

    quotationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Quotation",
      default: null,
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

    // GST inherited from approved Sales Order

    gst: {
      type: Number,
      enum: [0, 5, 12, 18, 28, 40],
      default: 18,
    },

    // GST locked by default

    gstLocked: {
      type: Boolean,
      default: true,
    },

    // Invoice Date

    date: dateField,

    // Payment Due Date

    dueDate: dateField,

    // Invoice Payment Status

    status: {
      type: String,
      enum: ["Paid", "Unpaid", "Cancelled"],
      default: "Unpaid",
    },

    // Organization - Immutable Ownership

    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      index: true,
      immutable: true,
    },

    // Invoice Owner - Immutable Ownership

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
      immutable: true,
    },
  },
  {
    timestamps: true,
  }
);

// Preserve existing duplicate invoice protection

salesBillingSchema.index(
  {
    orderId: 1,
    createdBy: 1,
  },
  {
    unique: true,
  }
);

// Prevent duplicate invoices within an organization

salesBillingSchema.index(
  {
    organizationId: 1,
    orderId: 1,
  },
  {
    unique: true,
    partialFilterExpression: {
      organizationId: { $type: "objectId" },
    },
  }
);

// Organization and employee-based filtering

salesBillingSchema.index({
  organizationId: 1,
  createdBy: 1,
});

// Organization payment status filtering

salesBillingSchema.index({
  organizationId: 1,
  status: 1,
});

// Organization invoice date filtering

salesBillingSchema.index({
  organizationId: 1,
  createdAt: -1,
});

module.exports = mongoose.model(
  "SalesBilling",
  salesBillingSchema
);
