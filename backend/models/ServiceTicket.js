const mongoose = require("mongoose");

const { ObjectId } = mongoose.Schema.Types;

const serviceTicketSchema = new mongoose.Schema(
  {
    ...require("../services/recordFields")(),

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

    subject: {
      type: String,
      required: true,
      trim: true,
    },

    description: {
      type: String,
      required: true,
      trim: true,
    },

    issueType: {
      type: String,
      trim: true,
      maxlength: 100,
    },

    // ========================================
    // ASSIGNMENT
    // ========================================

    assignedTo: {
      type: String,
      required: true,
      trim: true,
    },

    assignedUserId: {
      type: ObjectId,
      ref: "User",
    },

    orderId: {
      type: ObjectId,
      ref: "SalesOrder",
    },

    // ========================================
    // PRIORITY AND STATUS
    // ========================================

    priority: {
      type: String,
      enum: [
        "Low",
        "Medium",
        "High",
        "Urgent",
      ],
      default: "Medium",
    },

    status: {
      type: String,
      enum: [
        "Open",
        "In Progress",
        "Resolved",
        "Closed",
      ],
      default: "Open",
    },

    // ========================================
    // TICKET SCHEDULE
    // ========================================

    date: {
      type: Date,
      required: true,
    },

    due: Date,

    // ========================================
    // RESOLUTION
    // ========================================

    resolvedAt: Date,

    resolvedBy: {
      type: ObjectId,
      ref: "User",
    },

    resolvedByName: String,

    resolutionRemark: {
      type: String,
      maxlength: 1000,
    },

    // ========================================
    // TICKET CLOSURE
    // ========================================

    closedAt: Date,

    closedBy: {
      type: ObjectId,
      ref: "User",
    },

    closedByName: String,

    closureRemark: {
      type: String,
      maxlength: 1000,
    },

    // ========================================
    // TICKET REOPENING
    // ========================================

    reopenedAt: Date,

    reopenedBy: {
      type: ObjectId,
      ref: "User",
    },

    reopenedByName: String,

    reopenReason: {
      type: String,
      maxlength: 1000,
    },

    reopenCount: {
      type: Number,
      default: 0,
      min: 0,
    },

    // ========================================
    // ESCALATION MANAGEMENT
    // ========================================

    isEscalated: {
      type: Boolean,
      default: false,
    },

    escalatedAt: Date,

    escalatedBy: {
      type: ObjectId,
      ref: "User",
    },

    escalatedByName: String,

    escalationReason: {
      type: String,
      maxlength: 1000,
    },

    escalationHistory: [
      {
        action: {
          type: String,
          enum: ["Escalated", "Cleared"],
          required: true,
        },

        date: {
          type: Date,
          default: Date.now,
        },

        by: {
          type: ObjectId,
          ref: "User",
        },

        name: String,

        reason: {
          type: String,
          maxlength: 1000,
        },
      },
    ],

    // ========================================
    // RESOLUTION HISTORY
    // ========================================

    resolutionHistory: [
      {
        date: Date,

        by: {
          type: ObjectId,
          ref: "User",
        },

        name: String,

        previousStatus: String,

        status: String,

        remark: String,
      },
    ],

    // ========================================
    // ORGANIZATION OWNERSHIP
    // ========================================

    organizationId: {
      type: ObjectId,
      ref: "Organization",
      required: true,
      immutable: true,
      index: true,
    },

    createdBy: {
      type: ObjectId,
      ref: "User",
      required: true,
      immutable: true,
      index: true,
    },
  },

  {
    timestamps: true,
    optimisticConcurrency: true,
  }
);

// ========================================
// DATABASE INDEXES
// ========================================

serviceTicketSchema.index({
  organizationId: 1,
  createdBy: 1,
});

serviceTicketSchema.index({
  organizationId: 1,
  status: 1,
});

serviceTicketSchema.index({
  organizationId: 1,
  priority: 1,
});

serviceTicketSchema.index({
  organizationId: 1,
  assignedTo: 1,
});

serviceTicketSchema.index({
  organizationId: 1,
  assignedUserId: 1,
});

serviceTicketSchema.index({
  organizationId: 1,
  date: -1,
});

serviceTicketSchema.index({
  organizationId: 1,
  createdAt: -1,
});

serviceTicketSchema.index({
  organizationId: 1,
  status: 1,
  due: 1,
});

serviceTicketSchema.index({
  organizationId: 1,
  isEscalated: 1,
});

module.exports = mongoose.model(
  "ServiceTicket",
  serviceTicketSchema
);