const express = require("express");
const mongoose = require("mongoose");

const SalesOrder = require("../models/SalesOrder");
const SalesBilling = require("../models/SalesBilling");
const Lead = require("../models/Lead");

const authMiddleware = require("../middleware/authMiddleware");
const requireRole = require("../middleware/roleMiddleware");

const router = express.Router();

router.use(authMiddleware);
router.use(requireRole("Admin", "Employee"));

// Identify logged-in user and organization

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

  next();
});

// Organization-based access filter

require("./orderLedger")(router, getAccessFilter);
require("./recordTools").register(router,SalesOrder,getAccessFilter);
require("./orderFulfillment")(router,SalesOrder,getAccessFilter);

function getAccessFilter(req) {
  const filter = {
    organizationId: req.organizationId,
  };

  if (req.user.role !== "Admin") {
    filter.createdBy = req.ownerId;
  }

  return filter;
}

// Populate approval history user details

async function populateOrderUsers(orders, req) {
  return SalesOrder.populate(orders, [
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

// Approval permission middleware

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
    message: "Invalid approval status",
  });
}

// Allowed order fields

function getOrderData(body) {
  const fields = [
    "customer",
    "company",
    "product",
    "quantity",
    "price",
    "gst",
    "date",
    "status",
    "payment",
  ];

  const data = {};

  fields.forEach((field) => {
    if (body[field] !== undefined) {
      data[field] = body[field];
    }
  });

  return data;
}

// Error handling

async function lineData(req) {
  const {price,cents} = require("../services/pricing");
  const items = await require("../services/salesItems")(req.body.items,req);
  const gst = Number(req.body.gst ?? 18);
  const freight = cents(req.body.freight ?? 0)/100;
  const freightGST = Number(req.body.freightGST ?? gst);
  const {lines,...totals} = price(items,gst,freight,freightGST);
  return {...totals,freight,freightGST,gst,items:items.map((i,k)=>({...i,...lines[k]})),
    product:items.map(i=>i.product).join(", "),quantity:items.reduce((n,i)=>n+i.quantity,0),price:items[0].price};
}

function handleError(res, error) {
  if (error.statusCode === 400) return res.status(400).json({message:error.message});
  if (error.code === 11000) {
    return res.status(409).json({
      success: false,
      message:
        "This lead or quotation has already been converted into a sales order.",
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

// Handle existing orders without approval fields

async function normalizeLegacyOrders(req) {
  const accessFilter = getAccessFilter(req);

  await SalesOrder.updateMany(
    {
      ...accessFilter,
      approvalStatus: { $exists: false },
      $or: [
        { payment: { $in: ["Paid", "Partial"] } },
        {
          status: {
            $in: ["Processing", "Completed"],
          },
        },
      ],
    },
    {
      $set: {
        approvalStatus: "Approved",
      },
    }
  );

  const legacyOrders = await SalesOrder.find({
    ...accessFilter,
    approvalStatus: { $exists: false },
  })
    .select("_id")
    .lean();

  const legacyOrderIds = legacyOrders.map(
    (order) => order._id
  );

  if (legacyOrderIds.length > 0) {
    const billedOrders = await SalesBilling.distinct(
      "orderId",
      {
        orderId: { $in: legacyOrderIds },
      }
    );

    await SalesOrder.updateMany(
      {
        ...accessFilter,
        _id: { $in: billedOrders },
        approvalStatus: { $exists: false },
      },
      {
        $set: {
          approvalStatus: "Approved",
        },
      }
    );
  }

  await SalesOrder.updateMany(
    {
      ...accessFilter,
      approvalStatus: { $exists: false },
    },
    {
      $set: {
        approvalStatus: "Pending Approval",
      },
    }
  );
}

// ========================================
// GET ALL SALES ORDERS
// ========================================

router.get("/", async (req, res) => {
  try {
    await normalizeLegacyOrders(req);

    const orders = await SalesOrder.find(
      getAccessFilter(req)
    ).sort({ createdAt: -1 });

    // Populate approval history employee names

    await populateOrderUsers(orders, req);

    res.status(200).json({
      success: true,
      orders,
    });
  } catch (error) {
    handleError(res, error);
  }
});

// ========================================
// GET CONVERTED LEADS
// ========================================

router.get("/converted-leads", async (req, res) => {
  try {
    const accessibleLeads = await Lead.find(
      getAccessFilter(req)
    )
      .select("_id")
      .lean();

    const leadIds = accessibleLeads.map(
      (lead) => lead._id
    );

    const convertedLeadIds =
      await SalesOrder.distinct("leadId", {
        organizationId: req.organizationId,
        leadId: { $in: leadIds },
      });

    res.status(200).json({
      success: true,
      convertedLeadIds: convertedLeadIds.map(
        (id) => id.toString()
      ),
    });
  } catch (error) {
    handleError(res, error);
  }
});

// ========================================
// GET SINGLE SALES ORDER
// ========================================

router.get("/:id", async (req, res) => {
  try {
    await normalizeLegacyOrders(req);

    const order = await SalesOrder.findOne({
      _id: req.params.id,
      ...getAccessFilter(req),
    });

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Sales order not found",
      });
    }

    // Populate approval history employee names

    await populateOrderUsers(order, req);

    const billing = await SalesBilling.findOne({organizationId:req.organizationId, orderId:order._id})
      .select("installments status totalAmount").lean();
    const returns = billing?.installments?.length ? await require("../models/SalesReturn").find({
      organizationId:req.organizationId,invoiceId:billing._id
    }).select("items installmentId approvalStatus refundAmount refundStatus").lean() : [];
    res.status(200).json({
      success: true,
      order: {...order.toObject(),billing,returns},
    });
  } catch (error) {
    handleError(res, error);
  }
});

// ========================================
// CREATE SALES ORDER
// ========================================

router.post("/", async (req, res) => {
  try {
    const orderData = getOrderData(req.body);

    if (req.body.items !== undefined) Object.assign(orderData,await lineData(req));
    let leadId = null;

    if(req.body.customerId){
      if(req.body.leadId)return res.status(400).json({message:"Choose a customer or lead"});
      const customer=await require("../services/customerHistory").activeCustomer(getAccessFilter(req),req.body.customerId);
      Object.assign(orderData,{customerId:customer._id,customer:customer.name,company:customer.company});
    }
    if (req.body.leadId) {
      if (
        !mongoose.isValidObjectId(req.body.leadId)
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid lead ID",
        });
      }

      const lead = await Lead.findOne({
        _id: req.body.leadId,
        ...getAccessFilter(req),
      });

      if (!lead) {
        return res.status(404).json({
          success: false,
          message: "Lead not found",
        });
      }

      if(!lead.active || lead.leadType!=="Sales")return res.status(400).json({message:"Choose an active sales lead"});
      if(await require("../models/Quotation").exists({leadId:lead._id,organizationId:req.organizationId,status:{$ne:"Cancelled"}}))
        return res.status(409).json({message:"Convert the linked quotation instead"});
      if (lead.status !== "Won") {
        return res.status(400).json({
          success: false,
          message:
            "Only Won leads can be converted into sales orders.",
        });
      }

      const existingOrder = await SalesOrder.findOne({
        leadId: lead._id,
        organizationId: req.organizationId,
      });

      if (existingOrder) {
        return res.status(409).json({
          success: false,
          message:
            "This lead has already been converted into a sales order.",
        });
      }

      leadId = lead._id;

      if(lead.customerId){
        const customer=await require("../services/customerHistory").activeCustomer(getAccessFilter(req),String(lead.customerId));
        orderData.customerId=customer._id;
        orderData.company=customer.company;
      }
      orderData.customer = lead.name;
      orderData.company =
        (lead.customerId?orderData.company:lead.company) || "Individual";
    }

    const order = await SalesOrder.create({
      ...orderData,

      leadId,

      status: "Pending",

      payment: "Unpaid",

      approvalStatus: "Pending Approval",

      approvalHistory: [
        {
          action: "Pending Approval",
          performedBy: req.ownerId,
          reason: "Sales order created",
          date: new Date(),
        },
      ],

      organizationId: req.organizationId,

      createdBy: req.ownerId,
    });

    // Populate creator name in approval history

    await populateOrderUsers(order, req);

    res.status(201).json({
      success: true,
      message:
        "Sales order created and submitted for approval",
      order,
    });
  } catch (error) {
    handleError(res, error);
  }
});

// ========================================
// APPROVE / REJECT / RESUBMIT SALES ORDER
// ========================================

router.patch(
  "/:id/approval",
  checkApprovalPermission,
  async (req, res) => {
    try {
      await normalizeLegacyOrders(req);

      const { approvalStatus, reason } = req.body;

      const order = await SalesOrder.findOne({
        _id: req.params.id,
        ...getAccessFilter(req),
      });

      if (!order) {
        return res.status(404).json({
          success: false,
          message: "Sales order not found",
        });
      }

      if (order.status !== "Pending") {
        return res.status(400).json({
          success: false,
          message:
            "Only pending sales orders can change approval status",
        });
      }

      const transitions = {
        "Pending Approval": ["Approved", "Rejected"],
        Approved: [],
        Rejected: ["Pending Approval"],
      };

      if (
        !transitions[order.approvalStatus]?.includes(
          approvalStatus
        )
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid approval status transition",
        });
      }

      const rejectionReason =
        typeof reason === "string"
          ? reason.trim()
          : "";

      if (
        approvalStatus === "Rejected" &&
        !rejectionReason
      ) {
        return res.status(400).json({
          success: false,
          message: "Rejection reason is required",
        });
      }

      // Check linked invoice regardless of its creator

      const existingInvoice = await SalesBilling.exists({
        orderId: order._id,
      });

      if (
        existingInvoice ||
        order.payment !== "Unpaid"
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Approval cannot be changed for an already billed or paid order",
        });
      }

      const now = new Date();

      const updates = {
        approvalStatus,
      };

      let historyReason = "";

      // Approve Order

      if (approvalStatus === "Approved") {
        updates.approvedBy = req.ownerId;
        updates.approvedAt = now;

        updates.rejectedBy = null;
        updates.rejectedAt = null;
        updates.rejectionReason = "";

        historyReason = "Sales order approved";
      }

      // Reject Order

      if (approvalStatus === "Rejected") {
        updates.rejectedBy = req.ownerId;
        updates.rejectedAt = now;
        updates.rejectionReason = rejectionReason;

        updates.approvedBy = null;
        updates.approvedAt = null;

        historyReason = rejectionReason;
      }

      // Resubmit Order

      if (approvalStatus === "Pending Approval") {
        updates.approvedBy = null;
        updates.approvedAt = null;

        updates.rejectedBy = null;
        updates.rejectedAt = null;
        updates.rejectionReason = "";

        historyReason =
          "Sales order resubmitted for approval";
      }

      const updatedOrder =
        await SalesOrder.findOneAndUpdate(
          {
            _id: order._id,
            ...getAccessFilter(req),
            approvalStatus: order.approvalStatus,
            status: "Pending",
            payment: "Unpaid",
            updatedAt: order.updatedAt,
          },
          {
            $set: updates,

            $push: {
              approvalHistory: {
                action: approvalStatus,
                performedBy: req.ownerId,
                reason: historyReason,
                date: now,
              },
            },
          },
          {
            returnDocument: "after",
            runValidators: true,
          }
        );

      if (!updatedOrder) {
        return res.status(409).json({
          success: false,
          message:
            "Order was modified. Please refresh and try again.",
        });
      }

      // Populate updated approval history

      await populateOrderUsers(updatedOrder, req);

      res.status(200).json({
        success: true,
        message:
          approvalStatus === "Pending Approval"
            ? "Sales order resubmitted successfully"
            : `Sales order ${approvalStatus.toLowerCase()} successfully`,
        order: updatedOrder,
      });
    } catch (error) {
      handleError(res, error);
    }
  }
);

// ========================================
// UPDATE SALES ORDER
// ========================================

router.put("/:id", async (req, res) => {
  try {
    await normalizeLegacyOrders(req);

    const order = await SalesOrder.findOne({
      _id: req.params.id,
      ...getAccessFilter(req),
    });

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Sales order not found",
      });
    }

    const orderData = getOrderData(req.body);

    const nextStatus =
      orderData.status !== undefined
        ? orderData.status
        : order.status;

    const nextPayment =
      orderData.payment !== undefined
        ? orderData.payment
        : order.payment;

    if (nextStatus === "Cancelled" || order.status === "Cancelled" ||
        order.cancellation?.state === "Requested" ||
        (order.items?.length && nextPayment !== order.payment)) {
      return res.status(409).json({message:"Use the order cancellation or billing workflow."});
    }

    if (
      ![
        "Pending",
        "Processing",
        "Completed",
        "Cancelled",
      ].includes(nextStatus)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid order status",
      });
    }

    if (
      !["Unpaid", "Partial", "Paid"].includes(
        nextPayment
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid payment status",
      });
    }

    // Approval required before processing

    if (
      order.approvalStatus !== "Approved" &&
      ["Processing", "Completed"].includes(nextStatus)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Sales order must be approved before processing or completion",
      });
    }

    if (
      order.approvalStatus !== "Approved" &&
      nextPayment !== "Unpaid"
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Sales order must be approved before payment",
      });
    }

    const protectedFields = [
      "customer",
      "company",
      "product",
      "quantity",
      "price",
      "gst",
    ];

    const invoice = await SalesBilling.exists({
      orderId: order._id,
    });

    const changedProtectedFields =
      protectedFields.some(
        (field) =>
          orderData[field] !== undefined &&
          String(orderData[field]) !==
            String(order[field])
      );

    // Protect approved, billed and quotation orders

    if (
      changedProtectedFields &&
      (
        order.quotationId ||
        invoice ||
        order.approvalStatus === "Approved"
      )
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Customer, product, quantity, price and GST cannot be changed for approved, billed or quotation-linked orders",
      });
    }

    if (req.body.items !== undefined) {
      if (order.quotationId || invoice || order.approvalStatus === "Approved")
        return res.status(409).json({message:"Approved or linked order lines are locked"});
      Object.assign(orderData,await lineData(req));
    } else if (order.items?.length && changedProtectedFields) {
      return res.status(409).json({message:"Edit products using order lines"});
    }

    // Preserve linked lead customer details

    if (order.leadId || order.customerId) {
      delete orderData.customer;
      delete orderData.company;
    }

    // Payment must match linked invoice

    if (
      invoice &&
      orderData.payment !== undefined &&
      orderData.payment !== order.payment
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Please update payment status from Sales Billing",
      });
    }

    // Prevent cancellation of billed orders

    if (
      invoice &&
      nextStatus === "Cancelled" &&
      order.status !== "Cancelled"
    ) {
      return res.status(400).json({
        success: false,
        message:
          "A sales order with a linked invoice cannot be cancelled",
      });
    }

    const updatedOrder =
      await SalesOrder.findOneAndUpdate(
        {
          _id: order._id,
          ...getAccessFilter(req),
          updatedAt: order.updatedAt,
          approvalStatus: order.approvalStatus,
        },
        {
          $set: orderData,
        },
        {
          returnDocument: "after",
          runValidators: true,
        }
      );

    if (!updatedOrder) {
      return res.status(409).json({
        success: false,
        message:
          "Order was modified. Please refresh and try again.",
      });
    }

    // Preserve populated names after order update

    await populateOrderUsers(updatedOrder, req);

    res.status(200).json({
      success: true,
      message: "Sales order updated successfully",
      order: updatedOrder,
    });
  } catch (error) {
    handleError(res, error);
  }
});

// ========================================
// DELETE SALES ORDER
// ========================================

router.delete("/:id", async (req, res) => {
  try {
    await normalizeLegacyOrders(req);

    const order = await SalesOrder.findOne({
      _id: req.params.id,
      ...getAccessFilter(req),
    });

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Sales order not found",
      });
    }

    const invoice = await SalesBilling.exists({
      orderId: order._id,
    });

    if (invoice) {
      return res.status(400).json({
        success: false,
        message:
          "Cannot delete a sales order with a linked invoice",
      });
    }

    if (order.quotationId) {
      return res.status(400).json({
        success: false,
        message:
          "Cannot delete a quotation-linked sales order",
      });
    }

    if (
      order.approvalStatus === "Approved" ||
      order.payment !== "Unpaid" ||
      ["Processing", "Completed"].includes(order.status)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Approved, paid or processed orders cannot be deleted",
      });
    }

    const deletedOrder =
      await SalesOrder.findOneAndDelete({
        _id: order._id,
        ...getAccessFilter(req),
        updatedAt: order.updatedAt,
      });

    if (!deletedOrder) {
      return res.status(409).json({
        success: false,
        message:
          "Order was modified. Please refresh and try again.",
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
