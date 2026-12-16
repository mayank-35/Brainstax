const mongoose = require("mongoose");

const Task = require("../models/Task");
const User = require("../models/User");
const Ticket = require("../models/ServiceTicket");

const {
  createActivity,
  handleError,
} = require("./recordTools");

const { check } = require("../services/pricing");

// ========================================
// ACCESS CONTROL
// ========================================

const scope = (req) =>
  req.isAdmin
    ? req.accessScope
    : {
        organizationId: req.organizationId,
        $or: [
          { createdBy: req.ownerId },
          { assignedTo: req.ownerId },
        ],
      };

const router = require("./scopedRouter")(Task, scope);

const statuses = [
  "Pending",
  "In Progress",
  "Waiting",
];

const priorities = [
  "Low",
  "Medium",
  "High",
  "Urgent",
];

const repeats = [
  "None",
  "Daily",
  "Weekly",
  "Monthly",
  "Weekdays",
  "Custom",
];

// ========================================
// VALIDATION HELPERS
// ========================================

function text(value, max = 1000) {
  check(
    typeof value === "string" &&
      value.trim() &&
      value.length <= max,
    "Enter a valid value"
  );

  return value.trim();
}

function optionalText(value, max) {
  if (value === undefined || value === "") {
    return "";
  }

  check(
    typeof value === "string" &&
      value.length <= max,
    "Invalid text value"
  );

  return value.trim();
}

function validId(id) {
  return (
    typeof id === "string" &&
    /^[0-9a-f]{24}$/i.test(id)
  );
}

function parseDate(value, message) {
  check(typeof value === "string", message);

  const date = new Date(value);

  check(
    Number.isFinite(date.getTime()),
    message
  );

  return date;
}

// ========================================
// USER VALIDATION
// ========================================

async function findUser(req, id, session) {
  check(validId(id), "Invalid user ID");

  const query = User.findOne({
    _id: id,
    organizationId: req.organizationId,
    isActive: true,
    role: { $in: ["Admin", "Employee"] },
  });

  if (session) {
    query.session(session);
  }

  const user = await query;

  check(user, "User unavailable");

  return user;
}

async function assignee(req, id, session) {
  check(
    req.isAdmin ||
      String(id) === String(req.ownerId),
    "Choose an authorized assignee"
  );

  const user = await findUser(
    req,
    String(id),
    session
  );

  return {
    assignedTo: user._id,
    assigneeName: user.name,
  };
}

// ========================================
// SERVICE TICKET TRANSACTION PROTECTION
// ========================================

async function lockActiveTicket(
  req,
  ticketId,
  session,
  checkAccess = true
) {
  check(
    validId(String(ticketId)),
    "Invalid ticket ID"
  );

  const filter = {
    _id: ticketId,

    organizationId: req.organizationId,

    status: {
      $in: ["Open", "In Progress"],
    },
  };

  if (checkAccess && !req.isAdmin) {
    filter.$or = [
      { createdBy: req.ownerId },
      { assignedUserId: req.ownerId },
    ];
  }

  const ticket = await Ticket.findOneAndUpdate(
    filter,
    {
      $inc: {
        __v: 1,
      },
    },
    {
      session,
      returnDocument: "after",
    }
  );

  check(
    ticket,
    "Ticket unavailable, resolved or closed. Reopen the ticket first."
  );

  return ticket;
}

// ========================================
// TASK SCHEDULE
// ========================================

function schedule(b, current = null) {
  const start = parseDate(
    b.start,
    "Invalid start date"
  );

  const due = parseDate(
    b.due,
    "Invalid due date"
  );

  check(
    start <= due,
    "Due date must be after or equal to start date"
  );

  const repeat = b.repeat || "None";

  const priority = b.priority || "Medium";

  check(
    repeats.includes(repeat),
    "Invalid repeat type"
  );

  check(
    priorities.includes(priority),
    "Invalid priority"
  );

  const interval =
    repeat === "Custom"
      ? Number(b.interval)
      : 1;

  check(
    Number.isInteger(interval) &&
      interval >= 1 &&
      interval <= 365,
    "Repeat interval must be 1–365 days"
  );

  const reminderEnabled =
    b.reminderEnabled === undefined
      ? current?.reminderEnabled || false
      : b.reminderEnabled;

  check(
    typeof reminderEnabled === "boolean",
    "Invalid reminder setting"
  );

  let reminderAt = null;

  if (reminderEnabled) {
    const value =
      b.reminderAt === undefined
        ? current?.reminderAt?.toISOString()
        : b.reminderAt;

    reminderAt = parseDate(
      value,
      "Choose a valid reminder date"
    );

    check(
      reminderAt <= due,
      "Reminder cannot be after the due date"
    );
  }

  const proofRequired =
    b.proofRequired === undefined
      ? current?.proofRequired || false
      : b.proofRequired;

  check(
    typeof proofRequired === "boolean",
    "Invalid proof setting"
  );

  let recurrenceDay = undefined;

  if (repeat === "Monthly") {
    const sameStart =
      current &&
      +new Date(current.start) === +start;

    recurrenceDay =
      current?.repeat === "Monthly" &&
      sameStart
        ? current.recurrenceDay ||
          start.getUTCDate()
        : start.getUTCDate();
  }

  return {
    title: text(b.title, 200),

    description: optionalText(
      b.description,
      4000
    ),

    department: optionalText(
      b.department,
      120
    ),

    type: text(b.type, 120),

    priority,

    start,

    due,

    repeat,

    interval,

    recurrenceDay,

    reminderEnabled,

    reminderAt,

    proofRequired,
  };
}

// ========================================
// RECURRING TASK DATE
// ========================================

function nextStart(task) {
  const date = new Date(task.start);

  if (task.repeat === "Monthly") {
    const day =
      task.recurrenceDay ||
      date.getUTCDate();

    date.setUTCDate(1);

    date.setUTCMonth(
      date.getUTCMonth() + 1
    );

    const lastDay = new Date(
      Date.UTC(
        date.getUTCFullYear(),
        date.getUTCMonth() + 1,
        0
      )
    ).getUTCDate();

    date.setUTCDate(
      Math.min(day, lastDay)
    );
  } else {
    const days =
      task.repeat === "Weekly"
        ? 7
        : task.repeat === "Custom"
        ? task.interval
        : 1;

    date.setUTCDate(
      date.getUTCDate() + days
    );

    if (task.repeat === "Weekdays") {
      while (
        [0, 6].includes(date.getUTCDay())
      ) {
        date.setUTCDate(
          date.getUTCDate() + 1
        );
      }
    }
  }

  return date;
}

// ========================================
// TASK DISPLAY DATA
// ========================================

function presentTask(task) {
  const data = task.toObject();

  const now = Date.now();

  const completed =
    data.status === "Completed";

  const overdue =
    !completed &&
    new Date(data.due).getTime() < now;

  const reminderDue =
    !completed &&
    data.reminderEnabled === true &&
    Boolean(data.reminderAt) &&
    new Date(data.reminderAt).getTime() <= now;

  return {
    ...data,
    overdue,
    reminderDue,
  };
}

// ========================================
// GET ALL TASKS
// ========================================

router.get("/", async (req, res) => {
  try {
    const filter = scope(req);

    if (req.query.ticketId) {
      check(
        validId(req.query.ticketId),
        "Invalid ticket ID"
      );

      filter.ticketId = req.query.ticketId;
    }

    const tasks = await Task.find(filter)
      .select(
        "-comments -activityHistory -attachments -quoteNotes"
      )
      .sort({ due: 1 });

    const rows = tasks.map(presentTask);

    const summary = {
      total: rows.length,

      pending: rows.filter(
        (t) => t.status === "Pending"
      ).length,

      inProgress: rows.filter(
        (t) => t.status === "In Progress"
      ).length,

      waiting: rows.filter(
        (t) => t.status === "Waiting"
      ).length,

      completed: rows.filter(
        (t) => t.status === "Completed"
      ).length,

      overdue: rows.filter(
        (t) => t.overdue
      ).length,

      reminders: rows.filter(
        (t) => t.reminderDue
      ).length,
    };

    res.json({
      success: true,
      tasks: rows,
      summary,
    });
  } catch (err) {
    handleError(res, err);
  }
});

// ========================================
// GET SINGLE TASK
// ========================================

router.get("/:id", async (req, res) => {
  try {
    const task = await Task.findOne({
      ...scope(req),
      _id: req.params.id,
    });

    if (!task) {
      return res.status(404).json({
        message: "Task not found",
      });
    }

    res.json({
      success: true,
      task: presentTask(task),
    });
  } catch (err) {
    handleError(res, err);
  }
});

// ========================================
// CREATE TASK
// ========================================

router.post("/", async (req, res) => {
  try {
    const b = req.body;

    const status = b.status || "Pending";

    check(
      statuses.includes(status),
      "Invalid task status"
    );

    const taskData = schedule(b);

    let createdTask;

    await mongoose.connection.transaction(
      async (session) => {

        // Validate and lock linked ticket

        if (b.ticketId) {
          check(
            validId(b.ticketId),
            "Invalid ticket ID"
          );

          await lockActiveTicket(
            req,
            b.ticketId,
            session
          );
        }

        // Validate assigned employee

        const assignedUser = await assignee(
          req,
          b.assignedTo || req.ownerId,
          session
        );

        // Create task in the same transaction

        const [task] = await Task.create(
          [
            {
              ...taskData,

              ...assignedUser,

              status,

              ticketId:
                b.ticketId || undefined,

              createdBy: req.ownerId,

              organizationId:
                req.organizationId,

              activityHistory: [
                createActivity(
                  req,
                  "Created",
                  "Task created"
                ),
              ],
            },
          ],
          { session }
        );

        createdTask = presentTask(task);
      }
    );

    res.status(201).json({
      success: true,
      task: createdTask,
    });
  } catch (err) {
    if (
      err.name === "VersionError" ||
      err.code === 11000
    ) {
      return res.status(409).json({
        success: false,
        message:
          "Task or ticket changed. Refresh and try again.",
      });
    }

    handleError(res, err);
  }
});

// ========================================
// UPDATE TASK ACTIONS
// ========================================

router.patch("/:id", async (req, res) => {
  try {
    const b = req.body;

    await mongoose.connection.transaction(
      async (session) => {
        const task = await Task.findOne({
          ...scope(req),
          _id: req.params.id,
        }).session(session);

        check(
          task,
          "Task unavailable"
        );

        check(
          task.status !== "Completed" ||
            b.action === "comment",
          "Task is already complete"
        );

        const previousStatus = task.status;

        let description;

        // ========================================
        // ADD COMMENT
        // ========================================

        if (b.action === "comment") {
          task.comments.push({
            text: text(b.text, 4000),

            date: new Date(),

            author: req.ownerId,

            name: req.user.name,
          });

          description = "Added a comment";
        }

        // ========================================
        // ADD CHECKLIST ITEM
        // ========================================

        else if (b.action === "add") {
          task.checklist.push({
            text: text(b.text, 300),
          });

          description =
            "Added checklist item";
        }

        // ========================================
        // TOGGLE CHECKLIST ITEM
        // ========================================

        else if (b.action === "toggle") {
          check(
            validId(b.id),
            "Invalid checklist ID"
          );

          const item = task.checklist.id(
            b.id
          );

          check(
            item &&
              typeof b.done === "boolean",
            "Unknown checklist item"
          );

          item.done = b.done;

          item.completedAt = b.done
            ? new Date()
            : undefined;

          item.completedBy = b.done
            ? req.ownerId
            : undefined;

          description = b.done
            ? "Completed checklist item"
            : "Reopened checklist item";
        }

        // ========================================
        // EDIT CHECKLIST ITEM
        // ========================================

        else if (
          b.action === "editChecklist"
        ) {
          check(
            validId(b.id),
            "Invalid checklist ID"
          );

          const item = task.checklist.id(
            b.id
          );

          check(
            item,
            "Checklist item not found"
          );

          check(
            !item.done,
            "Reopen the checklist item before editing"
          );

          item.text = text(b.text, 300);

          description =
            "Edited checklist item";
        }

        // ========================================
        // DELETE CHECKLIST ITEM
        // ========================================

        else if (
          b.action === "deleteChecklist"
        ) {
          check(
            req.isAdmin ||
              String(task.createdBy) ===
                String(req.ownerId),
            "Only the creator or admin can delete checklist items"
          );

          check(
            validId(b.id),
            "Invalid checklist ID"
          );

          const item = task.checklist.id(
            b.id
          );

          check(
            item,
            "Checklist item not found"
          );

          check(
            !item.done,
            "Reopen the checklist item before deleting"
          );

          task.checklist.pull(b.id);

          description =
            "Removed checklist item";
        }

        // ========================================
        // ADD WATCHER
        // ========================================

        else if (
          b.action === "addWatcher"
        ) {
          check(
            req.isAdmin,
            "Only admins can manage watchers"
          );

          const user = await findUser(
            req,
            b.userId,
            session
          );

          check(
            !task.watchers.some(
              (w) =>
                String(w.userId) ===
                String(user._id)
            ),
            "User is already a watcher"
          );

          task.watchers.push({
            userId: user._id,

            name: user.name,

            addedAt: new Date(),

            addedBy: req.ownerId,
          });

          description =
            "Added watcher · " + user.name;
        }

        // ========================================
        // REMOVE WATCHER
        // ========================================

        else if (
          b.action === "removeWatcher"
        ) {
          check(
            req.isAdmin,
            "Only admins can manage watchers"
          );

          check(
            validId(b.userId),
            "Invalid watcher ID"
          );

          const watcher = task.watchers.find(
            (w) =>
              String(w.userId) === b.userId
          );

          check(
            watcher,
            "Watcher not found"
          );

          description =
            "Removed watcher · " +
            watcher.name;

          task.watchers.pull(watcher._id);
        }

        // ========================================
        // EDIT TASK
        // ========================================

        else if (b.action === "edit") {
          check(
            task.updatedAt.toISOString() ===
              b.updatedAt,
            "Task changed. Refresh before editing"
          );

          check(
            statuses.includes(b.status),
            "Invalid task status"
          );

          const updated = schedule(
            b,
            task
          );

          if (
            updated.proofRequired !==
            task.proofRequired
          ) {
            check(
              req.isAdmin ||
                String(task.createdBy) ===
                  String(req.ownerId),
              "Only the creator or admin can change proof requirements"
            );
          }

          task.set({
            ...updated,
            status: b.status,
          });

          if (
            b.assignedTo !== undefined &&
            String(task.assignedTo) !==
              String(b.assignedTo)
          ) {
            check(
              req.isAdmin,
              "Only admins can reassign tasks"
            );

            task.set(
              await assignee(
                req,
                b.assignedTo,
                session
              )
            );
          }

          description =
            "Updated task · " +
            task.status +
            " · " +
            task.assigneeName;
        }

        // ========================================
        // UPDATE STATUS
        // ========================================

        else if (b.action === "status") {
          check(
            statuses.includes(b.status),
            "Invalid task status"
          );

          task.status = b.status;

          description =
            "Changed status to " +
            b.status;
        }

        // ========================================
        // MARK TASK COMPLETE
        // ========================================

        else if (b.action === "complete") {
          check(
            task.checklist.every(
              (item) => item.done
            ),
            "Finish outstanding checklist items first"
          );

          const proofIds = b.proofIds ?? [];

          check(
            Array.isArray(proofIds) &&
              proofIds.every(validId),
            "Invalid completion proof"
          );

          const uniqueIds = [
            ...new Set(proofIds),
          ];

          check(
            uniqueIds.every((id) =>
              task.attachments.some(
                (file) =>
                  String(file._id) === id
              )
            ),
            "Selected proof attachment is unavailable"
          );

          if (task.proofRequired) {
            check(
              uniqueIds.length > 0,
              "Select a completion proof attachment"
            );
          }

          task.completionProofIds =
            uniqueIds;

          task.completionRemark = text(
            b.text,
            1000
          );

          task.completedAt = new Date();

          task.completedBy = req.ownerId;

          task.status = "Completed";

          description =
            "Completed · " +
            task.completionRemark;

          // ========================================
          // GENERATE NEXT RECURRING TASK
          // ========================================

          if (task.repeat !== "None") {

            // Protect linked service ticket
            // before creating next occurrence

            if (task.ticketId) {
              await lockActiveTicket(
                req,
                task.ticketId,
                session,
                false
              );
            }

            const start = nextStart(task);

            const duration =
              +new Date(task.due) -
              +new Date(task.start);

            const due = new Date(
              +start + duration
            );

            let reminderAt = null;

            if (
              task.reminderEnabled &&
              task.reminderAt
            ) {
              const offset =
                +new Date(task.reminderAt) -
                +new Date(task.start);

              reminderAt = new Date(
                +start + offset
              );
            }

            await Task.create(
              [
                {
                  organizationId:
                    task.organizationId,

                  createdBy:
                    task.createdBy,

                  assignedTo:
                    task.assignedTo,

                  assigneeName:
                    task.assigneeName,

                  title:
                    task.title,

                  description:
                    task.description,

                  department:
                    task.department,

                  type:
                    task.type,

                  priority:
                    task.priority,

                  status:
                    "Pending",

                  repeat:
                    task.repeat,

                  interval:
                    task.interval,

                  recurrenceDay:
                    task.repeat === "Monthly"
                      ? task.recurrenceDay ||
                        new Date(
                          task.start
                        ).getUTCDate()
                      : undefined,

                  ticketId:
                    task.ticketId,

                  start,

                  due,

                  reminderEnabled:
                    task.reminderEnabled,

                  reminderAt,

                  proofRequired:
                    task.proofRequired,

                  previousId:
                    task._id,

                  watchers:
                    task.watchers.map(
                      (w) => ({
                        userId: w.userId,

                        name: w.name,

                        addedAt: w.addedAt,

                        addedBy: w.addedBy,
                      })
                    ),

                  checklist:
                    task.checklist.map(
                      (item) => ({
                        text: item.text,

                        done: false,
                      })
                    ),

                  activityHistory: [
                    createActivity(
                      req,
                      "Created",
                      "Recurring task created"
                    ),
                  ],
                },
              ],
              { session }
            );
          }
        }

        // ========================================
        // INVALID ACTION
        // ========================================

        else {
          check(
            false,
            "Invalid task action"
          );
        }

        // ========================================
        // SAVE ACTIVITY AND TASK
        // ========================================

        task.activityHistory.push(
          createActivity(
            req,
            b.action,
            description,
            previousStatus,
            task.status
          )
        );

        await task.save({ session });
      }
    );

    res.json({
      success: true,
      message:
        "Task updated successfully",
    });
  } catch (err) {
    if (
      err.code === 11000 ||
      err.name === "VersionError"
    ) {
      return res.status(409).json({
        success: false,

        message:
          "Task or ticket was already updated. Refresh and try again.",
      });
    }

    handleError(res, err);
  }
});

module.exports = router;