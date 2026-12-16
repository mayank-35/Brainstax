const mongoose = require("mongoose");

const contactSchema = new mongoose.Schema(
  {
    ...require("../services/recordFields")(),
    emailKey:{type:String,select:false},
    companyId:{type:mongoose.Schema.Types.ObjectId,ref:"Company"},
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
      match: [
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
        "Please enter a valid email address",
      ],
    },

    phone: {
      type: String,
      required: true,
      trim: true,
    },

    designation: {
      type: String,
      required: true,
      trim: true,
    },

    city: {
      type: String,
      required: true,
      trim: true,
    },

    address: {
      type: String,
      trim: true,
      default: "",
    },

    type: {
      type: String,
      enum: [
        "Customer",
        "Vendor",
        "Prospect",
      ],
      default: "Customer",
    },

    status: {
      type: String,
      enum: [
        "Active",
        "Inactive",
      ],
      default: "Active",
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

contactSchema.index({
  organizationId: 1,
  createdBy: 1,
});

// Contact type filtering

contactSchema.index({
  organizationId: 1,
  type: 1,
});

// Contact status filtering

contactSchema.index({
  organizationId: 1,
  status: 1,
});

// Email lookup

contactSchema.index({
  organizationId: 1,
  email: 1,
});

// Existing records are checked before writes. New writes also have a race-safe key.
contactSchema.index({organizationId:1,emailKey:1},{unique:true,partialFilterExpression:{emailKey:{$type:"string"}}});
contactSchema.index({organizationId:1,companyId:1});

// Contact listing

contactSchema.index({
  organizationId: 1,
  createdAt: -1,
});

module.exports = mongoose.model(
  "Contact",
  contactSchema
);
