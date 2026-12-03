
const express = require("express");
const mongoose = require("mongoose");
const RentalOrder = require("../models/RentalOrder");
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

router.use(authMiddleware);

router.use((req, res, next) => {
  const userId = req.user.id || req.user.userId || req.user._id;

  if (!mongoose.isValidObjectId(userId)) {
    return res.status(401).json({
      success: false,
      message: "Invalid user session. Please login again.",
    });
  }

  req.ownerId = userId;
  next();
});

const allowedFields = [
  "customer",
  "company",
  "product",
  "startDate",
  "endDate",
  "rate",
  "quantity",
  "status",
  "payment",
];

function getOrderData(body) {
  const data = {};

  allowedFields.forEach((field) => {
    if (body[field] !== undefined) {
      data[field] = body[field];
    }
  });

  return data;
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
    message: "Something went wrong.",
  });
}

// GET ALL RENTAL ORDERS

router.get("/", async (req, res) => {
  try {
    const orders = await RentalOrder.find({
      createdBy: req.ownerId,
    }).sort({ createdAt: -1 });

    res.json({
      success: true,
      orders,
    });
  } catch (error) {
    handleError(res, error);
  }
});

// CREATE RENTAL ORDER

router.post("/", async (req, res) => {
  try {
    const order = await RentalOrder.create({
      ...getOrderData(req.body),
      createdBy: req.ownerId,
    });

    res.status(201).json({
      success: true,
      message: "Rental order created successfully.",
      order,
    });
  } catch (error) {
    handleError(res, error);
  }
});

// UPDATE RENTAL ORDER

router.put("/:id", async (req, res) => {
  try {
    const order = await RentalOrder.findOne({
      _id: req.params.id,
      createdBy: req.ownerId,
    });

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Rental order not found.",
      });
    }

    Object.assign(order, getOrderData(req.body));

    await order.save();

    res.json({
      success: true,
      message: "Rental order updated successfully.",
      order,
    });
  } catch (error) {
    handleError(res, error);
  }
});

// DELETE RENTAL ORDER

router.delete("/:id", async (req, res) => {
  try {
    const order = await RentalOrder.findOneAndDelete({
      _id: req.params.id,
      createdBy: req.ownerId,
    });

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Rental order not found.",
      });
    }

    res.json({
      success: true,
      message: "Rental order deleted successfully.",
    });
  } catch (error) {
    handleError(res, error);
  }
});

module.exports = router;
