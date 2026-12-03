
const express = require("express");

const Lead = require("../models/Lead");
const SalesOrder = require("../models/SalesOrder");
const SalesBilling = require("../models/SalesBilling");
const RentalOrder = require("../models/RentalOrder");
const RentalMovement = require("../models/RentalMovement");
const Contact = require("../models/Contact");
const ServiceTicket = require("../models/ServiceTicket");

const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

router.use(authMiddleware);

// GET - Dashboard Data
router.get("/", async (req, res) => {
  try {
    const userFilter = {
      createdBy: req.user.id,
    };

    const [
      leads,
      salesOrders,
      salesBilling,
      rentalOrders,
      rentalMovements,
      contacts,
      serviceTickets,
    ] = await Promise.all([
      Lead.find(userFilter).sort({ createdAt: -1 }).lean(),

      SalesOrder.find(userFilter)
        .sort({ createdAt: -1 })
        .lean(),

      SalesBilling.find(userFilter)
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
    ]);

    // Lead Metrics
    const wonLeads = leads.filter(
      (lead) => lead.status === "Won"
    );

    const lostLeads = leads.filter(
      (lead) => lead.status === "Lost"
    );

    const wonValue = wonLeads.reduce(
      (total, lead) =>
        total + (Number(lead.value) || 0),
      0
    );

    const lostValue = lostLeads.reduce(
      (total, lead) =>
        total + (Number(lead.value) || 0),
      0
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

    // Dashboard Summary
    const summary = {
      totalLeads: leads.length,
      wonLeads: wonLeads.length,
      lostLeads: lostLeads.length,
      wonValue,
      lostValue,
      conversionRate,

      totalSalesOrders: salesOrders.length,
      totalInvoices: salesBilling.length,

      totalRentalOrders: rentalOrders.length,
      totalRentalMovements: rentalMovements.length,

      totalContacts: contacts.length,

      activeContacts: contacts.filter(
        (contact) => contact.status === "Active"
      ).length,

      totalServiceTickets: serviceTickets.length,

      openTickets: serviceTickets.filter(
        (ticket) => ticket.status === "Open"
      ).length,

      resolvedTickets: serviceTickets.filter(
        (ticket) => ticket.status === "Resolved"
      ).length,
    };

    // Send Dashboard Data
    res.json({
      success: true,

      summary,

      leads,
      salesOrders,
      salesBilling,
      rentalOrders,
      rentalMovements,
      contacts,
      serviceTickets,
    });

  } catch (error) {
    console.error("Dashboard Error:", error.message);

    res.status(500).json({
      success: false,
      message: "Failed to fetch dashboard data",
    });
  }
});

module.exports = router;
