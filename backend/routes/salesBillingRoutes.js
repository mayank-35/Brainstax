const express = require("express");
const mongoose = require("mongoose");

const SalesBilling = require("../models/SalesBilling");
const SalesOrder = require("../models/SalesOrder");
const Quotation = require("../models/Quotation");
const SalesReturn = require("../models/SalesReturn");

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
// HELPER FUNCTIONS
// ========================================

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

function roundAmount(value) {
  return Number(Number(value).toFixed(2));
}

function apiError(message, statusCode = 400) {
  const error = new Error(message);

  error.statusCode = statusCode;

  return error;
}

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
        "Invoice already exists for this sales order.",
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

  console.error("Sales Billing Error:", error);

  return res.status(500).json({
    success: false,
    message: "Internal server error",
  });
}

// ========================================
// SALES ORDER APPROVAL VALIDATION
// ========================================

function validateOrderApproval(order) {
  if (!order) {
    throw apiError(
      "Sales order not found.",
      404
    );
  }

  if (order.items?.length || order.cancellation?.state === "Requested") {
    throw apiError("Use the order's line billing workflow or resolve its cancellation first.",409);
  }
  if (order.status === "Cancelled") {
    throw apiError(
      "Cannot generate invoice for a cancelled order."
    );
  }

  if (order.approvalStatus === "Rejected") {
    throw apiError(
      "Cannot generate invoice for a rejected sales order."
    );
  }

  if (order.approvalStatus !== "Approved") {
    throw apiError(
      "Sales order must be approved before invoice generation."
    );
  }
}

// ========================================
// LINKED QUOTATION
// ========================================

async function findLinkedQuotation(
  order,
  organizationId,
  session
) {
  if (!order.quotationId) {
    return null;
  }

  const query = Quotation.findOne({
    _id: order.quotationId,

    organizationId,

    salesOrderId: order._id,

    status: "Converted",
  });

  if (session) {
    query.session(session);
  }

  const quotation = await query;

  if (!quotation) {
    throw apiError(
      "Linked quotation not found.",
      409
    );
  }

  return quotation;
}

// ========================================
// GST VALIDATION
// ========================================

function getOrderGST(order, quotation) {
  const gst = Number(
    order.gst ?? quotation?.gst ?? 18
  );

  if (![0, 5, 12, 18, 28, 40].includes(gst)) {
    throw apiError(
      "Invalid sales order GST."
    );
  }

  if (
    quotation &&
    Number(quotation.gst) !== gst
  ) {
    throw apiError(
      "Sales order GST does not match the linked quotation.",
      409
    );
  }

  return gst;
}

// ========================================
// BILLING AMOUNT CALCULATION
// ========================================

function calculateAmounts(order, gst) {
  if (order.installments?.length) return require("../services/pricing").invoiceAmounts(order);
  const subtotal = roundAmount(
    Number(order.quantity) *
      Number(order.price)
  );

  const gstAmount = roundAmount(
    (subtotal * gst) / 100
  );

  const totalAmount = roundAmount(
    subtotal + gstAmount
  );

  return {
    subtotal,
    gstAmount,
    totalAmount,
  };
}

// ========================================
// SALES RETURN ORGANIZATION SCOPE
// ========================================

// Strict organization-based return filtering.
// Legacy ownership fallback has been removed.

function getReturnScope(invoice) {
  if (
    !mongoose.isValidObjectId(
      invoice.organizationId
    )
  ) {
    throw apiError(
      "Invoice organization is missing or invalid.",
      409
    );
  }

  return {
    invoiceId: invoice._id,

    organizationId: invoice.organizationId,
  };
}

// ========================================
// GET LINKED SALES RETURNS
// ========================================

async function getLinkedReturns(
  invoice,
  session
) {
  const query = SalesReturn.find(
    getReturnScope(invoice)
  ).select(
    "invoiceId returnQuantity approvalStatus refundStatus refundAmount"
  );

  if (session) {
    query.session(session);
  }

  return await query.lean();
}

// ========================================
// RETURN AND REFUND CALCULATIONS
// ========================================

function calculateReturnSummary(
  invoice,
  returns
) {
  const amounts = calculateAmounts(
    invoice,
    Number(invoice.gst ?? 18)
  );

  // Pending Returns

  const pendingReturns = returns.filter(
    (item) =>
      item.approvalStatus === "Pending Approval"
  );

  // Approved Returns

  const approvedReturns = returns.filter(
    (item) =>
      item.approvalStatus === "Approved"
  );

  // Completed Refunds

  const completedRefunds =
    approvedReturns.filter(
      (item) =>
        item.refundStatus === "Refunded"
    );

  // Pending Refunds

  const pendingRefunds =
    approvedReturns.filter(
      (item) =>
        item.refundStatus === "Pending"
    );

  // Returned Quantity

  const returnedQuantity =
    approvedReturns.reduce(
      (total, item) =>
        total + Number(item.returnQuantity || 0),
      0
    );

  // Pending Return Quantity

  const pendingReturnQuantity =
    pendingReturns.reduce(
      (total, item) =>
        total + Number(item.returnQuantity || 0),
      0
    );

  // Refunded Amount

  const refundedAmount = roundAmount(
    completedRefunds.reduce(
      (total, item) =>
        total + Number(item.refundAmount || 0),
      0
    )
  );

  // Pending Refund Amount

  const pendingRefundAmount = roundAmount(
    pendingRefunds.reduce(
      (total, item) =>
        total + Number(item.refundAmount || 0),
      0
    )
  );

  // Received Amount

  const receivedAmount = require("../services/pricing").received(invoice,amounts.totalAmount);

  // Net Received Amount

  const netReceivedAmount = roundAmount(
    receivedAmount - refundedAmount
  );

  // Available Return Quantity

  const availableReturnQuantity = Math.max(
    0,

    Number(invoice.quantity) -
      returnedQuantity -
      pendingReturnQuantity
  );

  // Payment Protection

  const paymentLocked =
    pendingReturns.length > 0 ||
    approvedReturns.length > 0;

  // Delete Protection

  const deleteLocked =
    invoice.status === "Paid" ||
    returns.length > 0;

  // ========================================
  // RETURN STATUS
  // ========================================

  let returnStatus = "No Return";

  if (
    returnedQuantity >= Number(invoice.quantity)
  ) {
    returnStatus = "Fully Returned";

  } else if (returnedQuantity > 0) {
    returnStatus = "Partially Returned";

  } else if (pendingReturns.length > 0) {
    returnStatus = "Return Pending";

  } else if (returns.length > 0) {
    returnStatus = "Return Rejected";
  }

  // ========================================
  // REFUND STATUS
  // ========================================

  let refundStatus = "No Refund";

  if (
    completedRefunds.length > 0 &&
    refundedAmount >= amounts.totalAmount
  ) {
    refundStatus = "Fully Refunded";

  } else if (completedRefunds.length > 0) {
    refundStatus = "Partially Refunded";

  } else if (pendingRefunds.length > 0) {
    refundStatus = "Refund Pending";
  }

  return {
    ...amounts,

    hasReturns: returns.length > 0,

    totalReturns: returns.length,

    pendingReturns: pendingReturns.length,

    approvedReturns: approvedReturns.length,

    returnedQuantity,

    pendingReturnQuantity,

    availableReturnQuantity,

    receivedAmount,

    refundedAmount,

    pendingRefundAmount,

    netReceivedAmount,

    paymentLocked,

    deleteLocked,

    returnStatus,

    refundStatus,
  };
}

// ========================================
// ENRICH INVOICE RESPONSE
// ========================================

async function enrichInvoice(
  invoice,
  session
) {
  const returns = await getLinkedReturns(
    invoice,
    session
  );

  const invoiceData =
    typeof invoice.toObject === "function"
      ? invoice.toObject()
      : invoice;

  return {
    ...invoiceData,

    ...calculateReturnSummary(
      invoiceData,
      returns
    ),
  };
}

// ========================================
// SYNCHRONIZE SALES ORDER PAYMENT
// ========================================

async function syncOrderPayment(
  invoice,
  session
) {
  if (
    invoice.status !== "Paid" &&
    invoice.status !== "Unpaid"
  ) {
    throw apiError(
      "Invalid invoice payment status."
    );
  }

  const order =
    await SalesOrder.findOneAndUpdate(
      {
        _id: invoice.orderId,

        organizationId: invoice.organizationId,

        approvalStatus: "Approved",

        status: {
          $ne: "Cancelled",
        },
      },
      {
        $set: {
          payment: invoice.status,
        },
      },
      {
        returnDocument: "after",

        runValidators: true,

        session,
      }
    );

  if (!order) {
    throw apiError(
      "Linked sales order is missing or not approved.",
      409
    );
  }
}

// ========================================
// GET ALL INVOICES
// ========================================

router.get("/", async (req, res) => {
  try {
    const invoices = await SalesBilling.find(
      req.accessScope
    )
      .sort({ createdAt: -1 })
      .lean();

    // Strict organization-based return filtering

    const returnFilters = invoices.map(
      (invoice) => getReturnScope(invoice)
    );

    const returns = returnFilters.length
      ? await SalesReturn.find({
          $or: returnFilters,
        })
          .select(
            "invoiceId returnQuantity approvalStatus refundStatus refundAmount"
          )
          .lean()
      : [];

    // Group returns by invoice ID

    const returnMap = new Map();

    for (const item of returns) {
      const key = String(item.invoiceId);

      if (!returnMap.has(key)) {
        returnMap.set(key, []);
      }

      returnMap.get(key).push(item);
    }

    // Attach return details to invoices

    const enrichedInvoices = invoices.map(
      (invoice) => {
        const linkedReturns =
          returnMap.get(String(invoice._id)) ||
          [];

        return {
          ...invoice,

          ...calculateReturnSummary(
            invoice,
            linkedReturns
          ),
        };
      }
    );

    // ========================================
    // FINANCIAL SUMMARY
    // ========================================

    const summary = {
      totalInvoices: enrichedInvoices.length,

      totalInvoiceAmount: roundAmount(
        enrichedInvoices
          .filter(
            (invoice) =>
              invoice.status !== "Cancelled"
          )
          .reduce(
            (total, invoice) =>
              total + invoice.totalAmount,
            0
          )
      ),

      totalReceivedAmount: roundAmount(
        enrichedInvoices.reduce(
          (total, invoice) =>
            total + invoice.receivedAmount,
          0
        )
      ),

      totalRefundedAmount: roundAmount(
        enrichedInvoices.reduce(
          (total, invoice) =>
            total + invoice.refundedAmount,
          0
        )
      ),

      totalPendingRefundAmount: roundAmount(
        enrichedInvoices.reduce(
          (total, invoice) =>
            total + invoice.pendingRefundAmount,
          0
        )
      ),

      totalNetReceivedAmount: roundAmount(
        enrichedInvoices.reduce(
          (total, invoice) =>
            total + invoice.netReceivedAmount,
          0
        )
      ),
    };

    res.status(200).json({
      success: true,

      invoices: enrichedInvoices,

      summary,
    });

  } catch (error) {
    handleError(res, error);
  }
});

// ========================================
// GET ELIGIBLE SALES ORDERS
// ========================================

router.get(
  "/eligible-orders",
  async (req, res) => {
    try {
      const billedOrderIds =
        await SalesBilling.distinct(
          "orderId",
          req.organizationScope
        );

      const orders = await SalesOrder.find({
        ...req.accessScope,

        approvalStatus: "Approved",

        status: {
          $ne: "Cancelled",
        },

        _id: {
          $nin: billedOrderIds,
        },
      }).sort({ createdAt: -1 });

      res.status(200).json({
        success: true,

        orders,
      });

    } catch (error) {
      handleError(res, error);
    }
  }
);

// ========================================
// GET BILLING DETAILS FROM SALES ORDER
// ========================================

router.get(
  "/order/:orderId",
  async (req, res) => {
    try {
      if (
        !mongoose.isValidObjectId(
          req.params.orderId
        )
      ) {
        throw apiError(
          "Invalid sales order ID."
        );
      }

      const order = await SalesOrder.findOne({
        _id: req.params.orderId,

        ...req.accessScope,
      });

      validateOrderApproval(order);

      const existingInvoice =
        await SalesBilling.exists({
          orderId: order._id,

          ...req.organizationScope,
        });

      if (existingInvoice) {
        throw apiError(
          "Invoice already exists for this sales order.",
          409
        );
      }

      const quotation =
        await findLinkedQuotation(
          order,
          req.organizationId
        );

      const gst = getOrderGST(
        order,
        quotation
      );

      const amounts = calculateAmounts(
        order,
        gst
      );

      res.status(200).json({
        success: true,

        billingDetails: {
          orderId: order._id,

          quotationId: quotation
            ? quotation._id
            : null,

          customer: order.customer,

          company: order.company,

          product: order.product,

          quantity: order.quantity,

          price: order.price,

          approvalStatus: order.approvalStatus,

          gst,

          gstLocked: true,

          ...amounts,
        },
      });

    } catch (error) {
      handleError(res, error);
    }
  }
);

// ========================================
// GET SINGLE INVOICE
// ========================================

router.get("/:id", async (req, res) => {
  try {
    if (
      !mongoose.isValidObjectId(req.params.id)
    ) {
      throw apiError(
        "Invalid invoice ID."
      );
    }

    const invoice =
      await SalesBilling.findOne({
        _id: req.params.id,

        ...req.accessScope,
      });

    if (!invoice) {
      throw apiError(
        "Invoice not found.",
        404
      );
    }

    const enrichedInvoice =
      await enrichInvoice(invoice);

    res.status(200).json({
      success: true,

      invoice: enrichedInvoice,
    });

  } catch (error) {
    handleError(res, error);
  }
});

// ========================================
// CREATE INVOICE
// ========================================

router.post("/", async (req, res) => {
  let session;

  try {
    const {
      orderId,
      gst,
      date,
      dueDate,
      status = "Unpaid",
    } = req.body;

    // Validate Sales Order ID

    if (!mongoose.isValidObjectId(orderId)) {
      throw apiError(
        "Please select a valid sales order."
      );
    }

    // Validate Invoice Dates

    if (
      !isValidDate(date) ||
      !isValidDate(dueDate) ||
      dueDate < date
    ) {
      throw apiError(
        "Please enter valid invoice and due dates."
      );
    }

    // Validate Payment Status

    if (
      !["Paid", "Unpaid"].includes(status)
    ) {
      throw apiError(
        "Invalid invoice payment status."
      );
    }

    await SalesBilling.init();

    session = await mongoose.startSession();

    let invoice;

    await session.withTransaction(async () => {
      // Verify Sales Order Access

      const order = await SalesOrder.findOne({
        _id: orderId,

        ...req.accessScope,
      }).session(session);

      validateOrderApproval(order);

      // Prevent Duplicate Invoice

      const existingInvoice =
        await SalesBilling.findOne({
          orderId,

          ...req.organizationScope,
        }).session(session);

      if (existingInvoice) {
        throw apiError(
          "Invoice already exists for this sales order.",
          409
        );
      }

      // Verify Linked Quotation

      const quotation =
        await findLinkedQuotation(
          order,
          req.organizationId,
          session
        );

      // Get Approved GST

      const finalGST = getOrderGST(
        order,
        quotation
      );

      if (
        gst !== undefined &&
        Number(gst) !== finalGST
      ) {
        throw apiError(
          "Invoice GST must match the approved sales order."
        );
      }

      // Create Invoice

      const invoices =
        await SalesBilling.create(
          [
            {
              orderId: order._id,

              quotationId: quotation
                ? quotation._id
                : null,

              customer: order.customer,

              company: order.company,

              product: order.product,

              quantity: order.quantity,

              price: order.price,

              gst: finalGST,

              gstLocked: true,

              date,

              dueDate,

              status,

              organizationId:
                req.organizationId,

              createdBy: req.ownerId,
            },
          ],
          { session }
        );

      invoice = invoices[0];

      // Synchronize Sales Order Payment

      await syncOrderPayment(
        invoice,
        session
      );
    });

    res.status(201).json({
      success: true,

      message: "Invoice created successfully",

      invoice: {
        ...invoice.toObject(),

        ...calculateReturnSummary(
          invoice,
          []
        ),
      },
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
// UPDATE INVOICE
// ========================================

router.put("/:id", async (req, res) => {
  let session;

  try {
    if (
      !mongoose.isValidObjectId(req.params.id)
    ) {
      throw apiError(
        "Invalid invoice ID."
      );
    }

    const {
      gst,
      date,
      dueDate,
      status,
    } = req.body;

    // Validate Invoice Dates

    if (
      !isValidDate(date) ||
      !isValidDate(dueDate) ||
      dueDate < date
    ) {
      throw apiError(
        "Please enter valid invoice and due dates."
      );
    }

    // Validate Payment Status

    if (
      status !== undefined &&
      !["Paid", "Unpaid"].includes(status)
    ) {
      throw apiError(
        "Invalid invoice payment status."
      );
    }

    session = await mongoose.startSession();

    let updatedInvoice;

    await session.withTransaction(async () => {
      // Verify Invoice Access

      const invoice =
        await SalesBilling.findOne({
          _id: req.params.id,

          ...req.accessScope,
        }).session(session);

      if (invoice?.installments?.length) throw apiError("Use the order billing workflow.",409);
      if (!invoice) {
        throw apiError(
          "Invoice not found.",
          404
        );
      }

      // Verify Linked Sales Order

      const order = await SalesOrder.findOne({
        _id: invoice.orderId,

        ...req.organizationScope,
      }).session(session);

      if (!order) {
        throw apiError(
          "Linked sales order not found.",
          404
        );
      }

      validateOrderApproval(order);

      // Protect Cancelled Invoices

      if (invoice.status === "Cancelled") {
        throw apiError(
          "Cancelled invoices cannot be edited."
        );
      }

      // ========================================
      // GST PROTECTION
      // ========================================

      if (
        gst !== undefined &&
        Number(gst) !== Number(invoice.gst)
      ) {
        throw apiError(
          "GST is locked and cannot be modified."
        );
      }

      // ========================================
      // PROTECT ORIGINAL INVOICE DETAILS
      // ========================================

      const protectedFields = [
        "orderId",
        "quotationId",
        "customer",
        "company",
        "product",
        "quantity",
        "price",
        "organizationId",
        "createdBy",
      ];

      for (const field of protectedFields) {
        if (
          req.body[field] !== undefined &&
          String(req.body[field]) !==
            String(invoice[field])
        ) {
          throw apiError(
            `${field} is locked and cannot be modified.`
          );
        }
      }

      // ========================================
      // CHECK LINKED SALES RETURNS
      // ========================================

      const linkedReturns =
        await getLinkedReturns(
          invoice,
          session
        );

      const returnSummary =
        calculateReturnSummary(
          invoice,
          linkedReturns
        );

      // ========================================
      // PAYMENT STATUS PROTECTION
      // ========================================

      if (
        returnSummary.paymentLocked &&
        status !== undefined &&
        status !== invoice.status
      ) {
        throw apiError(
          "Payment status cannot be changed because this invoice has a pending or approved sales return.",
          409
        );
      }

      // ========================================
      // INVOICE DATE PROTECTION
      // ========================================

      if (
        returnSummary.hasReturns &&
        date !== invoice.date
      ) {
        throw apiError(
          "Invoice date cannot be changed after a sales return has been created.",
          409
        );
      }

      // ========================================
      // UPDATE ALLOWED INVOICE FIELDS
      // ========================================

      invoice.gstLocked = true;

      invoice.date = date;

      invoice.dueDate = dueDate;

      if (status !== undefined) {
        invoice.status = status;
      }

      await invoice.save({
        session,
      });

      // Synchronize Sales Order Payment

      await syncOrderPayment(
        invoice,
        session
      );

      // Return Updated Invoice Details

      updatedInvoice = {
        ...invoice.toObject(),

        ...calculateReturnSummary(
          invoice,
          linkedReturns
        ),
      };
    });

    res.status(200).json({
      success: true,

      message: "Invoice updated successfully",

      invoice: updatedInvoice,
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
// DELETE INVOICE
// ========================================

router.delete("/:id", async (req, res) => {
  let session;

  try {
    if (
      !mongoose.isValidObjectId(req.params.id)
    ) {
      throw apiError(
        "Invalid invoice ID."
      );
    }

    session = await mongoose.startSession();

    await session.withTransaction(async () => {
      // Verify Invoice Access

      const invoice =
        await SalesBilling.findOne({
          _id: req.params.id,

          ...req.accessScope,
        }).session(session);

      if (invoice?.installments?.length) throw apiError("Use the order billing workflow.",409);
      if (!invoice) {
        throw apiError(
          "Invoice not found.",
          404
        );
      }

      // ========================================
      // PROTECT INVOICES LINKED TO RETURNS
      // ========================================

      const linkedReturn =
        await SalesReturn.exists(
          getReturnScope(invoice)
        ).session(session);

      if (linkedReturn) {
        throw apiError(
          "This invoice cannot be deleted because it has linked sales return records.",
          409
        );
      }

      // ========================================
      // PROTECT PAID INVOICES
      // ========================================

      if (invoice.status === "Paid") {
        throw apiError(
          "Paid invoices cannot be deleted."
        );
      }

      // ========================================
      // RESET SALES ORDER PAYMENT
      // ========================================

      const order =
        await SalesOrder.findOneAndUpdate(
          {
            _id: invoice.orderId,

            ...req.organizationScope,
          },
          {
            $set: {
              payment: "Unpaid",
            },
          },
          {
            returnDocument: "after",

            runValidators: true,

            session,
          }
        );

      if (!order) {
        throw apiError(
          "Linked sales order not found.",
          404
        );
      }

      // ========================================
      // DELETE INVOICE
      // ========================================

      const deletedInvoice =
        await SalesBilling.deleteOne(
          {
            _id: invoice._id,

            ...req.accessScope,
          },
          { session }
        );

      if (
        deletedInvoice.deletedCount !== 1
      ) {
        throw apiError(
          "Invoice has changed. Please refresh.",
          409
        );
      }
    });

    res.status(200).json({
      success: true,

      message: "Invoice deleted successfully",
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
