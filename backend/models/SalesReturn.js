const mongoose = require("mongoose");

// ========================================
// APPROVAL HISTORY SCHEMA
// ========================================

const approvalHistorySchema = new mongoose.Schema({
  action: {
    type: String,
    enum: [
      "Created",
      "Approved",
      "Rejected",
      "Resubmitted",
      "Refunded",
    ],
    required: true,
  },

  remarks: {
    type: String,
    trim: true,
    default: "",
  },

  performedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },

  date: {
    type: Date,
    default: Date.now,
  },
});

// ========================================
// SALES RETURN SCHEMA
// ========================================

const salesReturnSchema = new mongoose.Schema(
  {
    items: { type: [mongoose.Schema.Types.Mixed], default: undefined },
    installmentId: String,
    requestId: String,
    invoiceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "SalesBilling",
      required: true,
      index: true,
    },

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

    originalQuantity: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: "Original quantity must be an integer.",
      },
    },

    returnQuantity: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: function (value) {
          return (
            Number.isInteger(value) &&
            value <= this.originalQuantity
          );
        },
        message: "Invalid return quantity.",
      },
    },

    price: {
      type: Number,
      required: true,
      min: 0,
    },

    gst: {
      type: Number,
      required: true,
      enum: [0, 5, 12, 18, 28, 40],
    },

    subtotal: {
      type: Number,
      required: true,
      min: 0,
    },

    gstAmount: {
      type: Number,
      required: true,
      min: 0,
    },

    refundAmount: {
      type: Number,
      required: true,
      min: 0,
    },

    returnDate: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },

    reason: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },

    remarks: {
      type: String,
      trim: true,
      default: "",
    },

    // ========================================
    // APPROVAL MANAGEMENT
    // ========================================

    approvalStatus: {
      type: String,
      enum: [
        "Pending Approval",
        "Approved",
        "Rejected",
      ],
      default: "Pending Approval",
    },

    rejectionReason: {
      type: String,
      trim: true,
      default: "",
    },

    approvedAt: {
      type: Date,
      default: null,
    },

    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    rejectedAt: {
      type: Date,
      default: null,
    },

    rejectedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    // ========================================
    // REFUND MANAGEMENT
    // ========================================

    refundStatus: {
      type: String,
      enum: [
        "Not Initiated",
        "Pending",
        "Refunded",
        "Not Applicable",
      ],
      default: "Not Initiated",
    },

    refundedAt: {
      type: Date,
      default: null,
    },

    // ========================================
    // APPROVAL HISTORY
    // ========================================

    approvalHistory: {
      type: [approvalHistorySchema],
      default: [],
    },

    // ========================================
    // ORGANIZATION OWNERSHIP
    // ========================================

    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      index: true,
      immutable: true,
    },

    // ========================================
    // USER OWNERSHIP
    // ========================================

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

// ========================================
// EXISTING DATABASE INDEX
// ========================================

salesReturnSchema.index({
  invoiceId: 1,
  createdBy: 1,
  approvalStatus: 1,
});

// ========================================
// ORGANIZATION DATABASE INDEXES
// ========================================

// Invoice-wise return quantity validation

salesReturnSchema.index({
  organizationId: 1,
  invoiceId: 1,
  approvalStatus: 1,
});

// Employee-wise return filtering

salesReturnSchema.index({
  organizationId: 1,
  createdBy: 1,
});

// Organization approval filtering

salesReturnSchema.index({
  organizationId: 1,
  approvalStatus: 1,
});

// Organization refund filtering

salesReturnSchema.index({
  organizationId: 1,
  refundStatus: 1,
});

// Organization return listing

salesReturnSchema.index({
  organizationId: 1,
  createdAt: -1,
});

// ========================================
// EXPORT MODEL
// ========================================

module.exports = mongoose.model(
  "SalesReturn",
  salesReturnSchema
);
