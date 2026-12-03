const mongoose = require("mongoose");

const rentalMovementSchema = new mongoose.Schema(
  {
    rentalId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "RentalOrder",
      required: true,
      index: true,
    },

    customer: {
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

    dispatchDate: {
      type: Date,
      required: true,
    },

    deliveryDate: {
      type: Date,
      default: null,
    },

    expectedReturn: {
      type: Date,
      required: true,
    },

    actualReturn: {
      type: Date,
      default: null,
    },

    condition: {
      type: String,
      enum: [
        "Good",
        "Fair",
        "Damaged",
        "Needs Maintenance",
      ],
      default: "Good",
    },

    status: {
      type: String,
      enum: [
        "Pending",
        "Dispatched",
        "In Transit",
        "Delivered",
        "Returned",
        "Overdue",
      ],
      default: "Pending",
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

// Validate movement dates
rentalMovementSchema.pre("validate", function () {
  if (this.expectedReturn < this.dispatchDate) {
    this.invalidate(
      "expectedReturn",
      "Expected return cannot be before dispatch date."
    );
  }

  if (
    this.deliveryDate &&
    this.deliveryDate < this.dispatchDate
  ) {
    this.invalidate(
      "deliveryDate",
      "Delivery date cannot be before dispatch date."
    );
  }

  if (
    this.actualReturn &&
    this.actualReturn <
      (this.deliveryDate || this.dispatchDate)
  ) {
    this.invalidate(
      "actualReturn",
      "Invalid actual return date."
    );
  }

  if (this.status === "Returned" && !this.actualReturn) {
    this.invalidate(
      "actualReturn",
      "Actual return date is required."
    );
  }

  if (this.status === "Delivered" && !this.deliveryDate) {
    this.invalidate(
      "deliveryDate",
      "Delivery date is required."
    );
  }
});

// Prevent duplicate movements for the same rental order
rentalMovementSchema.index(
  { rentalId: 1, createdBy: 1 },
  { unique: true }
);

module.exports = mongoose.model(
  "RentalMovement",
  rentalMovementSchema
);