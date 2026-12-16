const express = require("express");
const mongoose = require("mongoose");

const Quotation = require("../models/Quotation");
const Lead = require("../models/Lead");
const Contact = require("../models/Contact");
const User = require("../models/User");
const RentalOrder = require("../models/RentalOrder");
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
// ORGANIZATION ACCESS FILTER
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
// ACTIVITY HISTORY HELPER
// ========================================

const createActivity = (
  req,
  action,
  description,
  previousStatus = "",
  newStatus = "",
  date = new Date()
) => {
  return {
    action,
    description,
    performedBy: req.ownerId,
    performedByName: req.user.name,
    performedByRole: req.user.role,
    previousStatus,
    newStatus,
    date,
  };
};

// ========================================
// POPULATE QUOTATION USERS
// ========================================

const populateQuotationUsers = (query, req) => {
  return query
    .populate({
      path: "assignedTo",
      select: "name email role",
      match: {
        organizationId: req.organizationId,
      },
    })
    .populate({
      path: "activityHistory.performedBy",
      select: "name email role",
      match: {
        organizationId: req.organizationId,
      },
    });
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
      message: "A linked record already exists.",
    });
  }

  if (error.name === "VersionError") {
    return res.status(409).json({
      success: false,
      message: "Quotation has changed. Please refresh.",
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
  if (!quotation.validUntil) {
    return true;
  }

  const expiry = new Date(quotation.validUntil);

  if (Number.isNaN(expiry.getTime())) {
    return true;
  }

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
// VALIDATE PRODUCT ITEMS
// ========================================

const validateItems = require("../services/salesItems");

// ========================================
// VALIDATE GST
// ========================================

const validateGST = (gst) => {
  const value = Number(gst);

  if (
    gst === null ||
    gst === "" ||
    typeof gst === "boolean" ||
    ![0, 5, 12, 18, 28, 40].includes(value)
  ) {
    throw apiError(
      400,
      "Invalid GST percentage"
    );
  }

  return value;
};

// ========================================
// VALIDATE DATE
// ========================================

const validateDate = (
  value,
  label,
  required = false
) => {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    if (required) {
      throw apiError(
        400,
        `${label} is required`
      );
    }

    return null;
  }

  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    throw apiError(
      400,
      `Invalid ${label}`
    );
  }

  const date = new Date(
    `${value}T00:00:00.000Z`
  );

  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    throw apiError(
      400,
      `Invalid ${label}`
    );
  }

  return date;
};

// ========================================
// VALIDATE ASSIGNED USER
// ========================================

const validateAssignedUser = async (
  req,
  assignedTo
) => {
  if (!assignedTo) {
    return null;
  }

  if (!mongoose.isValidObjectId(assignedTo)) {
    throw apiError(
      400,
      "Invalid assigned user"
    );
  }

  if (
    !req.isAdmin &&
    String(assignedTo) !== String(req.ownerId)
  ) {
    throw apiError(
      403,
      "Employees can only assign quotations to themselves"
    );
  }

  const user = await User.findOne({
    _id: assignedTo,
    organizationId: req.organizationId,
    isActive: true,
    role: {
      $in: ["Admin", "Employee"],
    },
  }).select("_id");

  if (!user) {
    throw apiError(
      404,
      "Assigned user not found"
    );
  }

  return user._id;
};

// ========================================
// VALIDATE TEXT FIELDS
// ========================================

const validateText = (
  value,
  label,
  maxLength
) => {
  if (typeof value !== "string") {
    throw apiError(
      400,
      `Invalid ${label}`
    );
  }

  const text = value.trim();

  if (text.length > maxLength) {
    throw apiError(
      400,
      `${label} cannot exceed ${maxLength} characters`
    );
  }

  return text;
};

// ========================================
// ADDITIONAL QUOTATION FIELDS
// ========================================

function checkVersion(req,quote){
  const version=req.body?.expectedUpdatedAt;
  if(version!==undefined && version!==quote.updatedAt?.toISOString())
    throw apiError(409,"Quotation changed. Refresh before continuing.");
}

const getAdditionalFields = async (req) => {
  const fields = {};
  for (const field of ["rentalStart","rentalEnd"]) {
    if (req.body[field] !== undefined) fields[field]=validateDate(req.body[field],field,true);
  }
  if (req.body.freight !== undefined) fields.freight = require("../services/pricing").cents(req.body.freight)/100;
  if (req.body.freightMode !== undefined) fields.freightMode = req.body.freightMode;
  if (req.body.freightGST !== undefined) fields.freightGST = validateGST(req.body.freightGST);
  if (req.body.customFields !== undefined) {
    const input = req.body.customFields;
    if (!Array.isArray(input) || input.length > 30) throw apiError(400, "Maximum 30 custom fields");
    const labels = new Set();
    fields.customFields = input.map(field => {
      const label = typeof field?.label === "string" && field.label.trim();
      if (!label || label.length > 80 || labels.has(label.toLowerCase())) {
        throw apiError(400, "Provide a unique custom field name (up to 80 characters)");
      }
      labels.add(label.toLowerCase());
      const { kind, value = "", active = true } = field;
      const options = kind === "Drop-down" ? field.options : [];
      if (!["Text", "Number", "Date", "Drop-down"].includes(kind) ||
          typeof active !== "boolean" || typeof value !== "string" || value.length > 500 ||
          (kind === "Number" && value && !/^-?\d+(\.\d+)?$/.test(value)) ||
          (kind === "Date" && value && (!/^\d{4}-\d\d-\d\d$/.test(value) ||
            !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0,10) !== value)) ||
          (kind === "Drop-down" && (!Array.isArray(options) || !options.length || options.length > 30 ||
            options.some(o => typeof o !== "string" || !o.trim() || o.length > 80) ||
            new Set(options.map(o => o.trim().toLowerCase())).size !== options.length ||
            (value && !options.includes(value))))) {
        throw apiError(400, "Invalid custom field: " + label);
      }
      return { label, kind, value, active, options };
    });
  }

  const textFields = {
    city: 200,
    project: 200,
    entity: 200,
    billingAddress: 2000,
    shippingAddress: 2000,
    notes: 5000,
  };

  for (const [field, maxLength] of Object.entries(
    textFields
  )) {
    if (req.body[field] !== undefined) {
      fields[field] = validateText(
        req.body[field],
        field,
        maxLength
      );
    }
  }

  if (req.body.followUpDate !== undefined) {
    fields.followUpDate = validateDate(
      req.body.followUpDate,
      "Follow-up date"
    );
  }

  if (req.body.closingDate !== undefined) {
    fields.closingDate = validateDate(
      req.body.closingDate,
      "Closing date"
    );
  }

  if (req.body.assignedTo !== undefined) {
    fields.assignedTo =
      await validateAssignedUser(
        req,
        req.body.assignedTo
      );
  }

  return fields;
};

// ========================================
// QUOTATION ATTACHMENTS
// ========================================

require("./quotationAttachments")(router, {
  getAccessFilter, createActivity, apiError, handleError,
});

// ========================================
// GET ACTIVE CUSTOMERS
// ========================================

router.get("/customers", async (req, res) => {
  try {
    const customers = await Contact.find({
      ...getAccessFilter(req),
      type: "Customer",
      status: "Active",
    })
      .select(
        "_id name company companyId email phone city address designation"
      )
      .sort({ name: 1 });

    res.json({
      success: true,
      customers:(await require("../services/customerHistory").withCompanies(getAccessFilter(req),customers.map(c=>c.toObject()))).filter(c=>c.companyActive),
    });
  } catch (error) {
    handleError(res, error);
  }
});

// ========================================
// GET AVAILABLE ASSIGNEES
// ========================================

router.get("/assignees", async (req, res) => {
  try {
    const filter = {
      organizationId: req.organizationId,
      isActive: true,
      role: {
        $in: ["Admin", "Employee"],
      },
    };

    if (!req.isAdmin) {
      filter._id = req.ownerId;
    }

    const users = await User.find(filter)
      .select("_id name email role")
      .sort({ name: 1 });

    res.json({
      success: true,
      users,
    });
  } catch (error) {
    handleError(res, error);
  }
});

// ========================================
// GET ALL QUOTATIONS
// ========================================

router.get("/", async (req, res) => {
  try {
    const quotations = await Quotation.find(
      getAccessFilter(req)
    )
      .select("-activityHistory -attachments -revisions -quoteNotes")
      .populate({
        path: "assignedTo",
        select: "name email role",
        match: {
          organizationId: req.organizationId,
        },
      })
      .sort({ createdAt: -1 });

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

router.post("/:id/cancel", async (req,res) => {
  try {
    const reason = req.body?.reason;
    if (typeof reason !== "string" || !reason.trim() || reason.length > 1000) throw apiError(400,"Provide a cancellation reason (1–1000 characters)");
    const scope = {_id:req.params.id,...getAccessFilter(req), salesOrderId:null,rentalOrderId:null};
    const current = await Quotation.findOne(scope).select("status updatedAt");
    if (!current || ["Converted","Cancelled"].includes(current.status)) throw apiError(409,"Quotation unavailable for cancellation");
    checkVersion(req,current);
    const quotation = await populateQuotationUsers(Quotation.findOneAndUpdate({...scope,status:current.status,updatedAt:current.updatedAt},{
      $set:{status:"Cancelled",cancellationReason:reason.trim()},
      $push:{activityHistory:createActivity(req,"Cancelled",reason.trim(),current.status,"Cancelled")}
    },{returnDocument:"after",runValidators:true}),req);
    if (!quotation) throw apiError(409,"Quotation changed. Refresh first.");
    res.json({quotation});
  } catch(err) {handleError(res,err);}
});

require("./recordNotes")(router,{Model:Quotation,getAccessFilter,createActivity,apiError,handleError});

router.get("/:id", async (req, res) => {
  try {
    const quotation =
      await populateQuotationUsers(
        Quotation.findOne({
          _id: req.params.id,
          ...getAccessFilter(req),
        }),
        req
      );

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
// GET QUOTATION ACTIVITY HISTORY
// ========================================

router.get(
  "/:id/activity",
  async (req, res) => {
    try {
      const quotation =
        await Quotation.findOne({
          _id: req.params.id,
          ...getAccessFilter(req),
        })
          .select("activityHistory")
          // Read stored timestamps without applying schema defaults to legacy data.
          .lean()
          .populate({
            path: "activityHistory.performedBy",
            select: "name email role",
            match: {
              organizationId: req.organizationId,
            },
          });

      if (!quotation) {
        throw apiError(
          404,
          "Quotation not found"
        );
      }

      const activityHistory = [
        ...(quotation.activityHistory || []),
      ].sort(
        (a, b) =>
          new Date(b.date).getTime() -
          new Date(a.date).getTime()
      );

      res.json({
        success: true,
        activityHistory,
      });
    } catch (error) {
      handleError(res, error);
    }
  }
);

// ========================================
// CREATE QUOTATION
// ========================================

router.post("/", async (req, res) => {
  try {
    const {
      leadId,
      customerId,
      quotationType = "Sales",
      items,
      gst = 18,
      validUntil,
    } = req.body;

    if (!["Sales","Rental"].includes(quotationType)) {
      throw apiError(
        400,
        "Unknown quotation type"
      );
    }

    if (!leadId && !customerId) {
      throw apiError(
        400,
        "Please select a lead or customer"
      );
    }

    if (leadId && customerId) {
      throw apiError(
        400,
        "Select either a lead or customer, not both"
      );
    }

    const validatedItems =
      await validateItems(items, req);

    const validatedGST =
      validateGST(gst);

    const expiryDate = validateDate(
      validUntil,
      "Validity date",
      true
    );

    const additionalFields =
      await getAdditionalFields(req);

    let sourceData = {};
    let sourceLead;

    // ========================================
    // LEAD BASED QUOTATION
    // ========================================

    if (leadId) {
      if (!mongoose.isValidObjectId(leadId)) {
        throw apiError(
          400,
          "Invalid lead ID"
        );
      }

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

      sourceLead=lead;
      if(lead.leadType!==quotationType)throw apiError(400,"Choose the matching lead category");
      if(lead.status==="Won")throw apiError(409,"This lead is already won");
      if (lead.active===false || lead.status === "Lost") {
        throw apiError(
          400,
          "Cannot create quotation for an inactive or lost lead"
        );
      }

      const linked=lead.customerId?await require("../services/customerHistory").activeCustomer(getAccessFilter(req),String(lead.customerId)):
        lead.companyId && await require("../models/Company").findOne({...getAccessFilter(req),_id:lead.companyId,active:true});
      if(lead.companyId&&!linked)throw apiError(400,"Active company unavailable");
      sourceData = {
        leadId: lead._id,
        customerId: null,

        customer: lead.name,
        company: linked?.company || (lead.companyId && linked?.name) || lead.company || "",
        email: lead.email || "",
        phone: lead.phone || "",
        city: lead.city || lead.location || "",

        billingAddress: linked?.billingAddress || lead.address || "",
        shippingAddress: linked?.shippingAddress || lead.address || "",
      };
    }

    // ========================================
    // CUSTOMER BASED QUOTATION
    // ========================================

    if (customerId) {
      if (!mongoose.isValidObjectId(customerId)) {
        throw apiError(
          400,
          "Invalid customer ID"
        );
      }

      const customer=await require("../services/customerHistory").activeCustomer(getAccessFilter(req),customerId);

      sourceData = {
        leadId: null,
        customerId: customer._id,

        customer: customer.name,
        company: customer.company,
        email: customer.email,
        phone: customer.phone,
        city: customer.city,

        billingAddress: customer.billingAddress || "",
        shippingAddress: customer.shippingAddress || "",
      };
    }

    // ========================================
    // SAVE QUOTATION WITH ACTIVITY
    // ========================================

    for(const field of ["billingAddress","shippingAddress"]){
      if(!additionalFields[field] && sourceData[field])delete additionalFields[field];
    }
    const draft = {
      ...sourceData,
      ...additionalFields,

      quotationType,

      items: validatedItems,
      gst: validatedGST,

      validUntil: expiryDate,

      assignedTo:
        additionalFields.assignedTo !== undefined
          ? additionalFields.assignedTo
          : req.ownerId,

      status: "Draft",

      revisionNumber: 0,

      activityHistory: [
        createActivity(
          req,
          "Created",
          quotationType+" quotation created successfully.",
          "",
          "Draft"
        ),
      ],

      organizationId: req.organizationId,
      createdBy: sourceLead?.createdBy||req.ownerId,
    };
    // Serializing on the lead protects against two simultaneous saves from the editor.
    const quotation=sourceLead?await mongoose.connection.transaction(async session=>{
      const lead=await Lead.findOneAndUpdate({...getAccessFilter(req),_id:sourceLead._id,
        updatedAt:sourceLead.updatedAt,__v:sourceLead.__v,active:{$ne:false},status:{$nin:["Won","Lost"]}},
        {$inc:{__v:1},$push:{activityHistory:createActivity(req,"Quotation",quotationType+" quotation created.")}},
        {session,returnDocument:"after"});
      if(!lead||await Lead.linked(req.organizationId,sourceLead._id,session))
        throw apiError(409,"Lead changed or already has a quotation or order. Refresh and open the existing record.");
      const [created]=await Quotation.create([draft],{session});
      return created;
    }):await Quotation.create(draft);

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

// Explicit allowlist keeps attachment bytes and prior history out of snapshots.
function revisionSnapshot(quote) {
  const fields = [
    "customer", "company", "email", "phone", "city", "project", "entity",
    "billingAddress", "shippingAddress", "notes", "assignedTo", "quotationDate",
    "validUntil", "followUpDate", "closingDate", "subtotal", "gst", "gstAmount",
    "totalAmount","rentalStart","rentalEnd","freight","freightGST","freightMode",
  ];
  const snapshot = Object.fromEntries(fields.map(key => [key, quote[key]]));
  snapshot.customFields = quote.customFields.map(field => field.toObject());
  snapshot.items = quote.items.map(i => {
    const line = i.toObject();
    delete line._id;
    return line;
  });
  return snapshot;
}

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

    const previousStatus =
      quotation.status;

    const previousUpdatedAt =
      quotation.updatedAt;

    if (req.body.expectedUpdatedAt !== undefined &&
        previousUpdatedAt?.toISOString() !== req.body.expectedUpdatedAt) {
      throw apiError(409, "Quotation has changed. Please refresh.");
    }
    const revising = req.body.revisionReason !== undefined;
    if (revising) {
      if (
          typeof req.body.revisionReason !== "string" ||
          !req.body.revisionReason.trim() || req.body.revisionReason.length > 1000) {
        throw apiError(400, "Revisions require a reason of up to 1000 characters");
      }
      if (req.body.expectedRevision !== quotation.revisionNumber ||
          !previousUpdatedAt || req.body.expectedUpdatedAt !== previousUpdatedAt.toISOString()) {
        throw apiError(409, "Quotation has changed. Please refresh.");
      }
    }
    const previous = revising && revisionSnapshot(quotation);

    // Linked lead cannot be changed.

    if (
      req.body.leadId !== undefined &&
      String(req.body.leadId || "") !==
        String(quotation.leadId || "")
    ) {
      throw apiError(
        400,
        "Linked lead cannot be changed"
      );
    }

    if(req.body.quotationType!==undefined && req.body.quotationType!==quotation.quotationType)
      throw apiError(400,"Quotation type cannot be changed");

    // Linked customer cannot be changed.

    if (
      req.body.customerId !== undefined &&
      String(req.body.customerId || "") !==
        String(quotation.customerId || "")
    ) {
      throw apiError(
        400,
        "Linked customer cannot be changed"
      );
    }

    // Update product items.

    if (req.body.items !== undefined) {
      quotation.items = await validateItems(req.body.items, req);
    }

    // Update GST.

    if (req.body.gst !== undefined) {
      quotation.gst = validateGST(
        req.body.gst
      );
    }

    // Update validity date.

    if (req.body.validUntil !== undefined) {
      quotation.validUntil = validateDate(
        req.body.validUntil,
        "Validity date",
        true
      );
    }

    // Update additional fields.

    const additionalFields =
      await getAdditionalFields(req);

    for (const [field, value] of Object.entries(
      additionalFields
    )) {
      quotation[field] = value;
    }

    quotation.status = "Draft";

    // Validate and recalculate quotation.

    await quotation.validate();

    const updateData = {
      items: quotation.items,
      gst: quotation.gst,

      validUntil: quotation.validUntil,

      subtotal: quotation.subtotal,
      gstAmount: quotation.gstAmount,
      totalAmount: quotation.totalAmount,

      status: "Draft",
    };

    for (const field of Object.keys(
      additionalFields
    )) {
      updateData[field] = quotation[field];
    }

    // ========================================
    // CREATE UPDATE ACTIVITY
    // ========================================

    const activity = createActivity(
      req,
      "Updated",
      previousStatus === "Rejected"
        ? "Rejected quotation updated and returned to draft."
        : "Quotation details updated.",
      previousStatus,
      "Draft"
    );

    const additions = { activityHistory: activity };
    if (revising) {
      const current = revisionSnapshot(quotation);
      const comparable = snapshot => JSON.stringify(snapshot, (key,value) =>
        key === "lineSubtotal" ? undefined : value);
      if (comparable(previous) === comparable(current)) {
        throw apiError(400, "Change at least one quotation field before revising");
      }
      const number = quotation.revisionNumber + 1;
      updateData.revisionNumber = number;
      additions.revisions = {
        number, date: activity.date, revisedBy: req.ownerId,
        revisedByName: req.user.name, reason: req.body.revisionReason.trim(),
        previous, current,
      };
      activity.action = "Revised";
      activity.description = `Quotation revised to R${number} and saved as draft.`;
    }

    // Save quotation and activity together.

    const updatedQuotation =
      await Quotation.findOneAndUpdate(
        {
          _id: quotation._id,
          ...getAccessFilter(req),

          status: previousStatus,
          updatedAt: previousUpdatedAt,
          ...(revising && { revisionNumber: quotation.revisionNumber || { $in: [0, null] } }),
        },
        {
          $set: updateData,

          $push: additions,
        },
        {
          returnDocument: "after",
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

router.patch(
  "/:id/status",
  async (req, res) => {
    try {
      const { status } = req.body;

      // Only Admin can approve or reject.

      if (
        ["Approved", "Rejected"].includes(
          status
        ) &&
        !req.isAdmin
      ) {
        throw apiError(
          403,
          "Only Admin can approve or reject quotations"
        );
      }

      const quotation =
        await Quotation.findOne({
          _id: req.params.id,
          ...getAccessFilter(req),
        });

      if (!quotation) {
        throw apiError(
          404,
          "Quotation not found"
        );
      }

      checkVersion(req,quotation);
      // Allowed status transitions.

      const transitions = {
        Draft: ["Sent"],
        Sent: ["Approved", "Rejected"],
        Rejected: ["Draft"],
        Approved: [],
        Converted: [],
      };

      if (
        !transitions[
          quotation.status
        ]?.includes(status)
      ) {
        throw apiError(
          400,
          "Invalid quotation status transition"
        );
      }

      if (
        ["Sent", "Approved"].includes(status) &&
        isExpired(quotation)
      ) {
        throw apiError(
          400,
          "Quotation has expired"
        );
      }

      // ========================================
      // GENERATE STATUS ACTIVITY
      // ========================================

      const activityMap = {
        Sent: {
          action: "Sent",
          description:
            "Quotation status changed to Sent.",
        },

        Approved: {
          action: "Approved",
          description:
            "Quotation approved by Admin.",
        },

        Rejected: {
          action: "Rejected",
          description:
            "Quotation rejected by Admin.",
        },

        Draft: {
          action: "Updated",
          description:
            "Rejected quotation reopened as draft.",
        },
      };

      const activityDetails =
        activityMap[status];

      const activity = createActivity(
        req,
        activityDetails.action,
        activityDetails.description,
        quotation.status,
        status
      );

      // Update status and activity atomically.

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

            $push: {
              activityHistory: activity,
            },
          },
          {
            returnDocument: "after",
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
  }
);

// ========================================
// CONVERT QUOTATION TO SALES ORDER
// ========================================

router.post(
  "/:id/convert",
  async (req, res) => {
    let session;

    try {
      if (
        !SalesOrder.schema.path(
          "organizationId"
        )
      ) {
        throw apiError(
          503,
          "Sales order organization integration is pending"
        );
      }

      await SalesOrder.init();
      await Quotation.init();

      session = await mongoose.startSession();

      let result;

      await session.withTransaction(
        async () => {
          const quotation =
            await Quotation.findOne({
              _id: req.params.id,
              ...getAccessFilter(req),
            }).session(session);

          if (!quotation) {
            throw apiError(
              404,
              "Quotation not found"
            );
          }

          checkVersion(req,quotation);
          // Prevent duplicate conversion.

          if (
            quotation.status === "Converted" ||
            quotation.salesOrderId || quotation.rentalOrderId
          ) {
            throw apiError(
              409,
              "Quotation is already converted"
            );
          }

          if (quotation.status !== "Approved") {
            throw apiError(
              400,
              "Only approved quotations can be converted"
            );
          }

          if (isExpired(quotation)) {
            throw apiError(
              400,
              "Quotation has expired"
            );
          }



          let lead = null;

          // ========================================
          // VERIFY LINKED LEAD
          // ========================================

          if (quotation.leadId) {
            lead = await Lead.findOne({
              _id: quotation.leadId,
              ...getAccessFilter(req),
            }).session(session);

            if (!lead) {
              throw apiError(
                404,
                "Linked lead not found"
              );
            }

            const linkedOrders={organizationId:req.organizationId,leadId:lead._id};
            if(await SalesOrder.exists(linkedOrders).session(session)||await RentalOrder.exists(linkedOrders).session(session))
              throw apiError(409,"This lead already has an order");
            if (lead.active===false || lead.status === "Lost") {
              throw apiError(
                400,
                "Cannot convert quotation for an inactive or lost lead"
              );
            }
          }

          // ========================================
          // VERIFY LINKED CUSTOMER
          // ========================================

          const linkedId=quotation.customerId||lead?.customerId;
          if(linkedId)await require("../services/customerHistory").activeCustomer(getAccessFilter(req),String(linkedId),session);

          if (
            !quotation.leadId &&
            !quotation.customerId
          ) {
            throw apiError(
              400,
              "Quotation has no valid linked source"
            );
          }

          // ========================================
          // PREVENT DUPLICATE SALES ORDER
          // ========================================

          if (quotation.quotationType === "Rental") {
            const {price,rentalDays}=require("../services/pricing");
            const days=rentalDays(quotation.rentalStart,quotation.rentalEnd);
            const {lines,totalAmount,subtotal,gstAmount}=price(quotation.items,quotation.gst,quotation.freight,quotation.freightGST,days);
            if (totalAmount!==quotation.totalAmount || subtotal!==quotation.subtotal || gstAmount!==quotation.gstAmount ||
                quotation.items.some((item,i)=>item.lineSubtotal!=null && item.lineSubtotal!==lines[i].base/100))
              throw apiError(409,"Approved rental pricing differs");
            const items=quotation.items.map((line,i)=>({...line.toObject(),...lines[i]}));
            const [rentalOrder]=await RentalOrder.create([{
              approvalStatus:"Pending Approval",
              items,totalAmount,subtotal,freight:quotation.freight,gstAmount,
              freightGST:quotation.freightGST??quotation.gst,freightMode:quotation.freightMode,gst:quotation.gst,
              startDate:quotation.rentalStart,endDate:quotation.rentalEnd,rate:items[0].price,
              product:items.map(i=>i.product).join(", "),quantity:items.reduce((n,i)=>n+i.quantity,0),
              quotationId:quotation._id,customerId:linkedId,leadId:quotation.leadId,
              customer:quotation.customer,company:quotation.company || "Individual",
              createdBy:quotation.createdBy,organizationId:req.organizationId,
              activityHistory:[createActivity(req,"Created","Created from approved rental quotation.")]
            }],{session});
            quotation.rentalOrderId=rentalOrder._id;
            quotation.convertedAt=new Date();
            quotation.status="Converted";
            quotation.activityHistory.push(createActivity(req,"Converted","Converted to rental order.","Approved","Converted"));
            await quotation.save({session});
            if (lead) {
              lead.activityHistory.push(createActivity(req,"Status","Rental order converted. Lead won.",lead.status,"Won"));
              lead.status="Won";
              await lead.save({session});
            }
            result={quotation,rentalOrder};
            return;
          }
          const duplicateConditions = [
            {
              quotationId: quotation._id,
            },
          ];

          if (quotation.leadId) {
            duplicateConditions.push({
              leadId: quotation.leadId,
            });
          }

          const existingOrder =
            await SalesOrder.findOne({
              organizationId:
                req.organizationId,

              $or: duplicateConditions,
            }).session(session);

          if (existingOrder) {
            throw apiError(
              409,
              "A sales order already exists for this lead or quotation"
            );
          }

          // ========================================
          // CREATE SALES ORDER
          // ========================================

          const item = quotation.items[0];
          const {lines, totalAmount} = require("../services/pricing").price(
            quotation.items, quotation.gst, quotation.freight, quotation.freightGST);
          if (totalAmount !== quotation.totalAmount) throw apiError(409,"Approved pricing differs. Review quotation first.");
          const orderItems = quotation.items.map((line,i) => ({...line.toObject(), ...lines[i]}));

          const conversionDate = new Date();

          const quotationNumber =
            `QT-${String(quotation._id)
              .slice(-6)
              .toUpperCase()}`;

          const [salesOrder] =
            await SalesOrder.create(
              [
                {
                  leadId:
                    quotation.leadId || null,

                  quotationId:
                    quotation._id,
                  customerId:linkedId,

                  customer:
                    quotation.customer,

                  company:
                    quotation.company ||
                    "Individual",

                  items: orderItems,
                  totalAmount,
                  subtotal: quotation.subtotal,
                  gstAmount: quotation.gstAmount,
                  freight: quotation.freight,
                  product: orderItems.map(i => i.product).join(", "),
                  quantity: orderItems.reduce((n,i) => n + i.quantity,0),
                  price: item.price,

                  gst: quotation.gst,

                  date: conversionDate
                    .toISOString()
                    .slice(0, 10),

                  status: "Pending",
                  payment: "Unpaid",

                  approvalStatus:
                    "Pending Approval",

                  approvedBy: null,
                  approvedAt: null,

                  rejectedBy: null,
                  rejectedAt: null,

                  rejectionReason: "",

                  approvalHistory: [
                    {
                      action:
                        "Pending Approval",

                      performedBy:
                        req.ownerId,

                      reason:
                        `Sales order created from approved quotation ${quotationNumber}. Submitted for sales order approval.`,

                      date: conversionDate,
                    },
                  ],

                  organizationId:
                    req.organizationId,

                  createdBy:
                    quotation.createdBy,
                },
              ],
              { session }
            );

          // ========================================
          // UPDATE QUOTATION
          // ========================================

          const previousStatus =
            quotation.status;

          quotation.status = "Converted";

          quotation.salesOrderId =
            salesOrder._id;

          quotation.convertedAt =
            conversionDate;

          // ========================================
          // RECORD CONVERSION ACTIVITY
          // ========================================

          const salesOrderNumber =
            `SO-${String(salesOrder._id)
              .slice(-6)
              .toUpperCase()}`;

          quotation.activityHistory.push(
            createActivity(
              req,
              "Converted",
              `Quotation converted to Sales Order ${salesOrderNumber}.`,
              previousStatus,
              "Converted",
              conversionDate
            )
          );

          // Save quotation and activity
          // inside the same transaction.

          await quotation.save({
            session,
          });

          // Update linked lead.

          if (lead) {
            lead.activityHistory.push(createActivity(req,"Status","Sales order converted. Lead won.",lead.status,"Won"));
            lead.status = "Won";

            await lead.save({
              session,
            });
          }

          result = {
            quotation,
            salesOrder,
          };
        }
      );

      res.status(201).json({
        success: true,

        message:
          "Quotation converted to "+result.quotation.quotationType+" order successfully",

        rentalOrder: result.rentalOrder,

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
  }
);

// ========================================
// DELETE QUOTATION
// ========================================

router.delete("/:id", async (req, res) => {
  try {
    const quotation =
      await Quotation.findOne({
        _id: req.params.id,
        ...getAccessFilter(req),
      });

    if (!quotation) {
      throw apiError(
        404,
        "Quotation not found"
      );
    }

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

// ========================================
// EXPORT ROUTER
// ========================================

module.exports = router;
