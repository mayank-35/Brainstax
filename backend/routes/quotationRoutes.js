const express = require("express");
const mongoose = require("mongoose");

const Quotation = require("../models/Quotation");
const Lead = require("../models/Lead");
const SalesOrder = require("../models/SalesOrder");

const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

router.use(authMiddleware);

// ========================================
// VERIFY USER AND ORGANIZATION
// ========================================

router.use((req, res, next) => {
  const userId =
    req.user?.id ||
    req.user?.userId ||
    req.user?._id;

  const organizationId = req.user?.organizationId;

  if (!mongoose.isValidObjectId(userId)) {
    return res.status(401).json({
      success: false,
      message: "Invalid user. Please login again.",
    });
  }

  if (!mongoose.isValidObjectId(organizationId)) {
    return res.status(403).json({
      success: false,
      message: "No valid organization assigned.",
    });
  }

  if (!["Admin", "Employee"].includes(req.user.role)) {
    return res.status(403).json({
      success: false,
      message: "Access denied.",
    });
  }

  req.ownerId = userId;
  req.organizationId = organizationId;
  req.isAdmin = req.user.role === "Admin";

  next();
});

// ========================================
// ORGANIZATION-BASED ACCESS FILTER
// ========================================

const getAccessFilter = (req) => {
  const filter = {
    organizationId: req.organizationId,
  };

  if (!req.isAdmin) {
    filter.createdBy = req.ownerId;
  }

  return filter;
};

// ========================================
// CUSTOM API ERROR
// ========================================

const apiError = (status, message) => {
  const error = new Error(message);

  error.statusCode = status;

  return error;
};

// ========================================
// ERROR HANDLER
// ========================================

const handleError = (res, error) => {
  if (error.code === 11000) {
    return res.status(409).json({
      success: false,
      message:
        "A sales order already exists for this lead or quotation",
    });
  }

  if (error.name === "VersionError") {
    return res.status(409).json({
      success: false,
      message:
        "Quotation has changed. Please refresh.",
    });
  }

  const validationError = [
    "ValidationError",
    "CastError",
  ].includes(error.name);

  const status =
    error.statusCode ||
    (validationError ? 400 : 500);

  if (status === 500) {
    console.error("Quotation Error:", error);
  }

  return res.status(status).json({
    success: false,

    message:
      status === 500
        ? "Something went wrong"
        : error.message,
  });
};

// ========================================
// CHECK QUOTATION EXPIRY
// ========================================

const isExpired = (quotation) => {
  const expiry = new Date(quotation.validUntil);

  expiry.setUTCHours(23, 59, 59, 999);

  return expiry < new Date();
};

// ========================================
// VALIDATE QUOTATION ID
// ========================================

router.param("id", (req, res, next, id) => {
  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid quotation ID",
    });
  }

  next();
});

// ========================================
// GET ALL QUOTATIONS
// ========================================

router.get("/", async (req, res) => {
  try {
    const quotations = await Quotation.find(
      getAccessFilter(req)
    ).sort({ createdAt: -1 });

    res.json({
      success: true,

      quotations,
    });

  } catch (error) {
    handleError(res, error);
  }
});

// ========================================
// GET SINGLE QUOTATION
// ========================================

router.get("/:id", async (req, res) => {
  try {
    const quotation = await Quotation.findOne({
      _id: req.params.id,

      ...getAccessFilter(req),
    });

    if (!quotation) {
      throw apiError(
        404,
        "Quotation not found"
      );
    }

    res.json({
      success: true,

      quotation,
    });

  } catch (error) {
    handleError(res, error);
  }
});

// ========================================
// CREATE QUOTATION
// ========================================

router.post("/", async (req, res) => {
  try {
    const {
      leadId,
      quotationType = "Sales",
      items,
      gst,
      validUntil,
      notes,
    } = req.body;

    // Validate Quotation Type

    if (quotationType !== "Sales") {
      throw apiError(
        400,
        "Rental quotations are not enabled yet"
      );
    }

    // Validate Lead ID

    if (!mongoose.isValidObjectId(leadId)) {
      throw apiError(
        400,
        "Please select a valid lead"
      );
    }

    // Validate Products

    if (
      !Array.isArray(items) ||
      items.length === 0
    ) {
      throw apiError(
        400,
        "At least one product is required"
      );
    }

    // Verify Lead Access

    const lead = await Lead.findOne({
      _id: leadId,

      ...getAccessFilter(req),
    });

    if (!lead) {
      throw apiError(
        404,
        "Lead not found"
      );
    }

    if (lead.status === "Lost") {
      throw apiError(
        400,
        "Cannot create quotation for a lost lead"
      );
    }

    // Create Quotation

    const quotation = await Quotation.create({
      leadId: lead._id,

      customer: lead.name,

      company: lead.company,

      email: lead.email,

      phone: lead.phone,

      quotationType,

      items: items.map((item) => ({
        product: item?.product,

        quantity: item?.quantity,

        price: item?.price,
      })),

      gst,

      validUntil,

      notes,

      status: "Draft",

      organizationId: req.organizationId,

      createdBy: req.ownerId,
    });

    res.status(201).json({
      success: true,

      message: "Quotation created successfully",

      quotation,
    });

  } catch (error) {
    handleError(res, error);
  }
});

// ========================================
// UPDATE QUOTATION
// ========================================

router.put("/:id", async (req, res) => {
  try {
    const quotation = await Quotation.findOne({
      _id: req.params.id,

      ...getAccessFilter(req),
    });

    if (!quotation) {
      throw apiError(
        404,
        "Quotation not found"
      );
    }

    // Only Draft and Rejected Quotations
    // can be edited.

    if (
      !["Draft", "Rejected"].includes(
        quotation.status
      )
    ) {
      throw apiError(
        400,
        "Only draft or rejected quotations can be edited"
      );
    }

    const previousStatus = quotation.status;

    const previousUpdatedAt =
      quotation.updatedAt;

    // Update Products

    if (req.body.items !== undefined) {
      if (
        !Array.isArray(req.body.items) ||
        req.body.items.length === 0
      ) {
        throw apiError(
          400,
          "At least one product is required"
        );
      }

      quotation.items = req.body.items.map(
        (item) => ({
          product: item?.product,

          quantity: item?.quantity,

          price: item?.price,
        })
      );
    }

    // Allowed Editable Fields

    const allowedFields = [
      "gst",
      "validUntil",
      "notes",
    ];

    allowedFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        quotation[field] = req.body[field];
      }
    });

    // Reset quotation to Draft

    quotation.status = "Draft";

    // Run schema validation and GST calculation

    await quotation.validate();

    const updatedQuotation =
      await Quotation.findOneAndUpdate(
        {
          _id: quotation._id,

          ...getAccessFilter(req),

          status: previousStatus,

          updatedAt: previousUpdatedAt,
        },
        {
          $set: {
            items: quotation.items,

            gst: quotation.gst,

            validUntil: quotation.validUntil,

            notes: quotation.notes,

            subtotal: quotation.subtotal,

            gstAmount: quotation.gstAmount,

            totalAmount: quotation.totalAmount,

            status: "Draft",
          },
        },
        {
          new: true,

          runValidators: true,
        }
      );

    if (!updatedQuotation) {
      throw apiError(
        409,
        "Quotation has changed. Please refresh."
      );
    }

    res.json({
      success: true,

      message: "Quotation updated successfully",

      quotation: updatedQuotation,
    });

  } catch (error) {
    handleError(res, error);
  }
});

// ========================================
// UPDATE QUOTATION STATUS
// ========================================

router.patch("/:id/status", async (req, res) => {
  try {
    const { status } = req.body;

    // Only Admin can approve or reject

    if (
      ["Approved", "Rejected"].includes(status) &&
      !req.isAdmin
    ) {
      throw apiError(
        403,
        "Only Admin can approve or reject quotations"
      );
    }

    const quotation = await Quotation.findOne({
      _id: req.params.id,

      ...getAccessFilter(req),
    });

    if (!quotation) {
      throw apiError(
        404,
        "Quotation not found"
      );
    }

    // Allowed Status Transitions

    const transitions = {
      Draft: ["Sent"],

      Sent: ["Approved", "Rejected"],

      Rejected: ["Draft"],

      Approved: [],

      Converted: [],
    };

    if (
      !transitions[quotation.status]?.includes(
        status
      )
    ) {
      throw apiError(
        400,
        "Invalid quotation status transition"
      );
    }

    // Prevent expired quotation approval

    if (
      ["Sent", "Approved"].includes(status) &&
      isExpired(quotation)
    ) {
      throw apiError(
        400,
        "Quotation has expired"
      );
    }

    const updatedQuotation =
      await Quotation.findOneAndUpdate(
        {
          _id: quotation._id,

          ...getAccessFilter(req),

          status: quotation.status,

          updatedAt: quotation.updatedAt,
        },
        {
          $set: {
            status,
          },
        },
        {
          new: true,

          runValidators: true,
        }
      );

    if (!updatedQuotation) {
      throw apiError(
        409,
        "Quotation has changed. Please refresh."
      );
    }

    res.json({
      success: true,

      message: "Quotation status updated",

      quotation: updatedQuotation,
    });

  } catch (error) {
    handleError(res, error);
  }
});

// ========================================
// CONVERT QUOTATION TO SALES ORDER
// ========================================

router.post("/:id/convert", async (req, res) => {
  let session;

  try {
    // Verify Sales Order Organization Support

    if (!SalesOrder.schema.path("organizationId")) {
      throw apiError(
        503,
        "Sales order organization integration is pending"
      );
    }

    await SalesOrder.init();

    await Quotation.init();

    session = await mongoose.startSession();

    let result;

    await session.withTransaction(async () => {

      // ========================================
      // VERIFY QUOTATION ACCESS
      // ========================================

      const quotation = await Quotation.findOne({
        _id: req.params.id,

        ...getAccessFilter(req),
      }).session(session);

      if (!quotation) {
        throw apiError(
          404,
          "Quotation not found"
        );
      }

      // ========================================
      // PREVENT DUPLICATE CONVERSION
      // ========================================

      if (
        quotation.status === "Converted" ||
        quotation.salesOrderId
      ) {
        throw apiError(
          409,
          "Quotation is already converted"
        );
      }

      // ========================================
      // VERIFY APPROVAL STATUS
      // ========================================

      if (quotation.status !== "Approved") {
        throw apiError(
          400,
          "Only approved quotations can be converted"
        );
      }

      if (quotation.quotationType !== "Sales") {
        throw apiError(
          400,
          "Only sales quotations can be converted"
        );
      }

      // ========================================
      // VERIFY EXPIRY
      // ========================================

      if (isExpired(quotation)) {
        throw apiError(
          400,
          "Quotation has expired"
        );
      }

      // ========================================
      // VERIFY PRODUCT COUNT
      // ========================================

      if (quotation.items.length !== 1) {
        throw apiError(
          400,
          "Multiple-product conversion is not enabled yet"
        );
      }

      // ========================================
      // VERIFY LINKED LEAD
      // ========================================

      const lead = await Lead.findOne({
        _id: quotation.leadId,

        organizationId: req.organizationId,
      }).session(session);

      if (!lead) {
        throw apiError(
          404,
          "Linked lead not found"
        );
      }

      // Employee must own the linked lead

      if (
        !req.isAdmin &&
        String(lead.createdBy) !==
          String(req.ownerId)
      ) {
        throw apiError(
          403,
          "You do not have access to the linked lead"
        );
      }

      if (lead.status === "Lost") {
        throw apiError(
          400,
          "Cannot convert quotation for a lost lead"
        );
      }

      // ========================================
      // PREVENT DUPLICATE SALES ORDER
      // ========================================

      // Includes legacy orders linked to the
      // exact same quotation or lead.

      const existingOrder = await SalesOrder.findOne({
        $or: [
          {
            quotationId: quotation._id,
          },
          {
            leadId: quotation.leadId,
          },
        ],
      }).session(session);

      if (existingOrder) {
        throw apiError(
          409,
          "A sales order already exists for this lead or quotation"
        );
      }

      // ========================================
      // PREPARE SALES ORDER
      // ========================================

      const item = quotation.items[0];

      const conversionDate = new Date();

      const quotationNumber =
        `QT-${String(quotation._id)
          .slice(-6)
          .toUpperCase()}`;

      // ========================================
      // CREATE SALES ORDER
      // ========================================

      const [salesOrder] = await SalesOrder.create(
        [
          {
            leadId: quotation.leadId,

            quotationId: quotation._id,

            customer: quotation.customer,

            company:
              quotation.company || "Individual",

            product: item.product,

            quantity: item.quantity,

            price: item.price,

            gst: quotation.gst,

            date: conversionDate
              .toISOString()
              .slice(0, 10),

            status: "Pending",

            payment: "Unpaid",

            approvalStatus: "Pending Approval",

            approvedBy: null,

            approvedAt: null,

            rejectedBy: null,

            rejectedAt: null,

            rejectionReason: "",

            // ========================================
            // INITIAL APPROVAL HISTORY
            // ========================================

            approvalHistory: [
              {
                action: "Pending Approval",

                actor: req.ownerId,

                reason:
                  `Sales order created from approved quotation ${quotationNumber}. Submitted for sales order approval.`,

                date: conversionDate,
              },
            ],

            // ========================================
            // ORGANIZATION AND OWNERSHIP
            // ========================================

            organizationId: req.organizationId,

            // Preserve original quotation ownership.
            // The actor above records who actually
            // performed the conversion.

            createdBy: quotation.createdBy,
          },
        ],
        { session }
      );

      // ========================================
      // UPDATE QUOTATION
      // ========================================

      quotation.status = "Converted";

      quotation.salesOrderId = salesOrder._id;

      quotation.convertedAt = conversionDate;

      await quotation.save({ session });

      // ========================================
      // UPDATE LINKED LEAD
      // ========================================

      lead.status = "Won";

      await lead.save({ session });

      // ========================================
      // PREPARE RESPONSE
      // ========================================

      result = {
        quotation,

        salesOrder,
      };
    });

    res.status(201).json({
      success: true,

      message:
        "Quotation converted to sales order successfully",

      quotation: result.quotation,

      salesOrder: result.salesOrder,
    });

  } catch (error) {
    handleError(res, error);

  } finally {
    if (session) {
      await session.endSession();
    }
  }
});

// ========================================
// DELETE QUOTATION
// ========================================

router.delete("/:id", async (req, res) => {
  try {
    const quotation = await Quotation.findOne({
      _id: req.params.id,

      ...getAccessFilter(req),
    });

    if (!quotation) {
      throw apiError(
        404,
        "Quotation not found"
      );
    }

    // Only Draft and Rejected quotations
    // can be deleted.

    if (
      !["Draft", "Rejected"].includes(
        quotation.status
      )
    ) {
      throw apiError(
        400,
        "Only draft or rejected quotations can be deleted"
      );
    }

    const deletedQuotation =
      await Quotation.findOneAndDelete({
        _id: quotation._id,

        ...getAccessFilter(req),

        status: quotation.status,

        updatedAt: quotation.updatedAt,
      });

    if (!deletedQuotation) {
      throw apiError(
        409,
        "Quotation has changed. Please refresh."
      );
    }

    res.json({
      success: true,

      message: "Quotation deleted successfully",
    });

  } catch (error) {
    handleError(res, error);
  }
});

module.exports = router;