const mongoose = require("mongoose");

const leadSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    company: {
      type: String,
      required: true,
      trim: true,
    },

    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },

    phone: {
      type: String,
      required: true,
      trim: true,
    },

    location: {
      type: String,
      required: true,
      trim: true,
    },

    value: {
      type: Number,
      required: true,
      min: 0,
    },

    status: {
      type: String,
      enum: ["Open", "Won", "Lost"],
      default: "Open",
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

// Organization-based data access indexes

leadSchema.index({
  organizationId: 1,
  createdBy: 1,
  createdAt: -1,
});

leadSchema.index({
  organizationId: 1,
  createdAt: -1,
});

module.exports = mongoose.model("Lead", leadSchema);