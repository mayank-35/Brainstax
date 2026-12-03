
const express = require("express");
const mongoose = require("mongoose");
const Contact = require("../models/Contact");
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

router.use(authMiddleware);

// Allowed Contact Fields
function getContactData(body) {
  return {
    name: body.name,
    company: body.company,
    email: body.email,
    phone: body.phone,
    designation: body.designation,
    city: body.city,
    address: body.address || "",
    type: body.type,
    status: body.status,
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

// GET - All Contacts
router.get("/", async (req, res) => {
  try {
    const contacts = await Contact.find({
      createdBy: req.user.id,
    }).sort({ createdAt: -1 });

    res.json({
      success: true,
      contacts,
    });
  } catch (error) {
    handleError(res, error);
  }
});

// POST - Create Contact
router.post("/", async (req, res) => {
  try {
    const contact = await Contact.create({
      ...getContactData(req.body),
      createdBy: req.user.id,
    });

    res.status(201).json({
      success: true,
      message: "Contact created successfully",
      contact,
    });
  } catch (error) {
    handleError(res, error);
  }
});

// PUT - Update Contact
router.put("/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid contact ID",
      });
    }

    const contact = await Contact.findOne({
      _id: req.params.id,
      createdBy: req.user.id,
    });

    if (!contact) {
      return res.status(404).json({
        success: false,
        message: "Contact not found",
      });
    }

    contact.set(getContactData(req.body));

    await contact.save();

    res.json({
      success: true,
      message: "Contact updated successfully",
      contact,
    });
  } catch (error) {
    handleError(res, error);
  }
});

// DELETE - Delete Contact
router.delete("/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid contact ID",
      });
    }

    const contact = await Contact.findOneAndDelete({
      _id: req.params.id,
      createdBy: req.user.id,
    });

    if (!contact) {
      return res.status(404).json({
        success: false,
        message: "Contact not found",
      });
    }

    res.json({
      success: true,
      message: "Contact deleted successfully",
    });
  } catch (error) {
    handleError(res, error);
  }
});

module.exports = router;
