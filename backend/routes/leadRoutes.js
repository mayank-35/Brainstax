
const express = require("express");
const mongoose = require("mongoose");
const Lead = require("../models/Lead");
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

router.use(authMiddleware);

router.use((req, res, next) => {
  const userId = req.user.id || req.user.userId || req.user._id;

  if (!mongoose.isValidObjectId(userId)) {
    return res.status(401).json({
      success: false,
      message: "Invalid user session",
    });
  }

  req.ownerId = userId;
  next();
});

function getLeadData(body) {
  return {
    name: body.name,
    company: body.company,
    email: body.email,
    phone: body.phone,
    location: body.location,
    value: body.value,
    status: body.status,
  };
}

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

  console.error(error);

  return res.status(500).json({
    success: false,
    message: "Something went wrong",
  });
}

// GET ALL LEADS
router.get("/", async (req, res) => {
  try {
    const leads = await Lead.find({
      createdBy: req.ownerId,
    }).sort({ createdAt: -1 });

    res.json({
      success: true,
      leads,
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
    const lead = await Lead.findOneAndUpdate(
      {
        _id: req.params.id,
        createdBy: req.ownerId,
      },
      {
        $set: getLeadData(req.body),
      },
      {
        new: true,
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
    const lead = await Lead.findOneAndDelete({
      _id: req.params.id,
      createdBy: req.ownerId,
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
