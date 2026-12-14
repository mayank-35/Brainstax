const mongoose = require("mongoose");

const quotationItemSchema = new mongoose.Schema({
  product: {
    type: String,
    required: true,
    trim: true,
  },

  quantity: {
    type: Number,
    required: true,
    min: 1,
    validate: {
      validator: Number.isInteger,
      message: "Quantity must be a whole number",
    },
  },

  price: {
    type: Number,
    required: true,
    min: 0,
  },
});

const quotationSchema = new mongoose.Schema(
  {
    leadId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Lead",
      required: true,
    },

    salesOrderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "SalesOrder",
      default: null,
    },

    customer: {
      type: String,
      required: true,
      trim: true,
    },

    company: {
      type: String,
      trim: true,
    },

    email: {
      type: String,
      trim: true,
    },

    phone: {
      type: String,
      trim: true,
    },

    quotationType: {
      type: String,
      enum: ["Sales", "Rental"],
      default: "Sales",
    },

    items: {
      type: [quotationItemSchema],
      validate: {
        validator: (items) =>
          Array.isArray(items) && items.length > 0,
        message: "At least one product is required",
      },
    },

    subtotal: {
      type: Number,
      default: 0,
    },

    gst: {
      type: Number,
      enum: [0, 5, 12, 18, 28, 40],
      default: 18,
    },

    gstAmount: {
      type: Number,
      default: 0,
    },

    totalAmount: {
      type: Number,
      default: 0,
    },

    quotationDate: {
      type: Date,
      default: Date.now,
    },

    validUntil: {
      type: Date,
      required: true,
    },

    status: {
      type: String,
      enum: [
        "Draft",
        "Sent",
        "Approved",
        "Rejected",
        "Converted",
      ],
      default: "Draft",
    },

    convertedAt: {
      type: Date,
      default: null,
    },

    notes: {
      type: String,
      default: "",
    },

    // Organization Ownership

    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      immutable: true,
      index: true,
    },

    // User Ownership

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

// Automatic quotation calculation

quotationSchema.pre("validate", function () {
  const items = Array.isArray(this.items)
    ? this.items
    : [];

  this.subtotal = Number(
    items
      .reduce(
        (sum, item) =>
          sum + item.quantity * item.price,
        0
      )
      .toFixed(2)
  );

  this.gstAmount = Number(
    ((this.subtotal * this.gst) / 100).toFixed(2)
  );

  this.totalAmount = Number(
    (this.subtotal + this.gstAmount).toFixed(2)
  );

  // Validate quotation validity date

  if (this.validUntil && this.quotationDate) {
    const expiry = new Date(this.validUntil);

    expiry.setUTCHours(23, 59, 59, 999);

    if (expiry < this.quotationDate) {
      this.invalidate(
        "validUntil",
        "Validity date cannot be before quotation date"
      );
    }
  }

  // Converted quotation must have a linked sales order

  if (this.status === "Converted") {
    if (!this.salesOrderId) {
      this.invalidate(
        "salesOrderId",
        "Converted quotation must have a sales order"
      );
    }

    if (!this.convertedAt) {
      this.invalidate(
        "convertedAt",
        "Conversion date is required"
      );
    }
  }
});

// Organization-based access indexes

quotationSchema.index({
  organizationId: 1,
  createdBy: 1,
  createdAt: -1,
});

quotationSchema.index({
  organizationId: 1,
  createdAt: -1,
});

quotationSchema.index({
  organizationId: 1,
  leadId: 1,
});

// Prevent duplicate sales order linking

quotationSchema.index(
  { createdBy: 1, salesOrderId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      salesOrderId: { $type: "objectId" },
    },
  }
);

module.exports = mongoose.model(
  "Quotation",
  quotationSchema
);