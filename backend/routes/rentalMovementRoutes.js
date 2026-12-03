const express = require("express");
const mongoose = require("mongoose");

const RentalMovement = require("../models/RentalMovement");
const RentalOrder = require("../models/RentalOrder");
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

// Allowed movement fields
function getMovementData(body) {
  return {
    dispatchDate: body.dispatchDate,
    deliveryDate: body.deliveryDate || null,
    actualReturn: body.actualReturn || null,
    condition: body.condition,
    status: body.status,
  };
}

// Custom API error
function apiError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

// Error handling
function handleError(res, error) {
  if (error.statusCode) {
    return res.status(error.statusCode).json({
      success: false,
      message: error.message,
    });
  }

  if (error.code === 11000) {
    return res.status(409).json({
      success: false,
      message: "Movement already exists for this rental order.",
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

// Synchronize Rental Order Status
async function syncRentalStatus(movement, ownerId, session) {
  const statusMap = {
    Pending: "Pending",
    Dispatched: "Active",
    "In Transit": "Active",
    Delivered: "Active",
    Returned: "Returned",
    Overdue: "Overdue",
  };

  const order = await RentalOrder.findOneAndUpdate(
    {
      _id: movement.rentalId,
      createdBy: ownerId,
      status: { $ne: "Cancelled" },
    },
    {
      $set: {
        status: statusMap[movement.status],
      },
    },
    {
      new: true,
      runValidators: true,
      session,
    }
  );

  if (!order) {
    throw apiError(
      409,
      "Linked rental order is missing or cancelled."
    );
  }
}

// GET ALL RENTAL MOVEMENTS
router.get("/", async (req, res) => {
  try {
    const movements = await RentalMovement.find({
      createdBy: req.ownerId,
    })
      .sort({ createdAt: -1 })
      .lean();

    res.status(200).json({
      success: true,
      movements,
    });
  } catch (error) {
    handleError(res, error);
  }
});

// CREATE RENTAL MOVEMENT
router.post("/", async (req, res) => {
  let session;

  try {
    const { rentalId } = req.body;

    if (!mongoose.isValidObjectId(rentalId)) {
      return res.status(400).json({
        success: false,
        message: "Please select a valid rental order.",
      });
    }

    session = await mongoose.startSession();

    let movement;

    await session.withTransaction(async () => {
      const order = await RentalOrder.findOne({
        _id: rentalId,
        createdBy: req.ownerId,
      }).session(session);

      if (!order) {
        throw apiError(404, "Rental order not found.");
      }

      if (
        order.status === "Cancelled" ||
        order.status === "Returned"
      ) {
        throw apiError(
          400,
          "Cannot create movement for a cancelled or returned rental order."
        );
      }

      // Prevent duplicate movement
      const existingMovement =
        await RentalMovement.findOne({
          rentalId: order._id,
          createdBy: req.ownerId,
        }).session(session);

      if (existingMovement) {
        throw apiError(
          409,
          "Movement already exists for this rental order."
        );
      }

      // Copy details directly from Rental Order
      const movements = await RentalMovement.create(
        [
          {
            ...getMovementData(req.body),

            rentalId: order._id,
            customer: order.customer,
            product: order.product,
            quantity: order.quantity,
            expectedReturn: order.endDate,

            createdBy: req.ownerId,
          },
        ],
        { session }
      );

      movement = movements[0];

      // Update Rental Order status
      await syncRentalStatus(
        movement,
        req.ownerId,
        session
      );
    });

    res.status(201).json({
      success: true,
      message: "Rental movement created successfully",
      movement,
    });
  } catch (error) {
    handleError(res, error);
  } finally {
    if (session) {
      await session.endSession();
    }
  }
});

// UPDATE RENTAL MOVEMENT
router.put("/:id", async (req, res) => {
  let session;

  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid movement ID",
      });
    }

    session = await mongoose.startSession();

    let movement;

    await session.withTransaction(async () => {
      movement = await RentalMovement.findOne({
        _id: req.params.id,
        createdBy: req.ownerId,
      }).session(session);

      if (!movement) {
        throw apiError(
          404,
          "Rental movement not found."
        );
      }

      if (!mongoose.isValidObjectId(movement.rentalId)) {
        throw apiError(
          400,
          "This is an old movement without a valid linked rental order."
        );
      }

      if (
        req.body.rentalId &&
        String(req.body.rentalId) !==
          String(movement.rentalId)
      ) {
        throw apiError(
          400,
          "Linked rental order cannot be changed."
        );
      }

      if (
        movement.status === "Returned" &&
        req.body.status !== "Returned"
      ) {
        throw apiError(
          400,
          "A returned movement cannot be reopened."
        );
      }

      movement.set(getMovementData(req.body));

      await movement.save({ session });

      // Synchronize Rental Order status
      await syncRentalStatus(
        movement,
        req.ownerId,
        session
      );
    });

    res.status(200).json({
      success: true,
      message: "Rental movement updated successfully",
      movement,
    });
  } catch (error) {
    handleError(res, error);
  } finally {
    if (session) {
      await session.endSession();
    }
  }
});

// DELETE RENTAL MOVEMENT
router.delete("/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid movement ID",
      });
    }

    const movement =
      await RentalMovement.findOneAndDelete({
        _id: req.params.id,
        createdBy: req.ownerId,
      });

    if (!movement) {
      return res.status(404).json({
        success: false,
        message: "Rental movement not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Rental movement deleted successfully",
    });
  } catch (error) {
    handleError(res, error);
  }
});

module.exports = router;