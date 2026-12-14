const mongoose = require("mongoose");

const serviceTicketSchema = new mongoose.Schema(
  {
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

    assignedTo: {
      type: String,
      required: true,
      trim: true,
    },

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

    date: {
      type: Date,
      required: true,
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

// ========================================
// DATABASE INDEXES
// ========================================

// Organization and employee filtering

serviceTicketSchema.index({
  organizationId: 1,
  createdBy: 1,
});

// Ticket status filtering

serviceTicketSchema.index({
  organizationId: 1,
  status: 1,
});

// Ticket priority filtering

serviceTicketSchema.index({
  organizationId: 1,
  priority: 1,
});

// Assigned person filtering

serviceTicketSchema.index({
  organizationId: 1,
  assignedTo: 1,
});

// Ticket date filtering

serviceTicketSchema.index({
  organizationId: 1,
  date: -1,
});

// Ticket listing

serviceTicketSchema.index({
  organizationId: 1,
  createdAt: -1,
});

module.exports = mongoose.model(
  "ServiceTicket",
  serviceTicketSchema
);