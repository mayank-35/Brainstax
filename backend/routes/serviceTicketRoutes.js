const express = require("express");
const mongoose = require("mongoose");

const ServiceTicket = require("../models/ServiceTicket");
const Task = require("../models/Task");
const User = require("../models/User");
const SalesOrder = require("../models/SalesOrder");

const authMiddleware = require("../middleware/authMiddleware");
const requireRole = require("../middleware/roleMiddleware");

const { createActivity } = require("./recordTools");
const { check } = require("../services/pricing");

const router = express.Router();

router.use(authMiddleware);
router.use(requireRole("Admin", "Employee"));

// ========================================
// ACCESS CONTROL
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

  req.ownerId = String(userId);
  req.organizationId = organizationId;
  req.isAdmin = req.user.role === "Admin";

  req.accessScope = {
    organizationId,
    ...(req.isAdmin
      ? {}
      : { createdBy: userId }),
  };

  next();
});

const readScope = (req) =>
  req.isAdmin
    ? req.accessScope
    : {
        organizationId: req.organizationId,
        $or: [
          { createdBy: req.ownerId },
          { assignedUserId: req.ownerId },
        ],
      };

router.param("id", (req, res, next, id) => {
  if (!validId(id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid ticket ID.",
    });
  }

  next();
});

require("./recordTools").register(
  router,
  ServiceTicket,
  readScope
);

// ========================================
// VALIDATION
// ========================================

const priorities = [
  "Low",
  "Medium",
  "High",
  "Urgent",
];

const transitions = {
  Open: ["In Progress"],
  "In Progress": ["Resolved"],
  Resolved: ["Closed", "Open"],
  Closed: ["Open"],
};

function validId(value) {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{24}$/i.test(value)
  );
}

function requiredText(value, max = 1000) {
  check(
    typeof value === "string" &&
      value.trim() &&
      value.length <= max,
    "Enter a valid text value."
  );

  return value.trim();
}

function parseDate(value, message) {
  check(typeof value === "string", message);

  const date = new Date(value);

  check(Number.isFinite(+date), message);

  return date;
}

function handleError(res, error) {
  if (error.name === "VersionError") {
    return res.status(409).json({
      success: false,
      message:
        "Ticket changed. Refresh and try again.",
    });
  }

  if (error.statusCode) {
    return res.status(error.statusCode).json({
      success: false,
      message: error.message,
    });
  }

  if (
    ["ValidationError", "CastError"].includes(
      error.name
    )
  ) {
    return res.status(400).json({
      success: false,
      message: "Invalid ticket details.",
    });
  }

  console.error("Service Ticket Error:", error);

  return res.status(500).json({
    success: false,
    message: "Internal server error.",
  });
}

// ========================================
// ALLOWED TICKET FIELDS
// ========================================

async function getTicketData(
  body,
  req,
  ticket = null
) {
  const data = {};

  const textFields = {
    customer: 200,
    company: 200,
    subject: 300,
    description: 4000,
  };

  for (const [field, max] of Object.entries(
    textFields
  )) {
    if (body[field] !== undefined) {
      data[field] = requiredText(
        body[field],
        max
      );
    }
  }

  if (body.issueType !== undefined) {
    data.issueType =
      body.issueType === ""
        ? ""
        : requiredText(body.issueType, 100);
  }

  if (body.priority !== undefined) {
    check(
      priorities.includes(body.priority),
      "Invalid priority."
    );

    data.priority = body.priority;
  }

  if (body.date !== undefined) {
    data.date = parseDate(
      body.date,
      "Invalid ticket date."
    );
  }

  if (body.due !== undefined) {
    data.due =
      body.due === "" || body.due === null
        ? null
        : parseDate(
            body.due,
            "Invalid resolution due date."
          );
  }

  const date = data.date ?? ticket?.date;

  const due =
    data.due !== undefined
      ? data.due
      : ticket?.due;

  if (due) {
    check(
      date && +new Date(due) >= +new Date(date),
      "Resolution date cannot precede ticket date."
    );
  }

  // ========================================
  // EMPLOYEE ASSIGNMENT
  // ========================================

  if (
    body.assignedUserId &&
    String(ticket?.assignedUserId) !==
      body.assignedUserId
  ) {
    check(
      validId(body.assignedUserId),
      "Invalid assignee."
    );

    check(
      req.isAdmin ||
        (!ticket &&
          body.assignedUserId === req.ownerId),
      "Only admins can reassign tickets."
    );

    const user = await User.findOne({
      _id: body.assignedUserId,
      organizationId: req.organizationId,
      isActive: true,
      role: {
        $in: ["Admin", "Employee"],
      },
    });

    check(user, "Assignee unavailable.");

    data.assignedUserId = user._id;
    data.assignedTo = user.name;
  } else if (ticket?.assignedUserId) {
    data.assignedTo = ticket.assignedTo;
  } else if (body.assignedTo !== undefined) {
    // Preserve legacy text-based assignment.

    data.assignedTo = requiredText(
      body.assignedTo,
      200
    );
  }

  // ========================================
  // RELATED SALES ORDER
  // ========================================

  if (body.orderId === "") {
    data.orderId = null;
  }

  if (body.orderId) {
    check(
      validId(body.orderId),
      "Invalid order ID."
    );

    if (
      String(ticket?.orderId) !== body.orderId
    ) {
      const order = await SalesOrder.findOne({
        ...req.accessScope,
        _id: body.orderId,
      });

      check(order, "Order unavailable.");

      data.orderId = order._id;
      data.company = order.company;
      data.customer = order.customer;
    }
  }

  return data;
}

// ========================================
// DISPLAY HELPERS
// ========================================

function presentTicket(ticket) {
  const data = ticket.toObject();

  const active = ["Open", "In Progress"].includes(
    data.status
  );

  return {
    ...data,

    overdue:
      active &&
      Boolean(data.due) &&
      +new Date(data.due) < Date.now(),

    nextStatuses:
      transitions[data.status] || [],
  };
}

async function getTaskSummary(
  req,
  ticketId,
  session
) {
  const filter = {
    organizationId: req.organizationId,
    ticketId,
  };

  const query = Task.find(filter).select(
    "status"
  );

  if (session) query.session(session);

  const tasks = await query;

  const completed = tasks.filter(
    (task) => task.status === "Completed"
  ).length;

  return {
    total: tasks.length,
    completed,
    pending: tasks.length - completed,
  };
}

// ========================================
// GET ALL SERVICE TICKETS
// ========================================

router.get("/", async (req, res) => {
  try {
    const records = await ServiceTicket.find(
      readScope(req)
    ).sort({ createdAt: -1 });

    const tickets = records.map(presentTicket);

    const summary = {
      total: tickets.length,

      open: tickets.filter(
        (t) => t.status === "Open"
      ).length,

      inProgress: tickets.filter(
        (t) => t.status === "In Progress"
      ).length,

      resolved: tickets.filter(
        (t) => t.status === "Resolved"
      ).length,

      closed: tickets.filter(
        (t) => t.status === "Closed"
      ).length,

      overdue: tickets.filter(
        (t) => t.overdue
      ).length,

      escalated: tickets.filter(
        (t) => t.isEscalated
      ).length,
    };

    res.json({
      success: true,
      tickets,
      summary,
    });
  } catch (error) {
    handleError(res, error);
  }
});

// ========================================
// GET SINGLE SERVICE TICKET
// ========================================

router.get("/:id", async (req, res) => {
  try {
    const ticket = await ServiceTicket.findOne({
      ...readScope(req),
      _id: req.params.id,
    });

    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: "Service ticket not found.",
      });
    }

    const taskSummary = await getTaskSummary(
      req,
      ticket._id
    );

    res.json({
      success: true,
      ticket: {
        ...presentTicket(ticket),
        taskSummary,
      },
    });
  } catch (error) {
    handleError(res, error);
  }
});

// ========================================
// CREATE SERVICE TICKET
// ========================================

router.post("/", async (req, res) => {
  try {
    const body = req.body || {};

    check(
      !body.status || body.status === "Open",
      "New tickets must start with Open status."
    );

    const data = await getTicketData(body, req);

    const ticket = await ServiceTicket.create({
      ...data,

      status: "Open",

      organizationId: req.organizationId,

      createdBy: req.ownerId,

      activityHistory: [
        createActivity(
          req,
          "Created",
          "Service ticket opened",
          "",
          "Open"
        ),
      ],
    });

    res.status(201).json({
      success: true,
      message: "Service ticket created successfully.",
      ticket: presentTicket(ticket),
    });
  } catch (error) {
    handleError(res, error);
  }
});

// ========================================
// UPDATE TICKET STATUS
// ========================================

router.patch("/:id/status", async (req, res) => {
  try {
    const body = req.body || {};

    const { status } = body;

    const remark = requiredText(
      body.remark,
      1000
    );

    let result;

    await mongoose.connection.transaction(
      async (session) => {
        const ticket =
          await ServiceTicket.findOne({
            ...readScope(req),
            _id: req.params.id,
          }).session(session);

        check(ticket, "Ticket unavailable.");

        if (body.updatedAt !== undefined) {
          check(
            ticket.updatedAt.toISOString() ===
              body.updatedAt,
            "Ticket changed. Refresh before updating."
          );
        }

        const previousStatus = ticket.status;

        check(
          (transitions[previousStatus] || [])
            .includes(status),
          `Cannot change status from ${previousStatus} to ${status}.`
        );

        const now = new Date();

        // ========================================
        // RESOLVE TICKET
        // ========================================

        if (
          status === "Resolved" ||
          status === "Closed"
        ) {
          const summary = await getTaskSummary(
            req,
            ticket._id,
            session
          );

          check(
            summary.pending === 0,
            "Complete all linked resolution tasks first."
          );
        }

        if (status === "Resolved") {
          ticket.resolvedAt = now;
          ticket.resolvedBy = req.ownerId;
          ticket.resolvedByName = req.user.name;
          ticket.resolutionRemark = remark;
        }

        // ========================================
        // CLOSE TICKET
        // ========================================

        if (status === "Closed") {
          check(
            req.isAdmin ||
              String(ticket.createdBy) ===
                req.ownerId,
            "Only the creator or admin can close tickets."
          );

          ticket.closedAt = now;
          ticket.closedBy = req.ownerId;
          ticket.closedByName = req.user.name;
          ticket.closureRemark = remark;
        }

        // ========================================
        // REOPEN TICKET
        // ========================================

        if (status === "Open") {
          check(
            req.isAdmin ||
              String(ticket.createdBy) ===
                req.ownerId,
            "Only the creator or admin can reopen tickets."
          );

          ticket.reopenedAt = now;
          ticket.reopenedBy = req.ownerId;
          ticket.reopenedByName = req.user.name;
          ticket.reopenReason = remark;

          ticket.reopenCount =
            (ticket.reopenCount || 0) + 1;

          ticket.resolvedAt = undefined;
          ticket.resolvedBy = undefined;
          ticket.resolvedByName = undefined;
          ticket.resolutionRemark = undefined;

          ticket.closedAt = undefined;
          ticket.closedBy = undefined;
          ticket.closedByName = undefined;
          ticket.closureRemark = undefined;
        }

        // Clear escalation when resolved or closed.

        if (
          ["Resolved", "Closed"].includes(status) &&
          ticket.isEscalated
        ) {
          ticket.isEscalated = false;

          ticket.escalationHistory.push({
            action: "Cleared",
            date: now,
            by: req.ownerId,
            name: req.user.name,
            reason: `Ticket ${status.toLowerCase()}`,
          });
        }

        ticket.status = status;

        ticket.resolutionHistory.push({
          date: now,
          by: req.ownerId,
          name: req.user.name,
          previousStatus,
          status,
          remark,
        });

        ticket.activityHistory.push(
          createActivity(
            req,
            status === "Open"
              ? "Reopened"
              : "Status",
            `${previousStatus} → ${status} · ${remark}`,
            previousStatus,
            status
          )
        );

        await ticket.save({ session });

        result = presentTicket(ticket);
      }
    );

    res.json({
      success: true,
      message: "Ticket status updated successfully.",
      ticket: result,
    });
  } catch (error) {
    handleError(res, error);
  }
});

// ========================================
// ESCALATION MANAGEMENT
// ========================================

router.patch(
  "/:id/escalation",
  async (req, res) => {
    try {
      const { escalated, reason } = req.body || {};

      check(
        typeof escalated === "boolean",
        "Invalid escalation action."
      );

      const remark = requiredText(reason, 1000);

      const ticket = await ServiceTicket.findOne({
        ...readScope(req),
        _id: req.params.id,
      });

      check(ticket, "Ticket unavailable.");

      check(
        ["Open", "In Progress"].includes(
          ticket.status
        ),
        "Only active tickets can be escalated."
      );

      check(
        Boolean(ticket.isEscalated) !== escalated,
        "Escalation status is already set."
      );

      if (!escalated) {
        check(
          req.isAdmin,
          "Only admins can clear escalations."
        );
      }

      ticket.isEscalated = escalated;

      if (escalated) {
        ticket.escalatedAt = new Date();
        ticket.escalatedBy = req.ownerId;
        ticket.escalatedByName = req.user.name;
        ticket.escalationReason = remark;
      }

      ticket.escalationHistory.push({
        action: escalated
          ? "Escalated"
          : "Cleared",
        date: new Date(),
        by: req.ownerId,
        name: req.user.name,
        reason: remark,
      });

      ticket.activityHistory.push(
        createActivity(
          req,
          escalated
            ? "Escalated"
            : "Escalation Cleared",
          remark
        )
      );

      await ticket.save();

      res.json({
        success: true,
        ticket: presentTicket(ticket),
      });
    } catch (error) {
      handleError(res, error);
    }
  }
);

// ========================================
// UPDATE SERVICE TICKET DETAILS
// ========================================

router.put("/:id", async (req, res) => {
  try {
    const ticket = await ServiceTicket.findOne({
      ...req.accessScope,
      _id: req.params.id,
    });

    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: "Service ticket not found.",
      });
    }

    check(
      ["Open", "In Progress"].includes(
        ticket.status
      ),
      "Reopen the ticket before editing."
    );

    const body = req.body || {};

    if (body.updatedAt !== undefined) {
      check(
        ticket.updatedAt.toISOString() ===
          body.updatedAt,
        "Ticket changed. Refresh before editing."
      );
    }

    check(
      body.status === undefined ||
        body.status === ticket.status,
      "Use Update Status to change ticket status."
    );

    const data = await getTicketData(
      body,
      req,
      ticket
    );

    ticket.set(data);

    ticket.activityHistory.push(
      createActivity(
        req,
        "Updated",
        "Ticket updated · " + ticket.assignedTo
      )
    );

    await ticket.save();

    res.json({
      success: true,
      message: "Service ticket updated successfully.",
      ticket: presentTicket(ticket),
    });
  } catch (error) {
    handleError(res, error);
  }
});

// ========================================
// DELETE SERVICE TICKET
// ========================================

router.delete("/:id", async (req, res) => {
  try {
    await mongoose.connection.transaction(
      async (session) => {
        const ticket =
          await ServiceTicket.findOne({
            ...req.accessScope,
            _id: req.params.id,
          }).session(session);

        check(ticket, "Ticket unavailable.");

        check(
          ticket.status === "Open",
          "Only open tickets can be deleted."
        );

        check(
          !ticket.orderId,
          "Tickets linked to orders cannot be deleted."
        );

        check(
          !ticket.attachments?.length,
          "Tickets with attachments cannot be deleted."
        );

        check(
          !ticket.quoteNotes?.length,
          "Tickets with notes cannot be deleted."
        );

        check(
          !ticket.resolutionHistory?.length &&
            !ticket.escalationHistory?.length,
          "Tickets with workflow history cannot be deleted."
        );

        const linkedTask = await Task.exists({
          organizationId: req.organizationId,
          ticketId: ticket._id,
        }).session(session);

        check(
          !linkedTask,
          "Tickets with linked tasks cannot be deleted."
        );

        const deleted =
          await ServiceTicket.deleteOne(
            {
              _id: ticket._id,
              ...req.accessScope,
              __v: ticket.__v,
            },
            { session }
          );

        check(
          deleted.deletedCount === 1,
          "Ticket changed. Refresh and try again."
        );
      }
    );

    res.json({
      success: true,
      message: "Service ticket deleted successfully.",
    });
  } catch (error) {
    handleError(res, error);
  }
});

module.exports = router;