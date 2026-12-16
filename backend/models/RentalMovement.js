const mongoose = require("mongoose");

const rentalMovementSchema = new mongoose.Schema(
  {
    events:{type:[mongoose.Schema.Types.Mixed],default:undefined},
    initialStatus:String,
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
// VALIDATE MOVEMENT DATES
// ========================================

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

  if (
    this.status === "Returned" &&
    !this.actualReturn
  ) {
    this.invalidate(
      "actualReturn",
      "Actual return date is required."
    );
  }

  if (
    this.status === "Delivered" &&
    !this.deliveryDate
  ) {
    this.invalidate(
      "deliveryDate",
      "Delivery date is required."
    );
  }
});

// ========================================
// DATABASE INDEXES
// ========================================

// Preserve existing duplicate protection

rentalMovementSchema.index(
  { rentalId: 1, createdBy: 1 },
  { unique: true }
);

// Prevent duplicate movements within organization

rentalMovementSchema.index(
  {
    organizationId: 1,
    rentalId: 1,
  },
  {
    unique: true,
    partialFilterExpression: {
      organizationId: {
        $type: "objectId",
      },
    },
  }
);

// Organization and employee filtering

rentalMovementSchema.index({
  organizationId: 1,
  createdBy: 1,
});

// Movement status filtering

rentalMovementSchema.index({
  organizationId: 1,
  status: 1,
});

// Expected return filtering

rentalMovementSchema.index({
  organizationId: 1,
  expectedReturn: 1,
});

// Movement listing

rentalMovementSchema.index({
  organizationId: 1,
  createdAt: -1,
});

// Whole-order movements recorded before item tracking are the opening balances.
rentalMovementSchema.statics.progress=function(order,movement){
  const status=movement?.initialStatus||movement?.status||"Pending";
  const rows=(order.items?.length?order.items:[order]).map(({product,quantity})=>({
    product,quantity,dispatched:status==="Pending"?0:quantity,
    delivered:["Delivered","Returned"].includes(status)||status==="Overdue"&&movement.deliveryDate?quantity:0,
    returned:status==="Returned"?quantity:0
  }));
  for(const event of movement?.events||[])rows[event.index][event.kind]+=event.quantity;
  return rows;
};

module.exports = mongoose.model(
  "RentalMovement",
  rentalMovementSchema
);