const express = require("express");
const mongoose = require("mongoose");

const Lead = require("../models/Lead");
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

router.use(authMiddleware);

// Identify authenticated user and organization

router.use((req, res, next) => {
  const userId = req.user.id;
  const organizationId = req.user.organizationId;

  if (!mongoose.isValidObjectId(userId)) {
    return res.status(401).json({
      success: false,
      message: "Invalid user session",
    });
  }

  if (!mongoose.isValidObjectId(organizationId)) {
    return res.status(403).json({
      success: false,
      message: "No valid organization assigned to this account",
    });
  }

  if (!["Admin", "Employee"].includes(req.user.role)) {
    return res.status(403).json({
      success: false,
      message: "Invalid user role",
    });
  }

  req.ownerId = userId;
  req.organizationId = organizationId;

  next();
});

// Organization-based access filter

function getAccessFilter(req) {
  const filter = {
    organizationId: req.organizationId,
  };

  // Employees can access only their own leads

  if (req.user.role === "Employee") {
    filter.createdBy = req.ownerId;
  }

  // Admin can access all leads within the organization

  return filter;
}

// Allowed lead fields

function getLeadData(body) {
  const fields = [
    "name",
    "company",
    "email",
    "phone",
    "location",
    "value",
    "status",
  ];

  const data = {};

  fields.forEach((field) => {
    if (body[field] !== undefined) {
      data[field] = body[field];
    }
  });

  return data;
}

// Error handling

function handleError(res, error) {
  if (
    error.name === "ValidationError" ||
    error.name === "CastError"
  ) {
    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }

  console.error("Lead route error:", error.message);

  return res.status(500).json({
    success: false,
    message: "Something went wrong",
  });
}

// GET ALL LEADS

router.get("/", async (req, res) => {
  try {
    const leads = await Lead.find(
      getAccessFilter(req)
    ).sort({ createdAt: -1 });

    res.json({
      success: true,
      leads,
    });
  } catch (error) {
    handleError(res, error);
  }
});

// GET SINGLE LEAD

router.get("/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid lead ID",
      });
    }

    const lead = await Lead.findOne({
      ...getAccessFilter(req),
      _id: req.params.id,
    });

    if (!lead) {
      return res.status(404).json({
        success: false,
        message: "Lead not found",
      });
    }

    res.json({
      success: true,
      lead,
    });
  } catch (error) {
    handleError(res, error);
  }
});

// CREATE LEAD

router.post("/", async (req, res) => {
  try {
    const lead = await Lead.create({
      ...getLeadData(req.body),

      organizationId: req.organizationId,

      createdBy: req.ownerId,
    });

    res.status(201).json({
      success: true,
      message: "Lead created successfully",
      lead,
    });
  } catch (error) {
    handleError(res, error);
  }
});

// UPDATE LEAD

router.put("/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid lead ID",
      });
    }

    const leadData = getLeadData(req.body);

    if (!Object.keys(leadData).length) {
      return res.status(400).json({
        success: false,
        message: "No valid fields provided for update",
      });
    }

    const lead = await Lead.findOneAndUpdate(
      {
        ...getAccessFilter(req),
        _id: req.params.id,
      },
      {
        $set: leadData,
      },
      {
        returnDocument: "after",
        runValidators: true,
      }
    );

    if (!lead) {
      return res.status(404).json({
        success: false,
        message: "Lead not found",
      });
    }

    res.json({
      success: true,
      message: "Lead updated successfully",
      lead,
    });
  } catch (error) {
    handleError(res, error);
  }
});

// DELETE LEAD

router.delete("/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid lead ID",
      });
    }

    const lead = await Lead.findOneAndDelete({
      ...getAccessFilter(req),
      _id: req.params.id,
    });

    if (!lead) {
      return res.status(404).json({
        success: false,
        message: "Lead not found",
      });
    }

    res.json({
      success: true,
      message: "Lead deleted successfully",
    });
  } catch (error) {
    handleError(res, error);
  }
});

module.exports = router;