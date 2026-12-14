const express = require("express");
const mongoose = require("mongoose");

const Contact = require("../models/Contact");

const authMiddleware = require("../middleware/authMiddleware");
const requireRole = require("../middleware/roleMiddleware");

const router = express.Router();

router.use(authMiddleware);
router.use(requireRole("Admin", "Employee"));

// ========================================
// USER AND ORGANIZATION IDENTIFICATION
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
      message: "Organization access is required.",
    });
  }

  req.ownerId = userId;
  req.organizationId = organizationId;

  req.accessScope = {
    organizationId,

    ...(req.user.role === "Admin"
      ? {}
      : { createdBy: userId }),
  };

  next();
});

// ========================================
// ALLOWED CONTACT FIELDS
// ========================================

function getContactData(body) {
  const data = {};

  const allowedFields = [
    "name",
    "company",
    "email",
    "phone",
    "designation",
    "city",
    "address",
    "type",
    "status",
  ];

  allowedFields.forEach((field) => {
    if (body[field] !== undefined) {
      data[field] = body[field];
    }
  });

  return data;
}

// ========================================
// ERROR HANDLING
// ========================================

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

  console.error("Contact Error:", error);

  return res.status(500).json({
    success: false,
    message: "Internal server error.",
  });
}

// ========================================
// VALIDATE CONTACT ID
// ========================================

router.param("id", (req, res, next, id) => {
  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid contact ID.",
    });
  }

  next();
});

// ========================================
// GET ALL CONTACTS
// ========================================

router.get("/", async (req, res) => {
  try {
    const contacts = await Contact.find(
      req.accessScope
    ).sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      contacts,
    });

  } catch (error) {
    handleError(res, error);
  }
});

// ========================================
// GET SINGLE CONTACT
// ========================================

router.get("/:id", async (req, res) => {
  try {
    const contact = await Contact.findOne({
      _id: req.params.id,

      ...req.accessScope,
    });

    if (!contact) {
      return res.status(404).json({
        success: false,
        message: "Contact not found.",
      });
    }

    res.status(200).json({
      success: true,
      contact,
    });

  } catch (error) {
    handleError(res, error);
  }
});

// ========================================
// CREATE CONTACT
// ========================================

router.post("/", async (req, res) => {
  try {
    const contact = await Contact.create({
      ...getContactData(req.body),

      organizationId: req.organizationId,

      createdBy: req.ownerId,
    });

    res.status(201).json({
      success: true,

      message: "Contact created successfully.",

      contact,
    });

  } catch (error) {
    handleError(res, error);
  }
});

// ========================================
// UPDATE CONTACT
// ========================================

router.put("/:id", async (req, res) => {
  try {
    const contact = await Contact.findOne({
      _id: req.params.id,

      ...req.accessScope,
    });

    if (!contact) {
      return res.status(404).json({
        success: false,
        message: "Contact not found.",
      });
    }

    contact.set(
      getContactData(req.body)
    );

    await contact.save();

    res.status(200).json({
      success: true,

      message: "Contact updated successfully.",

      contact,
    });

  } catch (error) {
    handleError(res, error);
  }
});

// ========================================
// DELETE CONTACT
// ========================================

router.delete("/:id", async (req, res) => {
  try {
    const contact = await Contact.findOneAndDelete({
      _id: req.params.id,

      ...req.accessScope,
    });

    if (!contact) {
      return res.status(404).json({
        success: false,
        message: "Contact not found.",
      });
    }

    res.status(200).json({
      success: true,

      message: "Contact deleted successfully.",
    });

  } catch (error) {
    handleError(res, error);
  }
});

module.exports = router;