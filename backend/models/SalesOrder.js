const mongoose = require("mongoose");

// Approval History Schema

const approvalHistorySchema = new mongoose.Schema({
  action: {
    type: String,
    enum: ["Pending Approval", "Approved", "Rejected"],
    required: true,
  },

  performedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },

  reason: {
    type: String,
    trim: true,
    default: "",
  },

  date: {
    type: Date,
    default: Date.now,
  },
});

// Sales Order Schema

const salesOrderSchema = new mongoose.Schema(
  {
    ...require("../services/recordFields")(),
    customerId:{type:mongoose.Schema.Types.ObjectId,ref:"Contact"},
    movements: {type:[mongoose.Schema.Types.Mixed],default:[]},
    purchaseOrder: { number:String, date:String, attachmentId:mongoose.Schema.Types.ObjectId },
    leadId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Lead",
      default: null,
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

    items: { type: [mongoose.Schema.Types.Mixed], default: undefined },
    subtotal: Number, freight: Number, freightGST: Number, gstAmount: Number, totalAmount: Number,
    financeVersion: { type: Number, default: 0 },
    cancellation: {
      state: { type: String, enum: ["Requested","Rejected","Approved"] },
      reason: String, requestedBy: mongoose.Schema.Types.ObjectId, requestedAt: Date,
      decidedBy: mongoose.Schema.Types.ObjectId, decidedAt: Date,
    },
    cancellationHistory: { type: [mongoose.Schema.Types.Mixed], default: undefined },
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

    gst: {
      type: Number,
      enum: [0, 5, 12, 18, 28, 40],
      default: 18,
    },

    date: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },

    status: {
      type: String,
      enum: [
        "Pending",
        "Processing",
        "Completed",
        "Cancelled",
      ],
      default: "Pending",
    },

    payment: {
      type: String,
      enum: ["Unpaid", "Partial", "Paid"],
      default: "Unpaid",
    },

    // Approval Management

    approvalStatus: {
      type: String,
      enum: [
        "Pending Approval",
        "Approved",
        "Rejected",
      ],
      default: "Pending Approval",
    },

    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    approvedAt: {
      type: Date,
      default: null,
    },

    rejectedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    rejectedAt: {
      type: Date,
      default: null,
    },

    rejectionReason: {
      type: String,
      trim: true,
      default: "",
    },

    approvalHistory: {
      type: [approvalHistorySchema],
      default: [],
    },

    // Organization Security

    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      immutable: true,
      index: true,
    },

    // Record Ownership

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

// Rejection Validation

salesOrderSchema.pre("validate", function () {
  if (
    this.approvalStatus === "Rejected" &&
    !this.rejectionReason?.trim()
  ) {
    this.invalidate(
      "rejectionReason",
      "Rejection reason is required"
    );
  }
});

// Prevent Duplicate Lead Conversion

salesOrderSchema.index(
  {
    organizationId: 1,
    leadId: 1,
  },
  {
    unique: true,
    partialFilterExpression: {
      organizationId: { $type: "objectId" },
      leadId: { $type: "objectId" },
    },
  }
);

// Prevent Duplicate Quotation Conversion

salesOrderSchema.index(
  {
    organizationId: 1,
    quotationId: 1,
  },
  {
    unique: true,
    partialFilterExpression: {
      organizationId: { $type: "objectId" },
      quotationId: { $type: "objectId" },
    },
  }
);

// Performance Indexes

salesOrderSchema.index({
  organizationId: 1,
  createdBy: 1,
});

salesOrderSchema.index({
  organizationId: 1,
  approvalStatus: 1,
});

salesOrderSchema.index({
  organizationId: 1,
  createdAt: -1,
});

salesOrderSchema.index({
  organizationId: 1,
  payment: 1,
});

// Export Mongoose Model

module.exports = mongoose.model(
  "SalesOrder",
  salesOrderSchema
);
