const express = require("express");
const mongoose = require("mongoose");

const Lead = require("../models/Lead");
const SalesOrder = require("../models/SalesOrder");
const SalesBilling = require("../models/SalesBilling");
const SalesReturn = require("../models/SalesReturn");
const RentalOrder = require("../models/RentalOrder");
const RentalMovement = require("../models/RentalMovement");
const Contact = require("../models/Contact");
const ServiceTicket = require("../models/ServiceTicket");
const Quotation = require("../models/Quotation");
const Proforma = require("../models/Proforma");

const authMiddleware = require("../middleware/authMiddleware");
const requireRole = require("../middleware/roleMiddleware");

const {
  invoiceAmounts,
  received,
} = require("../services/pricing");

const {
  getDateRange,
  buildLeadAnalytics,
  filterByDate,
  groupRecords,
} = require("../services/dashboardAnalytics");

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
  req.isAdmin = req.user.role === "Admin";

  req.accessScope = {
    organizationId,
    ...(req.isAdmin ? {} : { createdBy: userId }),
  };

  next();
});

// ========================================
// CURRENCY CALCULATION
// ========================================

function roundAmount(value) {
  return Number(Number(value).toFixed(2));
}

function calculateInvoiceAmount(invoice) {
  if (invoice.installments?.length) {
    return invoiceAmounts(invoice);
  }

  const subtotal = roundAmount(
    Number(invoice.quantity || 0) *
      Number(invoice.price || 0)
  );

  const gstAmount = roundAmount(
    (subtotal * Number(invoice.gst ?? 18)) / 100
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
// GET DASHBOARD DATA
// ========================================

router.get("/", async (req, res) => {
  try {
    const userFilter = req.accessScope;

    const dateRange = getDateRange(req.query);

    // ========================================
    // FETCH ALL MODULE DATA
    // ========================================

    const [
      leads,
      salesOrders,
      salesBilling,
      salesReturns,
      rentalOrders,
      rentalMovements,
      contacts,
      serviceTickets,
      quotations,
      proformas,
    ] = await Promise.all([
      Lead.find(userFilter)
        .sort({ createdAt: -1 })
        .lean(),

      SalesOrder.find(userFilter)
        .sort({ createdAt: -1 })
        .lean(),

      SalesBilling.find(userFilter)
        .sort({ createdAt: -1 })
        .lean(),

      SalesReturn.find(userFilter)
        .sort({ createdAt: -1 })
        .lean(),

      RentalOrder.find(userFilter)
        .sort({ createdAt: -1 })
        .lean(),

      RentalMovement.find(userFilter)
        .sort({ createdAt: -1 })
        .lean(),

      Contact.find(userFilter)
        .sort({ createdAt: -1 })
        .lean(),

      ServiceTicket.find(userFilter)
        .sort({ createdAt: -1 })
        .lean(),

      Quotation.find(userFilter)
        .select("status quotationType createdAt")
        .lean(),

      Proforma.find(userFilter)
        .select("status createdAt")
        .lean(),
    ]);

    // ========================================
    // NEW CRM LEAD ANALYTICS
    // ========================================

    const analytics = buildLeadAnalytics(
      leads,
      dateRange
    );

    // ========================================
    // QUOTATION ANALYTICS
    // ========================================

    const filteredQuotations = filterByDate(
      quotations,
      dateRange
    );

    analytics.quotations = {
      total: filteredQuotations.length,

      sales: filteredQuotations.filter(
        (quotation) =>
          String(quotation.quotationType || "")
            .toLowerCase() === "sales"
      ).length,

      rental: filteredQuotations.filter(
        (quotation) =>
          String(quotation.quotationType || "")
            .toLowerCase() === "rental"
      ).length,

      byStatus: groupRecords(
        filteredQuotations,
        "status",
        "Unknown"
      ),
    };

    // ========================================
    // PROFORMA ANALYTICS
    // ========================================

    const filteredProformas = filterByDate(
      proformas,
      dateRange
    );

    analytics.proformas = {
      total: filteredProformas.length,

      byStatus: groupRecords(
        filteredProformas,
        "status",
        "Unknown"
      ),
    };

    // ========================================
    // FETCH RETURNS LINKED TO VISIBLE INVOICES
    // ========================================

    const invoiceIds = salesBilling.map(
      (invoice) => invoice._id
    );

    const linkedInvoiceReturns =
      invoiceIds.length > 0
        ? await SalesReturn.find({
            organizationId: req.organizationId,
            invoiceId: { $in: invoiceIds },
          })
            .select(
              "invoiceId approvalStatus refundStatus refundAmount returnQuantity"
            )
            .lean()
        : [];

    // ========================================
    // EXISTING ALL-TIME LEAD METRICS
    // ========================================

    const wonLeads = leads.filter(
      (lead) => lead.status === "Won"
    );

    const lostLeads = leads.filter(
      (lead) => lead.status === "Lost"
    );

    const wonValue = roundAmount(
      wonLeads.reduce(
        (total, lead) =>
          total + (Number(lead.value) || 0),
        0
      )
    );

    const lostValue = roundAmount(
      lostLeads.reduce(
        (total, lead) =>
          total + (Number(lead.value) || 0),
        0
      )
    );

    const conversionRate =
      leads.length > 0
        ? Number(
            (
              (wonLeads.length / leads.length) *
              100
            ).toFixed(2)
          )
        : 0;

    // ========================================
    // SALES ORDER APPROVAL METRICS
    // ========================================

    const approvedSalesOrders = salesOrders.filter(
      (order) =>
        order.approvalStatus === "Approved"
    );

    const pendingSalesOrders = salesOrders.filter(
      (order) =>
        order.approvalStatus === "Pending Approval"
    );

    const rejectedSalesOrders = salesOrders.filter(
      (order) =>
        order.approvalStatus === "Rejected"
    );

    // ========================================
    // SALES BILLING METRICS
    // ========================================

    const activeInvoices = salesBilling.filter(
      (invoice) => invoice.status !== "Cancelled"
    );

    const paidInvoices = salesBilling.filter(
      (invoice) => invoice.status === "Paid"
    );

    const unpaidInvoices = salesBilling.filter(
      (invoice) => invoice.status === "Unpaid"
    );

    // Only explicit rental invoices establish amounts due. A security deposit
    // or a proforma is not a receipt against an invoice.
    let rentalBilled = 0;
    let rentalReceived = 0;
    for (const order of rentalOrders) {
      if (order.status === "Cancelled") continue;
      for (const invoice of order.invoices || []) {
        const amount = Math.round(Number(invoice?.amount) * 100);
        if (!Number.isSafeInteger(amount) || amount <= 0) continue;
        rentalBilled += amount;
        if (invoice.reference) rentalReceived += amount;
      }
    }

    const totalInvoiceAmount = roundAmount(
      activeInvoices.reduce(
        (total, invoice) =>
          total +
          calculateInvoiceAmount(invoice).totalAmount,
        0
      )
    );

    const totalReceivedAmount = roundAmount(
      activeInvoices.reduce(
        (total, invoice) =>
          total +
          received(
            invoice,
            calculateInvoiceAmount(invoice).totalAmount
          ),
        0
      )
    );

    const totalPendingPaymentAmount = roundAmount(
      totalInvoiceAmount - totalReceivedAmount
    );

    // ========================================
    // SALES RETURN METRICS
    // ========================================

    const pendingReturns = salesReturns.filter(
      (item) =>
        item.approvalStatus === "Pending Approval"
    );

    const approvedReturns = salesReturns.filter(
      (item) =>
        item.approvalStatus === "Approved"
    );

    const rejectedReturns = salesReturns.filter(
      (item) =>
        item.approvalStatus === "Rejected"
    );

    const completedRefunds = approvedReturns.filter(
      (item) => item.refundStatus === "Refunded"
    );

    const pendingRefunds = approvedReturns.filter(
      (item) => item.refundStatus === "Pending"
    );

    // ========================================
    // INVOICE-LINKED REFUND CALCULATIONS
    // ========================================

    const linkedCompletedRefunds =
      linkedInvoiceReturns.filter(
        (item) =>
          item.approvalStatus === "Approved" &&
          item.refundStatus === "Refunded"
      );

    const linkedPendingRefunds =
      linkedInvoiceReturns.filter(
        (item) =>
          item.approvalStatus === "Approved" &&
          item.refundStatus === "Pending"
      );

    const totalRefundedAmount = roundAmount(
      linkedCompletedRefunds.reduce(
        (total, item) =>
          total + Number(item.refundAmount || 0),
        0
      )
    );

    const totalPendingRefundAmount = roundAmount(
      linkedPendingRefunds.reduce(
        (total, item) =>
          total + Number(item.refundAmount || 0),
        0
      )
    );

    const totalNetReceivedAmount = roundAmount(
      totalReceivedAmount - totalRefundedAmount
    );

    const projectedNetReceivedAmount = roundAmount(
      totalNetReceivedAmount -
        totalPendingRefundAmount
    );

    const totalReturnedQuantity =
      approvedReturns.reduce(
        (total, item) =>
          total + Number(item.returnQuantity || 0),
        0
      );

    // ========================================
    // INVOICE-WISE RETURN SUMMARY
    // ========================================

    const returnMap = new Map();

    for (const item of linkedInvoiceReturns) {
      const key = String(item.invoiceId);

      if (!returnMap.has(key)) {
        returnMap.set(key, []);
      }

      returnMap.get(key).push(item);
    }

    const enrichedSalesBilling = salesBilling.map(
      (invoice) => {
        const linkedReturns =
          returnMap.get(String(invoice._id)) || [];

        const approved = linkedReturns.filter(
          (item) =>
            item.approvalStatus === "Approved"
        );

        const pending = linkedReturns.filter(
          (item) =>
            item.approvalStatus === "Pending Approval"
        );

        const refunded = approved.filter(
          (item) =>
            item.refundStatus === "Refunded"
        );

        const awaitingRefund = approved.filter(
          (item) =>
            item.refundStatus === "Pending"
        );

        const amounts =
          calculateInvoiceAmount(invoice);

        const refundedAmount = roundAmount(
          refunded.reduce(
            (total, item) =>
              total + Number(item.refundAmount || 0),
            0
          )
        );

        const pendingRefundAmount = roundAmount(
          awaitingRefund.reduce(
            (total, item) =>
              total + Number(item.refundAmount || 0),
            0
          )
        );

        const receivedAmount = received(
          invoice,
          amounts.totalAmount
        );

        const netReceivedAmount = roundAmount(
          receivedAmount - refundedAmount
        );

        const returnedQuantity = approved.reduce(
          (total, item) =>
            total + Number(item.returnQuantity || 0),
          0
        );

        const pendingReturnQuantity = pending.reduce(
          (total, item) =>
            total + Number(item.returnQuantity || 0),
          0
        );

        const availableReturnQuantity = Math.max(
          0,
          Number(invoice.quantity) -
            returnedQuantity -
            pendingReturnQuantity
        );

        let returnStatus = "No Return";

        if (returnedQuantity >= invoice.quantity) {
          returnStatus = "Fully Returned";
        } else if (returnedQuantity > 0) {
          returnStatus = "Partially Returned";
        } else if (pending.length > 0) {
          returnStatus = "Return Pending";
        } else if (linkedReturns.length > 0) {
          returnStatus = "Return Rejected";
        }

        let refundStatus = "No Refund";

        if (
          refunded.length > 0 &&
          refundedAmount >= amounts.totalAmount
        ) {
          refundStatus = "Fully Refunded";
        } else if (refunded.length > 0) {
          refundStatus = "Partially Refunded";
        } else if (awaitingRefund.length > 0) {
          refundStatus = "Refund Pending";
        }

        return {
          ...invoice,
          ...amounts,

          hasReturns: linkedReturns.length > 0,

          totalReturns: linkedReturns.length,

          approvedReturns: approved.length,

          pendingReturns: pending.length,

          returnedQuantity,

          pendingReturnQuantity,

          availableReturnQuantity,

          receivedAmount,

          refundedAmount,

          pendingRefundAmount,

          netReceivedAmount,

          returnStatus,

          refundStatus,

          paymentLocked:
            approved.length > 0 ||
            pending.length > 0,

          deleteLocked:
            invoice.status === "Paid" ||
            linkedReturns.length > 0,
        };
      }
    );

    // ========================================
    // DASHBOARD SUMMARY
    // ========================================

    const summary = {
      // Lead Summary

      totalLeads: leads.length,

      wonLeads: wonLeads.length,

      lostLeads: lostLeads.length,

      wonValue,

      lostValue,

      conversionRate,

      activeLeads: leads.filter(
        (lead) => lead.active !== false
      ).length,

      inactiveLeads: leads.filter(
        (lead) => lead.active === false
      ).length,

      // Sales Order Summary

      totalSalesOrders: salesOrders.length,

      approvedSalesOrders:
        approvedSalesOrders.length,

      pendingSalesOrders:
        pendingSalesOrders.length,

      rejectedSalesOrders:
        rejectedSalesOrders.length,

      // Sales Billing Summary

      totalInvoices: salesBilling.length,

      paidInvoices: paidInvoices.length,

      unpaidInvoices: unpaidInvoices.length,

      totalInvoiceAmount,

      totalReceivedAmount,

      totalPendingPaymentAmount,

      // Sales Return Summary

      totalSalesReturns: salesReturns.length,

      pendingReturns: pendingReturns.length,

      approvedReturns: approvedReturns.length,

      rejectedReturns: rejectedReturns.length,

      totalReturnedQuantity,

      // Refund Summary

      completedRefunds: completedRefunds.length,

      pendingRefunds: pendingRefunds.length,

      totalRefundedAmount,

      totalPendingRefundAmount,

      totalNetReceivedAmount,

      projectedNetReceivedAmount,

      // Rental Summary

      totalRentalOrders: rentalOrders.length,
      rentalBilledAmount: rentalBilled / 100,
      rentalReceivedAmount: rentalReceived / 100,
      rentalOutstandingAmount: (rentalBilled - rentalReceived) / 100,

      totalRentalMovements:
        rentalMovements.length,

      // Quotation Summary

      totalQuotations: quotations.length,

      totalSalesQuotations: quotations.filter(
        (quotation) =>
          String(quotation.quotationType || "")
            .toLowerCase() === "sales"
      ).length,

      totalRentalQuotations: quotations.filter(
        (quotation) =>
          String(quotation.quotationType || "")
            .toLowerCase() === "rental"
      ).length,

      // Proforma Summary

      totalProformas: proformas.length,

      // Contact Summary

      totalContacts: contacts.length,

      activeContacts: contacts.filter(
        (contact) =>
          contact.status === "Active"
      ).length,

      // Service Ticket Summary

      totalServiceTickets:
        serviceTickets.length,

      openTickets: serviceTickets.filter(
        (ticket) =>
          ticket.status === "Open"
      ).length,

      resolvedTickets: serviceTickets.filter(
        (ticket) =>
          ticket.status === "Resolved"
      ).length,
    };

    // ========================================
    // SEND DASHBOARD DATA
    // ========================================

    return res.status(200).json({
      success: true,

      role: req.user.role,

      organizationId: req.organizationId,

      dashboardScope: req.isAdmin
        ? "Organization"
        : "Personal",

      summary,

      analytics,

      leads,

      salesOrders,

      salesBilling: enrichedSalesBilling,

      salesReturns,

      rentalOrders,

      rentalMovements,

      contacts,

      serviceTickets,
    });
  } catch (error) {
    if (error.statusCode === 400) {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    console.error("Dashboard Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch dashboard data",
    });
  }
});

module.exports = router;