const mongoose = require("mongoose");

// ========================================
// QUOTATION ITEM SCHEMA
// ========================================

const quotationItemSchema = new mongoose.Schema({
  productId: { type: mongoose.Schema.Types.ObjectId, ref: "Product" },
  sku: String, hsn: String, unit: String,
  components: { type: [mongoose.Schema.Types.Mixed], default: undefined },
  discountType: { type: String, enum: ["percent","fixed"], default: "percent" },
  discount: { type: Number, default: 0, min: 0 },
  taxRate: Number,
  lineSubtotal: Number,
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

// ========================================
// QUOTATION ACTIVITY SCHEMA
// ========================================

const quotationActivitySchema = new mongoose.Schema({
  action: {
    type: String,
    required: true,
    enum: [
      "Created",
      "Updated",
      "Sent",
      "Approved",
      "Rejected",
      "Converted", "Cancelled",
      "Revised",
      "Resubmitted",
      "Note Added",
      "Attachment Added",
      "Attachment Removed",
    ],
  },

  description: {
    type: String,
    required: true,
    trim: true,
    maxlength: 2000,
  },

  performedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },

  // Optional for events recorded before actor snapshots were introduced.
  performedByName: { type: String, trim: true },
  performedByRole: { type: String, trim: true },

  previousStatus: {
    type: String,
    default: "",
  },

  newStatus: {
    type: String,
    default: "",
  },

  date: {
    type: Date,
    default: Date.now,
    required: true,
  },
});

// ========================================
// MAIN QUOTATION SCHEMA
// ========================================

const quotationSchema = new mongoose.Schema(
  {
    // ========================================
    // LEAD AND CUSTOMER REFERENCES
    // ========================================

    leadId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Lead",
      default: null,
    },

    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Contact",
      default: null,
    },

    salesOrderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "SalesOrder",
      default: null,
    },

    // ========================================
    // CUSTOMER DETAILS
    // ========================================

    customer: {
      type: String,
      required: true,
      trim: true,
    },

    company: {
      type: String,
      trim: true,
      default: "",
    },

    email: {
      type: String,
      trim: true,
      default: "",
    },

    phone: {
      type: String,
      trim: true,
      default: "",
    },

    city: {
      type: String,
      trim: true,
      default: "",
    },

    billingAddress: {
      type: String,
      trim: true,
      default: "",
      maxlength: 2000,
    },

    shippingAddress: {
      type: String,
      trim: true,
      default: "",
      maxlength: 2000,
    },

    // ========================================
    // PROJECT AND ENTITY DETAILS
    // ========================================

    project: {
      type: String,
      trim: true,
      default: "",
      maxlength: 200,
    },

    entity: {
      type: String,
      trim: true,
      default: "",
      maxlength: 200,
    },

    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    // ========================================
    // QUOTATION TYPE
    // ========================================

    quotationType: {
      type: String,
      enum: ["Sales", "Rental"],
      default: "Sales",
    },

    // ========================================
    // PRODUCTS AND PRICING
    // ========================================

    items: {
      type: [quotationItemSchema],
      validate: {
        validator: (items) =>
          Array.isArray(items) && items.length > 0,
        message: "At least one product is required",
      },
    },

    cancellationReason: String,
    freight: {type:Number, default:0, min:0},
    freightMode: {type:String, enum:["One way","Two Way","FOR Basis"], default:"One way"},
    freightGST: Number,
    subtotal: {
      type: Number,
      default: 0,
      min: 0,
    },

    gst: {
      type: Number,
      enum: [0, 5, 12, 18, 28, 40],
      default: 18,
    },

    gstAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    totalAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    // ========================================
    // QUOTATION DATES
    // ========================================

    quotationDate: {
      type: Date,
      default: Date.now,
    },

    validUntil: {
      type: Date,
      required: true,
    },

    followUpDate: {
      type: Date,
      default: null,
    },

    closingDate: {
      type: Date,
      default: null,
    },

    // ========================================
    // STATUS AND CONVERSION
    // ========================================

    status: {
      type: String,
      enum: [
        "Draft",
        "Sent",
        "Approved",
        "Rejected",
        "Converted", "Cancelled",
      ],
      default: "Draft",
    },

    rentalStart: Date,
    rentalEnd: Date,
    rentalOrderId: {type: mongoose.Schema.Types.ObjectId, ref:"RentalOrder"},
    convertedAt: {
      type: Date,
      default: null,
    },

    quoteNotes: [{
      text: { type: String, required: true, trim: true, maxlength: 4000 },
      category: { type: String, required: true, enum: ["Internal", "Client", "Operations", "Finance"] },
      author: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
      authorName: { type: String, required: true },
      createdAt: { type: Date, default: Date.now },
      attachmentId: mongoose.Schema.Types.ObjectId,
      mentions: [{ _id: mongoose.Schema.Types.ObjectId, name: String }],
    }],
    customFields: [{
      _id: false,
      label: { type: String, required: true, maxlength: 80 },
      kind: { type: String, enum: ["Text", "Number", "Date", "Drop-down"], required: true },
      options: [String],
      value: { type: String, maxlength: 500 },
      active: Boolean,
    }],
    revisions: {
      type: [new mongoose.Schema({
        number: { type: Number, required: true, min: 1 },
        date: { type: Date, required: true },
        revisedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        revisedByName: { type: String, required: true },
        reason: { type: String, required: true, trim: true, maxlength: 1000 },
        previous: { type: mongoose.Schema.Types.Mixed, required: true },
        current: { type: mongoose.Schema.Types.Mixed, required: true },
      }, { _id: false })],
      default: undefined,
    },

    revisionNumber: {
      type: Number,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: "Revision number must be a whole number",
      },
    },

    notes: {
      type: String,
      default: "",
    },

    // ========================================
    // QUOTATION ACTIVITY HISTORY
    // ========================================

    attachments: [{
      name: { type: String, required: true, maxlength: 180 },
      mime: { type: String, required: true },
      size: { type: Number, required: true },
      uploadedAt: { type: Date, required: true },
      uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
      uploadedByName: { type: String, required: true },
    }],

    // Keep bytes out of normal reads, including lists and conversion responses.
    // A single document makes file, metadata and activity changes atomic.
    attachmentFiles: {
      type: Map,
      of: new mongoose.Schema({ data: Buffer, preview: String }, { _id: false }),
      select: false,
    },

    activityHistory: {
      type: [quotationActivitySchema],
      default: [],
    },

    // ========================================
    // ORGANIZATION OWNERSHIP
    // ========================================

    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      immutable: true,
      index: true,
    },

    // ========================================
    // USER OWNERSHIP
    // ========================================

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
// VALIDATION AND AUTOMATIC CALCULATION
// ========================================

quotationSchema.pre("validate", function () {
  // Exactly one quotation source is required.

  if (!this.leadId && !this.customerId) {
    this.invalidate(
      "customerId",
      "Please select a lead or customer"
    );
  }

  if (this.leadId && this.customerId) {
    this.invalidate(
      "customerId",
      "Select either a lead or customer, not both"
    );
  }

  // ========================================
  // AUTOMATIC QUOTATION CALCULATION
  // ========================================

  const items = Array.isArray(this.items)
    ? this.items
    : [];

  try {
    const {price,rentalDays} = require("../services/pricing");
    const days = this.quotationType==="Rental" ? rentalDays(this.rentalStart,this.rentalEnd) : 1;
    const totals = price(items,this.gst,this.freight,this.freightGST,days);
    this.subtotal = totals.subtotal;
    this.gstAmount = totals.gstAmount;
    this.totalAmount = totals.totalAmount;
    items.forEach((item,i) => { item.lineSubtotal = totals.lines[i].base / 100; });
  } catch (err) {
    this.invalidate("items", err.message);
  }

  // VALIDATE QUOTATION EXPIRY DATE
  // ========================================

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

  // ========================================
  // VALIDATE FOLLOW-UP DATE
  // ========================================

  if (this.followUpDate && this.quotationDate) {
    const followUp = new Date(this.followUpDate);

    followUp.setUTCHours(23, 59, 59, 999);

    if (followUp < this.quotationDate) {
      this.invalidate(
        "followUpDate",
        "Follow-up date cannot be before quotation date"
      );
    }
  }

  // ========================================
  // VALIDATE CLOSING DATE
  // ========================================

  if (this.closingDate && this.quotationDate) {
    const closing = new Date(this.closingDate);

    closing.setUTCHours(23, 59, 59, 999);

    if (closing < this.quotationDate) {
      this.invalidate(
        "closingDate",
        "Closing date cannot be before quotation date"
      );
    }
  }

  // ========================================
  // CONVERTED QUOTATION VALIDATION
  // ========================================

  if (this.status === "Converted") {
    if (this.quotationType==="Rental" ? !this.rentalOrderId : !this.salesOrderId) {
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

// ========================================
// DATABASE INDEXES
// ========================================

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

quotationSchema.index({
  organizationId: 1,
  customerId: 1,
});

quotationSchema.index({
  organizationId: 1,
  assignedTo: 1,
});

quotationSchema.index({
  organizationId: 1,
  quotationType: 1,
  status: 1,
});

quotationSchema.index({
  organizationId: 1,
  followUpDate: 1,
});

quotationSchema.index({
  organizationId: 1,
  closingDate: 1,
});

// ========================================
// PREVENT DUPLICATE SALES ORDER LINKING
// ========================================

quotationSchema.index(
  { createdBy: 1, salesOrderId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      salesOrderId: { $type: "objectId" },
    },
  }
);

// ========================================
// EXPORT MODEL
// ========================================

module.exports = mongoose.model(
  "Quotation",
  quotationSchema
);
