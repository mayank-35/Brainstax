const express = require("express");
const mongoose = require("mongoose");

const RentalOrder = require("../models/RentalOrder");
const RentalMovement = require("../models/RentalMovement");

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
      message: "Invalid user session. Please login again.",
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
// ALLOWED RENTAL ORDER FIELDS
// ========================================

require("./recordTools").register(router,RentalOrder,req=>req.accessScope);
require("./rentalReview")(router,RentalOrder);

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

// Fields locked when movement exists

const protectedFields = [
  "customer",
  "product",
  "startDate",
  "endDate",
  "quantity",
  "status",
];

function getOrderData(body = {}) {
  const data = {};

  allowedFields.forEach((field) => {
    if (body[field] !== undefined) {
      data[field] = body[field];
    }
  });

  return data;
}

// ========================================
// CUSTOM API ERROR
// ========================================

function createError(status, message) {
  const error = new Error(message);

  error.status = status;

  return error;
}

// ========================================
// ERROR HANDLING
// ========================================

function handleError(res, error) {
  if (error.status) {
    return res.status(error.status).json({
      success: false,
      message: error.message,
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
        "Rental order was modified. Please refresh and try again.",
    });
  }

  if (error.code === 11000) {
    return res.status(409).json({
      success: false,
      message: "Duplicate rental order record.",
    });
  }

  console.error("Rental Order Error:", error);

  return res.status(500).json({
    success: false,
    message: "Something went wrong.",
  });
}

// ========================================
// VALIDATE RENTAL ORDER ID
// ========================================

router.param("id", (req, res, next, id) => {
  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid rental order ID.",
    });
  }

  next();
});

// ========================================
// CHECK LINKED RENTAL MOVEMENT
// ========================================

async function findLinkedMovement(
  order,
  session = null
) {
  const query = RentalMovement.findOne({
    rentalId: order._id,
    organizationId: order.organizationId,
  });

  if (session) {
    query.session(session);
  }

  return query.select("_id status dispatchDate deliveryDate actualReturn expectedReturn condition initialStatus events updatedAt");
}

// ========================================
// COMPARE FIELD VALUES
// ========================================

function isSameValue(field, oldValue, newValue) {
  if (field === "quantity") {
    return Number(oldValue) === Number(newValue);
  }

  if (
    field === "startDate" ||
    field === "endDate"
  ) {
    const oldDate = new Date(oldValue);
    const newDate = new Date(newValue);

    if (
      Number.isNaN(oldDate.getTime()) ||
      Number.isNaN(newDate.getTime())
    ) {
      return false;
    }

    return (
      oldDate.getTime() === newDate.getTime()
    );
  }

  return (
    String(oldValue ?? "").trim() ===
    String(newValue ?? "").trim()
  );
}

// ========================================
// ADD MOVEMENT PROTECTION INFORMATION
// ========================================

function enrichOrder(order, movement) {
  const data =
    typeof order.toObject === "function"
      ? order.toObject()
      : order;

  return {
    ...data,

    returnDue:order.extendedUntil||order.endDate,
    overdueDays:["Active","Overdue"].includes(order.status)
      ?Math.max(0,Math.floor(Date.now()/86400000)-Math.floor(new Date(order.extendedUntil||order.endDate).getTime()/86400000)):0,
    hasMovement: Boolean(movement),

    movementId: movement?._id || null,

    movementStatus: movement?.status || null,

    movement,
    deleteLocked: Boolean(movement || order.quotationId || order.approvalStatus==="Approved" || order.status!=="Pending" || order.invoices?.length || order.agreement || order.securityInstrument || order.bankGuarantee),

    protectedFieldsLocked: Boolean(movement || order.quotationId),

    lockedFields: movement
      ? protectedFields
      : [],
  };
}

// ========================================
// GET ALL RENTAL ORDERS
// ========================================

router.get("/", async (req, res) => {
  try {
    const orders = await RentalOrder.find(
      req.accessScope
    ).sort({ createdAt: -1 });

    const orderIds = orders.map(
      (order) => order._id
    );

    const movements = await RentalMovement.find({
      organizationId: req.organizationId,

      rentalId: {
        $in: orderIds,
      },
    }).select("_id rentalId status");

    const movementMap = new Map();

    movements.forEach((movement) => {
      movementMap.set(
        String(movement.rentalId),
        movement
      );
    });

    const enrichedOrders = orders.map((order) =>
      enrichOrder(
        order,
        movementMap.get(String(order._id))
      )
    );

    res.json({
      success: true,

      orders: enrichedOrders,
    });

  } catch (error) {
    handleError(res, error);
  }
});

// ========================================
// GET SINGLE RENTAL ORDER
// ========================================

router.get("/:id", async (req, res) => {
  try {
    const order = await RentalOrder.findOne({
      _id: req.params.id,

      ...req.accessScope,
    });

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Rental order not found.",
      });
    }

    const movement =
      await findLinkedMovement(order);

    res.json({
      success: true,

      order: {...enrichOrder(order,movement),progress:RentalMovement.progress(order,movement)},
    });

  } catch (error) {
    handleError(res, error);
  }
});

// ========================================
// CREATE RENTAL ORDER
// ========================================

router.post("/", async (req, res) => {
  try {
    const order = await RentalOrder.create({
      ...getOrderData(req.body),
      approvalStatus:"Pending Approval",status:"Pending",payment:"Unpaid",
      activityHistory:[require("./recordTools").createActivity(req,"Created","Rental order submitted for approval.")],

      organizationId: req.organizationId,

      createdBy: req.ownerId,
    });

    res.status(201).json({
      success: true,

      message: "Rental order created successfully.",

      order: enrichOrder(order, null),
    });

  } catch (error) {
    handleError(res, error);
  }
});

// ========================================
// UPDATE RENTAL ORDER
// ========================================

router.put("/:id", async (req, res) => {
  let session;

  try {
    session = await mongoose.startSession();

    let updatedOrder;

    await session.withTransaction(async () => {
      const order = await RentalOrder.findOne({
        _id: req.params.id,

        ...req.accessScope,
      }).session(session);

      if (!order) {
        throw createError(
          404,
          "Rental order not found."
        );
      }

      // Lock the order inside transaction

      const lockResult =
        await RentalOrder.updateOne(
          {
            _id: order._id,

            ...req.accessScope,
          },
          {
            $inc: {
              __v: 1,
            },
          },
          {
            session,
          }
        );

      if (lockResult.matchedCount !== 1) {
        throw createError(
          409,
          "Rental order changed. Please refresh and try again."
        );
      }

      // Check linked movement

      const movement =
        await findLinkedMovement(
          order,
          session
        );

      const updateData =
        getOrderData(req.body);
      if (order.approvalStatus==="Approved" || order.quotationId || order.status!=="Pending" ||
          order.invoices?.length || order.agreement?.status==="Signed" ||
          (updateData.status && updateData.status!==order.status) ||
          (updateData.payment && updateData.payment!==order.payment)) {
        throw createError(409,"Use rental review, movement or billing for this order");
      }
      if (order.approvalStatus==="Rejected") updateData.approvalStatus="Pending Approval";

      // Protect linked movement fields

      if (movement || order.quotationId) {
        const changedFields =
          protectedFields.filter((field) => {
            if (
              updateData[field] === undefined
            ) {
              return false;
            }

            return !isSameValue(
              field,
              order[field],
              updateData[field]
            );
          });

        if (changedFields.length > 0) {
          throw createError(
            409,

            `Cannot modify ${changedFields.join(
              ", "
            )}. A rental movement is already linked to this order.`
          );
        }

        // Remove protected fields from payload

        protectedFields.forEach((field) => {
          delete updateData[field];
        });
      }

      // Fetch latest locked document

      const lockedOrder =
        await RentalOrder.findOne({
          _id: order._id,

          ...req.accessScope,
        }).session(session);

      if (!lockedOrder) {
        throw createError(
          404,
          "Rental order not found."
        );
      }

      Object.assign(
        lockedOrder,
        updateData
      );

      await lockedOrder.save({
        session,
      });

      updatedOrder = enrichOrder(
        lockedOrder,
        movement
      );
    });

    res.json({
      success: true,

      message: "Rental order updated successfully.",

      order: updatedOrder,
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
// DELETE RENTAL ORDER
// ========================================

router.delete("/:id", async (req, res) => {
  let session;

  try {
    session = await mongoose.startSession();

    await session.withTransaction(async () => {
      const order = await RentalOrder.findOne({
        _id: req.params.id,

        ...req.accessScope,
      }).session(session);

      if (!order) {
        throw createError(
          404,
          "Rental order not found."
        );
      }

      if (order.status!=="Pending" || order.payment!=="Unpaid" || order.agreement || order.bankGuarantee || order.securityInstrument || order.quotationId || order.approvalStatus==="Approved" || order.invoices?.length)
        throw createError(409,"Approved, billed and converted rental orders cannot be deleted");
      // Lock order before checking movement

      const lockResult =
        await RentalOrder.updateOne(
          {
            _id: order._id,

            ...req.accessScope,
          },
          {
            $inc: {
              __v: 1,
            },
          },
          {
            session,
          }
        );

      if (lockResult.matchedCount !== 1) {
        throw createError(
          409,
          "Rental order changed. Please refresh and try again."
        );
      }

      // Check movement across organization

      const movement =
        await findLinkedMovement(
          order,
          session
        );

      if (movement) {
        throw createError(
          409,
          "Cannot delete this rental order because a rental movement is linked to it."
        );
      }

      const result =
        await RentalOrder.deleteOne(
          {
            _id: order._id,

            ...req.accessScope,
          },
          {
            session,
          }
        );

      if (result.deletedCount !== 1) {
        throw createError(
          409,
          "Unable to delete rental order. Please try again."
        );
      }
    });

    res.json({
      success: true,

      message: "Rental order deleted successfully.",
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
