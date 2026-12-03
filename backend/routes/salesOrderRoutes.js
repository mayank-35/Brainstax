
const express = require("express");
const mongoose = require("mongoose");
const SalesOrder = require("../models/SalesOrder");
const Lead = require("../models/Lead");
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

router.use(authMiddleware);

// Identify logged-in user
router.use((req, res, next) => {
  const userId =
    req.user?.id ||
    req.user?.userId ||
    req.user?._id;

  if (!mongoose.isValidObjectId(userId)) {
    return res.status(401).json({
      success: false,
      message: "Invalid user. Please login again.",
    });
  }

  req.ownerId = userId;
  next();
});

// Allowed order fields
function getOrderData(body) {
  return {
    customer: body.customer,
    company: body.company,
    product: body.product,
    quantity: body.quantity,
    price: body.price,
    date: body.date,
    status: body.status,
    payment: body.payment,
  };
}

// Error handling
function handleError(res, error) {
  if (error.code === 11000) {
    return res.status(409).json({
      success: false,
      message: "This lead has already been converted into a sales order.",
    });
  }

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
    message: "Internal server error",
  });
}

// GET ALL SALES ORDERS
router.get("/", async (req, res) => {
  try {
    const orders = await SalesOrder.find({
      createdBy: req.ownerId,
    }).sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      orders,
    });
  } catch (error) {
    handleError(res, error);
  }
});

// GET CONVERTED LEADS
router.get("/converted-leads", async (req, res) => {
  try {
    const orders = await SalesOrder.find({
      createdBy: req.ownerId,
      leadId: { $type: "objectId" },
    }).select("leadId");

    const convertedLeadIds = orders.map(
      (order) => order.leadId.toString()
    );

    res.status(200).json({
      success: true,
      convertedLeadIds,
    });
  } catch (error) {
    handleError(res, error);
  }
});

// CREATE SALES ORDER
router.post("/", async (req, res) => {
  try {
    const orderData = getOrderData(req.body);

    let leadId = null;

    // Check whether order is created from a lead
    if (req.body.leadId) {
      if (!mongoose.isValidObjectId(req.body.leadId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid lead ID",
        });
      }

      // Find lead belonging to logged-in user
      const lead = await Lead.findOne({
        _id: req.body.leadId,
        createdBy: req.ownerId,
      });

      if (!lead) {
        return res.status(404).json({
          success: false,
          message: "Lead not found",
        });
      }

      // Only Won leads can be converted
      if (lead.status !== "Won") {
        return res.status(400).json({
          success: false,
          message: "Only Won leads can be converted into sales orders.",
        });
      }

      // Prevent duplicate conversion
      const existingOrder = await SalesOrder.findOne({
        leadId: lead._id,
        createdBy: req.ownerId,
      });

      if (existingOrder) {
        return res.status(409).json({
          success: false,
          message: "This lead has already been converted into a sales order.",
        });
      }

      leadId = lead._id;

      // Automatically use original lead details
      orderData.customer = lead.name;
      orderData.company = lead.company;
    }

    const order = await SalesOrder.create({
      ...orderData,
      leadId,
      createdBy: req.ownerId,
    });

    res.status(201).json({
      success: true,
      message: leadId
        ? "Lead converted into sales order successfully"
        : "Sales order created successfully",
      order,
    });
  } catch (error) {
    handleError(res, error);
  }
});

// UPDATE SALES ORDER
router.put("/:id", async (req, res) => {
  try {
    const order = await SalesOrder.findOneAndUpdate(
      {
        _id: req.params.id,
        createdBy: req.ownerId,
      },
      {
        $set: getOrderData(req.body),
      },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Sales order not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Sales order updated successfully",
      order,
    });
  } catch (error) {
    handleError(res, error);
  }
});

// DELETE SALES ORDER
router.delete("/:id", async (req, res) => {
  try {
    const order = await SalesOrder.findOneAndDelete({
      _id: req.params.id,
      createdBy: req.ownerId,
    });

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Sales order not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Sales order deleted successfully",
    });
  } catch (error) {
    handleError(res, error);
  }
});

module.exports = router;
