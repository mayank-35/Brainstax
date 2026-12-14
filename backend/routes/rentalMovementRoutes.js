const express = require("express");
const mongoose = require("mongoose");

const RentalMovement = require("../models/RentalMovement");
const RentalOrder = require("../models/RentalOrder");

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

  req.organizationScope = {
    organizationId,
  };

  req.accessScope = {
    organizationId,

    ...(req.user.role === "Admin"
      ? {}
      : { createdBy: userId }),
  };

  next();
});

// ========================================
// ALLOWED MOVEMENT FIELDS
// ========================================

function getMovementData(body) {
  const data = {};

  const allowedFields = [
    "dispatchDate",
    "deliveryDate",
    "actualReturn",
    "condition",
    "status",
  ];

  allowedFields.forEach((field) => {
    if (body[field] !== undefined) {
      data[field] = body[field];
    }
  });

  if (data.deliveryDate === "") {
    data.deliveryDate = null;
  }

  if (data.actualReturn === "") {
    data.actualReturn = null;
  }

  return data;
}

// ========================================
// CUSTOM API ERROR
// ========================================

function apiError(statusCode, message) {
  const error = new Error(message);

  error.statusCode = statusCode;

  return error;
}

// ========================================
// ERROR HANDLING
// ========================================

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
      message:
        "Movement already exists for this rental order.",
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

  if (error.name === "VersionError") {
    return res.status(409).json({
      success: false,
      message:
        "Movement was updated by another user. Please refresh.",
    });
  }

  console.error("Rental Movement Error:", error);

  return res.status(500).json({
    success: false,
    message: "Internal server error.",
  });
}

// ========================================
// VALIDATE MOVEMENT ID
// ========================================

router.param("id", (req, res, next, id) => {
  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid movement ID.",
    });
  }

  next();
});

// ========================================
// SYNCHRONIZE RENTAL ORDER STATUS
// ========================================

async function syncRentalStatus(
  movement,
  organizationId,
  session
) {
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

      organizationId,

      status: { $ne: "Cancelled" },
    },
    {
      $set: {
        status: statusMap[movement.status],
      },

      // Increment version for concurrent updates

      $inc: {
        __v: 1,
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

// ========================================
// GET ALL RENTAL MOVEMENTS
// ========================================

router.get("/", async (req, res) => {
  try {
    const movements = await RentalMovement.find(
      req.accessScope
    )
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

// ========================================
// GET SINGLE RENTAL MOVEMENT
// ========================================

router.get("/:id", async (req, res) => {
  try {
    const movement = await RentalMovement.findOne({
      _id: req.params.id,

      ...req.accessScope,
    });

    if (!movement) {
      return res.status(404).json({
        success: false,
        message: "Rental movement not found.",
      });
    }

    res.status(200).json({
      success: true,
      movement,
    });

  } catch (error) {
    handleError(res, error);
  }
});

// ========================================
// CREATE RENTAL MOVEMENT
// ========================================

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

    await RentalMovement.init();

    session = await mongoose.startSession();

    let movement;

    await session.withTransaction(async () => {
      const order = await RentalOrder.findOne({
        _id: rentalId,

        ...req.accessScope,
      }).session(session);

      if (!order) {
        throw apiError(
          404,
          "Rental order not found."
        );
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

      // Prevent duplicate movement in organization

      const existingMovement =
        await RentalMovement.findOne({
          rentalId: order._id,

          organizationId: req.organizationId,
        }).session(session);

      if (existingMovement) {
        throw apiError(
          409,
          "Movement already exists for this rental order."
        );
      }

      // Copy protected details from Rental Order

      const movements = await RentalMovement.create(
        [
          {
            ...getMovementData(req.body),

            rentalId: order._id,

            customer: order.customer,

            product: order.product,

            quantity: order.quantity,

            expectedReturn: order.endDate,

            organizationId: req.organizationId,

            createdBy: req.ownerId,
          },
        ],
        { session }
      );

      movement = movements[0];

      // Synchronize Rental Order status

      await syncRentalStatus(
        movement,
        req.organizationId,
        session
      );
    });

    res.status(201).json({
      success: true,

      message:
        "Rental movement created successfully.",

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

// ========================================
// UPDATE RENTAL MOVEMENT
// ========================================

router.put("/:id", async (req, res) => {
  let session;

  try {
    session = await mongoose.startSession();

    let movement;

    await session.withTransaction(async () => {
      movement = await RentalMovement.findOne({
        _id: req.params.id,

        ...req.accessScope,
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
          "This movement does not have a valid linked rental order."
        );
      }

      // Prevent linked rental order modification

      if (
        req.body.rentalId !== undefined &&
        String(req.body.rentalId) !==
          String(movement.rentalId)
      ) {
        throw apiError(
          400,
          "Linked rental order cannot be changed."
        );
      }

      // Verify linked rental order

      const order = await RentalOrder.findOne({
        _id: movement.rentalId,

        ...req.organizationScope,
      }).session(session);

      if (!order) {
        throw apiError(
          404,
          "Linked rental order not found."
        );
      }

      if (order.status === "Cancelled") {
        throw apiError(
          409,
          "Cannot update movement of a cancelled rental order."
        );
      }

      // Prevent reopening returned movement

      if (
        movement.status === "Returned" &&
        req.body.status !== undefined &&
        req.body.status !== "Returned"
      ) {
        throw apiError(
          400,
          "A returned movement cannot be reopened."
        );
      }

      movement.set(
        getMovementData(req.body)
      );

      await movement.save({ session });

      // Synchronize Rental Order status

      await syncRentalStatus(
        movement,
        req.organizationId,
        session
      );
    });

    res.status(200).json({
      success: true,

      message:
        "Rental movement updated successfully.",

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

// ========================================
// DELETE RENTAL MOVEMENT
// ========================================

router.delete("/:id", async (req, res) => {
  let session;

  try {
    session = await mongoose.startSession();

    await session.withTransaction(async () => {
      const movement = await RentalMovement.findOne({
        _id: req.params.id,

        ...req.accessScope,
      }).session(session);

      if (!movement) {
        throw apiError(
          404,
          "Rental movement not found."
        );
      }

      // Preserve dispatched and returned movement records

      if (movement.status !== "Pending") {
        throw apiError(
          409,
          "Only pending rental movements can be deleted."
        );
      }

      const order = await RentalOrder.findOne({
        _id: movement.rentalId,

        ...req.organizationScope,
      }).session(session);

      if (order && order.status !== "Cancelled") {
        if (order.status !== "Pending") {
          throw apiError(
            409,
            "Linked rental order is not pending."
          );
        }

        await RentalOrder.updateOne(
          {
            _id: order._id,

            organizationId: req.organizationId,

            status: "Pending",
          },
          {
            $inc: {
              __v: 1,
            },
          },
          { session }
        );
      }

      const result = await RentalMovement.deleteOne(
        {
          _id: movement._id,

          ...req.accessScope,

          status: "Pending",
        },
        { session }
      );

      if (result.deletedCount !== 1) {
        throw apiError(
          409,
          "Movement could not be deleted. Please refresh."
        );
      }
    });

    res.status(200).json({
      success: true,

      message:
        "Rental movement deleted successfully.",
    });

  } catch (error) {
    handleError(res, error);

  } finally {
    if (session) {
      await session.endSession();
    }
  }
});

module.exports = router;