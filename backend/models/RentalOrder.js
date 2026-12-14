const mongoose = require("mongoose");

const rentalOrderSchema = new mongoose.Schema(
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

    product: {
      type: String,
      required: true,
      trim: true,
    },

    startDate: {
      type: Date,
      required: true,
    },

    endDate: {
      type: Date,
      required: true,
      validate: {
        validator: function (value) {
          return value >= this.startDate;
        },
        message: "End date cannot be before start date.",
      },
    },

    rate: {
      type: Number,
      required: true,
      min: 0,
    },

    quantity: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: "Quantity must be a whole number.",
      },
    },

    status: {
      type: String,
      enum: [
        "Pending",
        "Active",
        "Returned",
        "Overdue",
        "Cancelled",
      ],
      default: "Pending",
    },

    payment: {
      type: String,
      enum: ["Unpaid", "Partial", "Paid"],
      default: "Unpaid",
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

// Organization and employee filtering

rentalOrderSchema.index({
  organizationId: 1,
  createdBy: 1,
});

// Organization status filtering

rentalOrderSchema.index({
  organizationId: 1,
  status: 1,
});

// Organization payment filtering

rentalOrderSchema.index({
  organizationId: 1,
  payment: 1,
});

// Rental expiry filtering

rentalOrderSchema.index({
  organizationId: 1,
  endDate: 1,
});

// Rental order listing

rentalOrderSchema.index({
  organizationId: 1,
  createdAt: -1,
});

module.exports = mongoose.model(
  "RentalOrder",
  rentalOrderSchema
);