const mongoose = require("mongoose");

const { ObjectId } = mongoose.Schema.Types;

const schema = new mongoose.Schema(
  {
    ...require("../services/recordFields")(),

    organizationId: {
      type: ObjectId,
      required: true,
      immutable: true,
    },

    createdBy: {
      type: ObjectId,
      required: true,
      immutable: true,
    },

    // ========================================
    // TASK ASSIGNMENT
    // ========================================

    assignedTo: {
      type: ObjectId,
      ref: "User",
      required: true,
    },

    assigneeName: String,

    watchers: [
      {
        userId: {
          type: ObjectId,
          ref: "User",
          required: true,
        },

        name: String,

        addedAt: {
          type: Date,
          default: Date.now,
        },

        addedBy: {
          type: ObjectId,
          ref: "User",
        },
      },
    ],

    // ========================================
    // LINKED RECORDS
    // ========================================

    ticketId: {
      type: ObjectId,
      ref: "ServiceTicket",
    },

    previousId: {
      type: ObjectId,
      ref: "Task",
    },

    // ========================================
    // TASK INFORMATION
    // ========================================

    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },

    description: {
      type: String,
      maxlength: 4000,
    },

    department: {
      type: String,
      maxlength: 120,
    },

    type: {
      type: String,
      required: true,
      maxlength: 120,
    },

    // ========================================
    // TASK SCHEDULE
    // ========================================

    start: {
      type: Date,
      required: true,
    },

    due: {
      type: Date,
      required: true,
    },

    reminderAt: {
      type: Date,
      default: null,
    },

    reminderEnabled: {
      type: Boolean,
      default: false,
    },

    // ========================================
    // PRIORITY AND STATUS
    // ========================================

    priority: {
      type: String,
      enum: ["Low", "Medium", "High", "Urgent"],
      default: "Medium",
    },

    status: {
      type: String,
      enum: [
        "Pending",
        "In Progress",
        "Waiting",
        "Completed",
      ],
      default: "Pending",
    },

    // ========================================
    // RECURRING TASK CONFIGURATION
    // ========================================

    repeat: {
      type: String,
      enum: [
        "None",
        "Daily",
        "Weekly",
        "Monthly",
        "Weekdays",
        "Custom",
      ],
      default: "None",
    },

    interval: {
      type: Number,
      min: 1,
      max: 365,
      default: 1,
      validate: {
        validator: Number.isInteger,
        message: "Repeat interval must be an integer",
      },
    },

    recurrenceDay: {
      type: Number,
      min: 1,
      max: 31,
      validate: {
        validator: Number.isInteger,
        message: "Invalid recurrence day",
      },
    },

    // ========================================
    // TASK COMMENTS
    // ========================================

    comments: [
      {
        author: ObjectId,

        name: String,

        text: {
          type: String,
          required: true,
          trim: true,
          maxlength: 4000,
        },

        date: {
          type: Date,
          default: Date.now,
        },
      },
    ],

    // ========================================
    // TASK CHECKLIST
    // ========================================

    checklist: [
      {
        text: {
          type: String,
          required: true,
          trim: true,
          maxlength: 300,
        },

        done: {
          type: Boolean,
          default: false,
        },

        completedAt: Date,

        completedBy: {
          type: ObjectId,
          ref: "User",
        },
      },
    ],

    // ========================================
    // TASK COMPLETION
    // ========================================

    completedAt: Date,

    completedBy: ObjectId,

    completionRemark: {
      type: String,
      maxlength: 1000,
    },

    proofRequired: {
      type: Boolean,
      default: false,
    },

    completionProofIds: [
      {
        type: ObjectId,
      },
    ],
  },

  {
    timestamps: true,
    optimisticConcurrency: true,
  }
);

// ========================================
// DATABASE INDEXES
// ========================================

schema.index({
  organizationId: 1,
  assignedTo: 1,
  due: 1,
});

schema.index({
  organizationId: 1,
  status: 1,
  due: 1,
});

schema.index({
  organizationId: 1,
  reminderEnabled: 1,
  reminderAt: 1,
});

schema.index({
  organizationId: 1,
  "watchers.userId": 1,
});

// Prevent duplicate recurring task generation

schema.index(
  {
    previousId: 1,
  },
  {
    unique: true,

    partialFilterExpression: {
      previousId: {
        $type: "objectId",
      },
    },
  }
);

module.exports = mongoose.model("Task", schema);