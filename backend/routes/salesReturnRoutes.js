const express = require("express");
const mongoose = require("mongoose");

const SalesReturn = require("../models/SalesReturn");
const SalesBilling = require("../models/SalesBilling");
const SalesOrder = require("../models/SalesOrder");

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
// POPULATE APPROVAL HISTORY USER DETAILS
// ========================================

async function populateReturnUsers(returns, req) {
  return SalesReturn.populate(returns, [
    {
      path: "approvalHistory.performedBy",
      select: "name role",
      match: {
        organizationId: req.organizationId,
      },
    },
    {
      path: "approvedBy",
      select: "name role",
      match: {
        organizationId: req.organizationId,
      },
    },
    {
      path: "rejectedBy",
      select: "name role",
      match: {
        organizationId: req.organizationId,
      },
    },
  ]);
}

// ========================================
// APPROVAL PERMISSION MIDDLEWARE
// ========================================

function checkApprovalPermission(req, res, next) {
  const approvalStatus = req.body?.approvalStatus;

  if (
    ["Approved", "Rejected"].includes(approvalStatus)
  ) {
    return requireRole("Admin")(req, res, next);
  }

  if (approvalStatus === "Pending Approval") {
    return requireRole("Admin", "Employee")(
      req,
      res,
      next
    );
  }

  return res.status(400).json({
    success: false,
    message: "Invalid approval status.",
  });
}

// ========================================
// HELPER FUNCTIONS
// ========================================

function createError(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function handleError(res, error) {
  const status =
    error.status ||
    (
      error.name === "ValidationError" ||
      error.name === "CastError"
        ? 400
        : 500
    );

  if (status >= 500) {
    console.error("Sales Return Error:", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error.",
    });
  }

  return res.status(status).json({
    success: false,
    message: error.message || "Something went wrong.",
  });
}

function roundAmount(amount) {
  return Math.round(amount * 100) / 100;
}

function calculateRefund(quantity, price, gst) {
  const subtotal = roundAmount(quantity * price);

  const gstAmount = roundAmount(
    (subtotal * gst) / 100
  );

  return {
    subtotal,
    gstAmount,

    refundAmount: roundAmount(
      subtotal + gstAmount
    ),
  };
}

function isValidDate(value) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    return false;
  }

  const date = new Date(`${value}T00:00:00Z`);

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

// ========================================
// ORGANIZATION RETURN QUANTITY VALIDATION
// ========================================

async function getReturnedQuantity(
  invoiceId,
  organizationId,
  excludeId = null,
  session = null
) {
  const match = {
    invoiceId: new mongoose.Types.ObjectId(invoiceId),

    organizationId:
      new mongoose.Types.ObjectId(organizationId),

    approvalStatus: {
      $in: ["Pending Approval", "Approved"],
    },
  };

  if (excludeId) {
    match._id = {
      $ne: new mongoose.Types.ObjectId(excludeId),
    };
  }

  const query = SalesReturn.aggregate([
    {
      $match: match,
    },
    {
      $group: {
        _id: null,

        quantity: {
          $sum: "$returnQuantity",
        },
      },
    },
  ]);

  if (session) {
    query.session(session);
  }

  const result = await query;

  return result[0]?.quantity || 0;
}

// ========================================
// VALIDATE INVOICE AND LINKED ORDER
// ========================================

async function getValidInvoice(
  invoiceId,
  scope,
  session = null,
  installmentId = null
) {
  if (!mongoose.isValidObjectId(invoiceId)) {
    throw createError("Invalid invoice ID.");
  }

  const invoiceQuery = SalesBilling.findOne({
    _id: invoiceId,

    ...scope,
  });

  if (session) {
    invoiceQuery.session(session);
  }

  const invoice = await invoiceQuery;

  if (!invoice) {
    throw createError("Invoice not found.", 404);
  }

  if (invoice.installments?.length
    ? !invoice.installments.some(i => i.id === installmentId && i.paidAt)
    : invoice.status !== "Paid") {
    throw createError(
      "Only paid invoices are eligible for returns."
    );
  }

  const orderQuery = SalesOrder.findOne({
    _id: invoice.orderId,

    organizationId: invoice.organizationId,

    approvalStatus: "Approved",

    status: {
      $ne: "Cancelled",
    },
  });

  if (session) {
    orderQuery.session(session);
  }

  const order = await orderQuery;

  if (!order) {
    throw createError(
      "Linked sales order is not eligible for return."
    );
  }

  return invoice;
}

// ========================================
// SERIALIZE INVOICE RETURN OPERATIONS
// ========================================

async function lockInvoice(
  invoiceId,
  organizationId,
  session,
  installmentId = null
) {
  const result = await SalesBilling.updateOne(
    {
      _id: invoiceId,

      organizationId,

      ...(installmentId ? {installments:{$elemMatch:{id:installmentId,paidAt:{$exists:true}}}} : {status:"Paid"}),
    },
    {
      $inc: {
        __v: 1,
      },

      $set: {
        updatedAt: new Date(),
      },
    },
    {
      session,
    }
  );

  if (!result.matchedCount) {
    throw createError(
      "Invoice is no longer eligible for return."
    );
  }
}

// ========================================
// GET ELIGIBLE INVOICES
// ========================================

router.get("/eligible-invoices", async (req, res) => {
  try {
    const invoices = await SalesBilling.find({
      ...req.accessScope,

      status: "Paid",
      "installments.0": { $exists: false },
    }).sort({ createdAt: -1 });

    const eligibleInvoices = [];

    for (const invoice of invoices) {
      const order = await SalesOrder.findOne({
        _id: invoice.orderId,

        ...req.organizationScope,

        approvalStatus: "Approved",

        status: {
          $ne: "Cancelled",
        },
      });

      if (!order) continue;

      const returnedQuantity =
        await getReturnedQuantity(
          invoice._id,
          req.organizationId
        );

      const availableQuantity = Math.max(
        0,
        invoice.quantity - returnedQuantity
      );

      if (availableQuantity > 0) {
        eligibleInvoices.push({
          ...invoice.toObject(),

          returnedQuantity,

          availableQuantity,
        });
      }
    }

    res.json({
      success: true,

      invoices: eligibleInvoices,
    });

  } catch (error) {
    handleError(res, error);
  }
});

// ========================================
// GET INVOICE DETAILS FOR RETURN
// ========================================

router.get("/invoice/:invoiceId", async (req, res) => {
  try {
    const invoice = await getValidInvoice(
      req.params.invoiceId,

      req.accessScope
    );

    const returnedQuantity =
      await getReturnedQuantity(
        invoice._id,

        req.organizationId
      );

    const availableQuantity = Math.max(
      0,
      invoice.quantity - returnedQuantity
    );

    if (availableQuantity <= 0) {
      throw createError(
        "No remaining quantity available for return."
      );
    }

    res.json({
      success: true,

      returnDetails: {
        invoiceId: invoice._id,
        orderId: invoice.orderId,

        customer: invoice.customer,
        company: invoice.company,
        product: invoice.product,

        originalQuantity: invoice.quantity,

        returnedQuantity,
        availableQuantity,

        price: invoice.price,
        gst: invoice.gst,

        paymentStatus: invoice.status,
      },
    });

  } catch (error) {
    handleError(res, error);
  }
});

// ========================================
// GET ALL SALES RETURNS
// ========================================

router.get("/", async (req, res) => {
  try {
    const returns = await SalesReturn.find(
      req.accessScope
    ).sort({ createdAt: -1 });

    // Populate approval history names

    await populateReturnUsers(returns, req);

    res.json({
      success: true,

      returns,
    });

  } catch (error) {
    handleError(res, error);
  }
});

// ========================================
// GET SINGLE SALES RETURN
// ========================================

router.get("/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      throw createError("Invalid return ID.");
    }

    const salesReturn = await SalesReturn.findOne({
      _id: req.params.id,

      ...req.accessScope,
    });

    if (!salesReturn) {
      throw createError(
        "Sales return not found.",
        404
      );
    }

    // Populate approval history names

    await populateReturnUsers(salesReturn, req);

    res.json({
      success: true,

      salesReturn,
    });

  } catch (error) {
    handleError(res, error);
  }
});

// ========================================
// CREATE SALES RETURN REQUEST
// ========================================

router.post("/", async (req, res) => {
  let session;

  try {
    const {
      invoiceId,
      returnQuantity,
      returnDate,
      reason,
      remarks,
    } = req.body;

    const quantity = Number(returnQuantity);

    if (
      !Number.isInteger(quantity) ||
      quantity < 1
    ) {
      throw createError("Invalid return quantity.");
    }

    if (!isValidDate(returnDate)) {
      throw createError("Invalid return date.");
    }

    if (
      typeof reason !== "string" ||
      !reason.trim()
    ) {
      throw createError("Return reason is required.");
    }

    session = await mongoose.startSession();

    let salesReturn;

    await session.withTransaction(async () => {
      const invoice = await getValidInvoice(
        invoiceId,

        req.accessScope,

        session
      );
      if (invoice.installments?.length) throw createError("Use the order's invoice lines to return products.");

      await lockInvoice(
        invoice._id,

        req.organizationId,

        session
      );

      if (returnDate < invoice.date) {
        throw createError(
          "Return date cannot be before invoice date."
        );
      }

      const returnedQuantity =
        await getReturnedQuantity(
          invoice._id,

          req.organizationId,

          null,

          session
        );

      const availableQuantity = Math.max(
        0,
        invoice.quantity - returnedQuantity
      );

      if (quantity > availableQuantity) {
        throw createError(
          `Only ${availableQuantity} quantity is available for return.`
        );
      }

      const amounts = calculateRefund(
        quantity,
        invoice.price,
        invoice.gst
      );

      const result = await SalesReturn.create(
        [
          {
            invoiceId: invoice._id,
            orderId: invoice.orderId,

            customer: invoice.customer,
            company: invoice.company,
            product: invoice.product,

            originalQuantity: invoice.quantity,
            returnQuantity: quantity,

            price: invoice.price,
            gst: invoice.gst,

            ...amounts,

            returnDate,

            reason: reason.trim(),

            remarks: String(remarks || "").trim(),

            approvalStatus: "Pending Approval",

            refundStatus: "Not Initiated",

            approvalHistory: [
              {
                action: "Created",

                remarks: "Sales return request created.",

                performedBy: req.ownerId,

                date: new Date(),
              },
            ],

            organizationId: req.organizationId,

            createdBy: req.ownerId,
          },
        ],
        {
          session,
        }
      );

      salesReturn = result[0];
    });

    // Populate names after transaction completion

    salesReturn.$session(null);

    await populateReturnUsers(salesReturn, req);

    res.status(201).json({
      success: true,

      message:
        "Sales return request created successfully.",

      salesReturn,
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
// UPDATE SALES RETURN REQUEST
// ========================================

router.put("/:id", async (req, res) => {
  let session;

  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      throw createError("Invalid return ID.");
    }

    const {
      returnQuantity,
      returnDate,
      reason,
      remarks,
    } = req.body;

    const quantity = Number(returnQuantity);

    if (
      !Number.isInteger(quantity) ||
      quantity < 1
    ) {
      throw createError("Invalid return quantity.");
    }

    if (!isValidDate(returnDate)) {
      throw createError("Invalid return date.");
    }

    if (
      typeof reason !== "string" ||
      !reason.trim()
    ) {
      throw createError("Return reason is required.");
    }

    session = await mongoose.startSession();

    let salesReturn;

    await session.withTransaction(async () => {
      salesReturn = await SalesReturn.findOne({
        _id: req.params.id,

        ...req.accessScope,
      }).session(session);

      if (!salesReturn) {
        throw createError(
          "Sales return not found.",
          404
        );
      }

      if (salesReturn.installmentId) throw createError("Invoice line returns cannot be edited.");
      if (salesReturn.approvalStatus === "Approved") {
        throw createError(
          "Approved sales returns cannot be edited."
        );
      }

      const invoice = await getValidInvoice(
        salesReturn.invoiceId,

        req.organizationScope,

        session
      );

      await lockInvoice(
        invoice._id,

        req.organizationId,

        session
      );

      if (returnDate < invoice.date) {
        throw createError(
          "Return date cannot be before invoice date."
        );
      }

      const returnedQuantity =
        await getReturnedQuantity(
          invoice._id,

          req.organizationId,

          salesReturn._id,

          session
        );

      const availableQuantity = Math.max(
        0,
        invoice.quantity - returnedQuantity
      );

      if (quantity > availableQuantity) {
        throw createError(
          `Only ${availableQuantity} quantity is available for return.`
        );
      }

      const amounts = calculateRefund(
        quantity,
        salesReturn.price,
        salesReturn.gst
      );

      salesReturn.returnQuantity = quantity;

      salesReturn.returnDate = returnDate;

      salesReturn.reason = reason.trim();

      salesReturn.remarks =
        String(remarks || "").trim();

      salesReturn.subtotal = amounts.subtotal;

      salesReturn.gstAmount = amounts.gstAmount;

      salesReturn.refundAmount = amounts.refundAmount;

      await salesReturn.save({ session });
    });

    // Populate names after transaction completion

    salesReturn.$session(null);

    await populateReturnUsers(salesReturn, req);

    res.json({
      success: true,

      message: "Sales return updated successfully.",

      salesReturn,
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
// APPROVE, REJECT OR RESUBMIT RETURN
// ========================================

router.patch(
  "/:id/approval",

  checkApprovalPermission,

  async (req, res) => {
    let session;

    try {
      if (!mongoose.isValidObjectId(req.params.id)) {
        throw createError("Invalid return ID.");
      }

      const {
        approvalStatus,
        rejectionReason,
      } = req.body;

      session = await mongoose.startSession();

      let salesReturn;

      await session.withTransaction(async () => {
        salesReturn = await SalesReturn.findOne({
          _id: req.params.id,

          ...req.accessScope,
        }).session(session);

        if (!salesReturn) {
          throw createError(
            "Sales return not found.",
            404
          );
        }

        const currentStatus =
          salesReturn.approvalStatus;

        const now = new Date();

        // APPROVE RETURN

        if (
          currentStatus === "Pending Approval" &&
          approvalStatus === "Approved"
        ) {
          const invoice = await getValidInvoice(
            salesReturn.invoiceId,

            req.organizationScope,

            session,
            salesReturn.installmentId
          );

          await lockInvoice(
            invoice._id,

            req.organizationId,

            session,
            salesReturn.installmentId
          );

          const returnedQuantity =
            await getReturnedQuantity(
              invoice._id,

              req.organizationId,

              salesReturn._id,

              session
            );

          if (
            returnedQuantity +
              salesReturn.returnQuantity >
            invoice.quantity
          ) {
            throw createError(
              "Return quantity exceeds invoice quantity."
            );
          }

          if (salesReturn.returnDate < invoice.date) {
            throw createError(
              "Return date cannot be before invoice date."
            );
          }

          salesReturn.approvalStatus = "Approved";

          salesReturn.approvedAt = now;

          salesReturn.approvedBy = req.ownerId;

          salesReturn.refundStatus = "Pending";

          salesReturn.approvalHistory.push({
            action: "Approved",

            remarks: "Sales return approved.",

            performedBy: req.ownerId,

            date: now,
          });
        }

        // REJECT RETURN

        else if (
          currentStatus === "Pending Approval" &&
          approvalStatus === "Rejected"
        ) {
          if (
            typeof rejectionReason !== "string" ||
            !rejectionReason.trim()
          ) {
            throw createError(
              "Rejection reason is required."
            );
          }

          salesReturn.approvalStatus = "Rejected";

          salesReturn.rejectionReason =
            rejectionReason.trim();

          salesReturn.rejectedAt = now;

          salesReturn.rejectedBy = req.ownerId;

          salesReturn.refundStatus = "Not Applicable";

          salesReturn.approvalHistory.push({
            action: "Rejected",

            remarks: rejectionReason.trim(),

            performedBy: req.ownerId,

            date: now,
          });
        }

        // RESUBMIT REJECTED RETURN

        else if (
          currentStatus === "Rejected" &&
          approvalStatus === "Pending Approval"
        ) {
          if (salesReturn.installmentId) throw createError("Submit a new line return from the order.");
          const invoice = await getValidInvoice(
            salesReturn.invoiceId,

            req.organizationScope,

            session
          );

          await lockInvoice(
            invoice._id,

            req.organizationId,

            session
          );

          const returnedQuantity =
            await getReturnedQuantity(
              invoice._id,

              req.organizationId,

              salesReturn._id,

              session
            );

          if (
            returnedQuantity +
              salesReturn.returnQuantity >
            invoice.quantity
          ) {
            throw createError(
              "Insufficient quantity available for return."
            );
          }

          if (salesReturn.returnDate < invoice.date) {
            throw createError(
              "Return date cannot be before invoice date."
            );
          }

          salesReturn.approvalStatus =
            "Pending Approval";

          salesReturn.rejectionReason = "";

          salesReturn.rejectedAt = null;

          salesReturn.rejectedBy = null;

          salesReturn.approvedAt = null;

          salesReturn.approvedBy = null;

          salesReturn.refundStatus = "Not Initiated";

          salesReturn.approvalHistory.push({
            action: "Resubmitted",

            remarks: "Sales return resubmitted.",

            performedBy: req.ownerId,

            date: now,
          });
        }

        // INVALID STATUS TRANSITION

        else {
          throw createError(
            "Invalid approval status transition."
          );
        }

        await salesReturn.save({ session });
      });

      // Populate names after transaction completion

      salesReturn.$session(null);

      await populateReturnUsers(salesReturn, req);

      res.json({
        success: true,

        message: "Return approval status updated.",

        salesReturn,
      });

    } catch (error) {
      handleError(res, error);

    } finally {
      if (session) {
        await session.endSession();
      }
    }
  }
);

// ========================================
// MARK REFUND AS COMPLETED
// ONLY ADMIN
// ========================================

router.patch(
  "/:id/refund",

  requireRole("Admin"),

  async (req, res) => {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) {
        throw createError("Invalid return ID.");
      }

      if (req.body?.refundStatus !== "Refunded") {
        throw createError("Invalid refund status.");
      }

      const now = new Date();

      const salesReturn =
        await SalesReturn.findOneAndUpdate(
          {
            _id: req.params.id,

            ...req.organizationScope,

            approvalStatus: "Approved",

            refundStatus: "Pending",
          },
          {
            $set: {
              refundStatus: "Refunded",

              refundedAt: now,
            },

            $push: {
              approvalHistory: {
                action: "Refunded",

                remarks: "Refund marked as completed.",

                performedBy: req.ownerId,

                date: now,
              },
            },
          },
          {
            returnDocument: "after",

            runValidators: true,
          }
        );

      if (!salesReturn) {
        throw createError(
          "Return is not eligible for refund completion."
        );
      }

      // Populate refund action user name

      await populateReturnUsers(salesReturn, req);

      res.json({
        success: true,

        message: "Refund marked as completed.",

        salesReturn,
      });

    } catch (error) {
      handleError(res, error);
    }
  }
);

// ========================================
// DELETE PENDING OR REJECTED RETURN
// ========================================

router.delete("/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      throw createError("Invalid return ID.");
    }

    const salesReturn =
      await SalesReturn.findOneAndDelete({
        _id: req.params.id,

        ...req.accessScope,

        approvalStatus: {
          $in: ["Pending Approval", "Rejected"],
        },
      });

    if (!salesReturn) {
      throw createError(
        "Return not found or approved return cannot be deleted."
      );
    }

    res.json({
      success: true,

      message: "Sales return deleted successfully.",
    });

  } catch (error) {
    handleError(res, error);
  }
});

module.exports = router;
