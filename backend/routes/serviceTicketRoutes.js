
const express = require("express");
const mongoose = require("mongoose");
const ServiceTicket = require("../models/ServiceTicket");
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

router.use(authMiddleware);

// Allowed Ticket Fields
function getTicketData(body) {
  return {
    customer: body.customer,
    company: body.company,
    subject: body.subject,
    description: body.description,
    assignedTo: body.assignedTo,
    priority: body.priority,
    status: body.status,
    date: body.date,
  };
}

// Error Handling
function handleError(res, error) {
  const status =
    error.name === "ValidationError" ||
    error.name === "CastError"
      ? 400
      : 500;

  return res.status(status).json({
    success: false,
    message:
      status === 400
        ? error.message
        : "Internal server error",
  });
}

// GET - All Service Tickets
router.get("/", async (req, res) => {
  try {
    const tickets = await ServiceTicket.find({
      createdBy: req.user.id,
    }).sort({ createdAt: -1 });

    res.json({
      success: true,
      tickets,
    });
  } catch (error) {
    handleError(res, error);
  }
});

// POST - Create Service Ticket
router.post("/", async (req, res) => {
  try {
    const ticket = await ServiceTicket.create({
      ...getTicketData(req.body),
      createdBy: req.user.id,
    });

    res.status(201).json({
      success: true,
      message: "Service ticket created successfully",
      ticket,
    });
  } catch (error) {
    handleError(res, error);
  }
});

// PUT - Update Service Ticket
router.put("/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid ticket ID",
      });
    }

    const ticket = await ServiceTicket.findOne({
      _id: req.params.id,
      createdBy: req.user.id,
    });

    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: "Service ticket not found",
      });
    }

    ticket.set(getTicketData(req.body));

    await ticket.save();

    res.json({
      success: true,
      message: "Service ticket updated successfully",
      ticket,
    });
  } catch (error) {
    handleError(res, error);
  }
});

// DELETE - Delete Service Ticket
router.delete("/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid ticket ID",
      });
    }

    const ticket = await ServiceTicket.findOneAndDelete({
      _id: req.params.id,
      createdBy: req.user.id,
    });

    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: "Service ticket not found",
      });
    }

    res.json({
      success: true,
      message: "Service ticket deleted successfully",
    });
  } catch (error) {
    handleError(res, error);
  }
});

module.exports = router;
