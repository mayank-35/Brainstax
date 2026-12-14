const express = require("express");
const mongoose = require("mongoose");

const ServiceTicket = require("../models/ServiceTicket");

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
// ALLOWED TICKET FIELDS
// ========================================

function getTicketData(body) {
  const data = {};

  const allowedFields = [
    "customer",
    "company",
    "subject",
    "description",
    "assignedTo",
    "priority",
    "status",
    "date",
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

  console.error("Service Ticket Error:", error);

  return res.status(500).json({
    success: false,
    message: "Internal server error.",
  });
}

// ========================================
// VALIDATE TICKET ID
// ========================================

router.param("id", (req, res, next, id) => {
  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid ticket ID.",
    });
  }

  next();
});

// ========================================
// GET ALL SERVICE TICKETS
// ========================================

router.get("/", async (req, res) => {
  try {
    const tickets = await ServiceTicket.find(
      req.accessScope
    ).sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      tickets,
    });

  } catch (error) {
    handleError(res, error);
  }
});

// ========================================
// GET SINGLE SERVICE TICKET
// ========================================

router.get("/:id", async (req, res) => {
  try {
    const ticket = await ServiceTicket.findOne({
      _id: req.params.id,

      ...req.accessScope,
    });

    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: "Service ticket not found.",
      });
    }

    res.status(200).json({
      success: true,
      ticket,
    });

  } catch (error) {
    handleError(res, error);
  }
});

// ========================================
// CREATE SERVICE TICKET
// ========================================

router.post("/", async (req, res) => {
  try {
    const ticket = await ServiceTicket.create({
      ...getTicketData(req.body),

      organizationId: req.organizationId,

      createdBy: req.ownerId,
    });

    res.status(201).json({
      success: true,

      message: "Service ticket created successfully.",

      ticket,
    });

  } catch (error) {
    handleError(res, error);
  }
});

// ========================================
// UPDATE SERVICE TICKET
// ========================================

router.put("/:id", async (req, res) => {
  try {
    const ticket = await ServiceTicket.findOne({
      _id: req.params.id,

      ...req.accessScope,
    });

    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: "Service ticket not found.",
      });
    }

    ticket.set(
      getTicketData(req.body)
    );

    await ticket.save();

    res.status(200).json({
      success: true,

      message: "Service ticket updated successfully.",

      ticket,
    });

  } catch (error) {
    handleError(res, error);
  }
});

// ========================================
// DELETE SERVICE TICKET
// ========================================

router.delete("/:id", async (req, res) => {
  try {
    const ticket = await ServiceTicket.findOneAndDelete({
      _id: req.params.id,

      ...req.accessScope,
    });

    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: "Service ticket not found.",
      });
    }

    res.status(200).json({
      success: true,

      message: "Service ticket deleted successfully.",
    });

  } catch (error) {
    handleError(res, error);
  }
});

module.exports = router;