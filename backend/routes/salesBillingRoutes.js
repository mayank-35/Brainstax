const express = require("express");
const mongoose = require("mongoose");

const SalesBilling = require("../models/SalesBilling");
const SalesOrder = require("../models/SalesOrder");
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

router.use(authMiddleware);

// Identify logged-in user
router.use((req, res, next) => {
  const userId =
    req.user.id ||
    req.user.userId ||
    req.user._id;

  if (!mongoose.isValidObjectId(userId)) {
    return res.status(401).json({
      success: false,
      message: "Invalid user. Please login again.",
    });
  }

  req.ownerId = userId;
  next();
});

// Validate calendar date
function isValidDate(value) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    return false;
  }

  const date = new Date(value);

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

// Error handling
function handleError(res, error) {
  if (error.code === 11000) {
    return res.status(409).json({
      success: false,
      message: "Invoice already exists for this sales order.",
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

// Synchronize Sales Order Payment
async function syncOrderPayment(invoice, ownerId, session) {
  if (
    invoice.status !== "Paid" &&
    invoice.status !== "Unpaid"
  ) {
    return;
  }

  const order = await SalesOrder.findOneAndUpdate(
    {
      _id: invoice.orderId,
      createdBy: ownerId,
    },
    {
      $set: {
        payment: invoice.status,
      },
    },
    {
      new: true,
      runValidators: true,
      session,
    }
  );

  if (!order) {
    throw new Error("Linked sales order not found.");
  }
}

// GET ALL INVOICES
router.get("/", async (req, res) => {
  try {
    const invoices = await SalesBilling.find({
      createdBy: req.ownerId,
    }).sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      invoices,
    });
  } catch (error) {
    handleError(res, error);
  }
});

// CREATE INVOICE
router.post("/", async (req, res) => {
  let session;

  try {
    const {
      orderId,
      gst,
      date,
      dueDate,
      status,
    } = req.body;

    if (!mongoose.isValidObjectId(orderId)) {
      return res.status(400).json({
        success: false,
        message: "Please select a valid sales order.",
      });
    }

    if (
      !isValidDate(date) ||
      !isValidDate(dueDate) ||
      dueDate < date
    ) {
      return res.status(400).json({
        success: false,
        message: "Please enter valid invoice and due dates.",
      });
    }

    session = await mongoose.startSession();

    let invoice;

    await session.withTransaction(async () => {
      const order = await SalesOrder.findOne({
        _id: orderId,
        createdBy: req.ownerId,
      }).session(session);

      if (!order) {
        const error = new Error("Sales order not found.");
        error.statusCode = 404;
        throw error;
      }

      if (order.status === "Cancelled") {
        const error = new Error(
          "Cannot generate invoice for a cancelled order."
        );
        error.statusCode = 400;
        throw error;
      }

      const existingInvoice = await SalesBilling.findOne({
        orderId,
        createdBy: req.ownerId,
      }).session(session);

      if (existingInvoice) {
        const error = new Error(
          "Invoice already exists for this sales order."
        );
        error.statusCode = 409;
        throw error;
      }

      const invoices = await SalesBilling.create(
        [
          {
            orderId: order._id,
            customer: order.customer,
            company: order.company,
            product: order.product,
            quantity: order.quantity,
            price: order.price,
            gst,
            date,
            dueDate,
            status,
            createdBy: req.ownerId,
          },
        ],
        { session }
      );

      invoice = invoices[0];

      // Automatically update Sales Order payment
      await syncOrderPayment(
        invoice,
        req.ownerId,
        session
      );
    });

    res.status(201).json({
      success: true,
      message: "Invoice created successfully",
      invoice,
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
    }

    handleError(res, error);
  } finally {
    if (session) {
      await session.endSession();
    }
  }
});

// UPDATE INVOICE
router.put("/:id", async (req, res) => {
  let session;

  try {
    const {
      gst,
      date,
      dueDate,
      status,
    } = req.body;

    if (
      !isValidDate(date) ||
      !isValidDate(dueDate) ||
      dueDate < date
    ) {
      return res.status(400).json({
        success: false,
        message: "Please enter valid invoice and due dates.",
      });
    }

    session = await mongoose.startSession();

    let invoice;

    await session.withTransaction(async () => {
      invoice = await SalesBilling.findOneAndUpdate(
        {
          _id: req.params.id,
          createdBy: req.ownerId,
        },
        {
          $set: {
            gst,
            date,
            dueDate,
            status,
          },
        },
        {
          new: true,
          runValidators: true,
          session,
        }
      );

      if (!invoice) {
        const error = new Error("Invoice not found");
        error.statusCode = 404;
        throw error;
      }

      // Automatically synchronize payment status
      await syncOrderPayment(
        invoice,
        req.ownerId,
        session
      );
    });

    res.status(200).json({
      success: true,
      message: "Invoice updated successfully",
      invoice,
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
    }

    handleError(res, error);
  } finally {
    if (session) {
      await session.endSession();
    }
  }
});

// DELETE INVOICE
router.delete("/:id", async (req, res) => {
  try {
    const invoice = await SalesBilling.findOneAndDelete({
      _id: req.params.id,
      createdBy: req.ownerId,
    });

    if (!invoice) {
      return res.status(404).json({
        success: false,
        message: "Invoice not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Invoice deleted successfully",
    });
  } catch (error) {
    handleError(res, error);
  }
});

module.exports = router;