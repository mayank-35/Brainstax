const express = require("express");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const User = require("../models/User");

const authMiddleware = require("../middleware/authMiddleware");
const requireRole = require("../middleware/roleMiddleware");

const router = express.Router();

// Authentication and Admin authorization

router.use(authMiddleware);
router.use(requireRole("Admin"));

// Verify organization membership

router.use((req, res, next) => {
  if (
    !req.user.organizationId ||
    !mongoose.isValidObjectId(req.user.organizationId)
  ) {
    return res.status(403).json({
      success: false,
      message: "Organization access is required.",
    });
  }

  req.organizationId = req.user.organizationId;

  next();
});

// Safe user response

function getUserResponse(user) {
  return {
    _id: user._id,
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role || "Employee",
    organizationId: user.organizationId,
    isActive: user.isActive !== false,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

// Error handling

function handleError(res, error) {
  if (error.code === 11000) {
    return res.status(409).json({
      success: false,
      message: "Email is already registered.",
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

  console.error("User Management Error:", error);

  return res.status(500).json({
    success: false,
    message: "Internal server error.",
  });
}

// GET ALL ORGANIZATION USERS

router.get("/", async (req, res) => {
  try {
    const users = await User.find({
      organizationId: req.organizationId,
    }).sort({ createdAt: -1 });

    const employees = users.filter(
      (user) => user.role === "Employee"
    );

    const admins = users.filter(
      (user) => user.role === "Admin"
    );

    const activeEmployees = employees.filter(
      (user) => user.isActive !== false
    );

    const inactiveEmployees = employees.filter(
      (user) => user.isActive === false
    );

    res.status(200).json({
      success: true,

      users: users.map(getUserResponse),

      summary: {
        totalUsers: users.length,
        totalAdmins: admins.length,
        totalEmployees: employees.length,
        activeEmployees: activeEmployees.length,
        inactiveEmployees: inactiveEmployees.length,
      },
    });

  } catch (error) {
    handleError(res, error);
  }
});

// GET SINGLE ORGANIZATION USER

router.get("/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID.",
      });
    }

    const user = await User.findOne({
      _id: req.params.id,
      organizationId: req.organizationId,
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    res.status(200).json({
      success: true,
      user: getUserResponse(user),
    });

  } catch (error) {
    handleError(res, error);
  }
});

// CREATE NEW EMPLOYEE

router.post("/", async (req, res) => {
  try {
    const {
      name,
      email,
      password,
    } = req.body || {};

    if (
      typeof name !== "string" ||
      typeof email !== "string" ||
      typeof password !== "string" ||
      !name.trim() ||
      !email.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "All fields are required.",
      });
    }

    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
        email.trim()
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid email address.",
      });
    }

    if (
      password.length < 8 ||
      Buffer.byteLength(password) > 72
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Password must be at least 8 characters and at most 72 bytes.",
      });
    }

    const normalizedEmail =
      email.trim().toLowerCase();

    const existingUser = await User.findOne({
      email: normalizedEmail,
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "Email is already registered.",
      });
    }

    const hashedPassword = await bcrypt.hash(
      password,
      12
    );

    // Admin can create employees only
    // Organization comes from authenticated Admin

    const employee = await User.create({
      name: name.trim(),

      email: normalizedEmail,

      password: hashedPassword,

      role: "Employee",

      organizationId: req.organizationId,

      isActive: true,

      tokenVersion: 0,
    });

    res.status(201).json({
      success: true,
      message: "Employee created successfully.",
      user: getUserResponse(employee),
    });

  } catch (error) {
    handleError(res, error);
  }
});

// UPDATE EMPLOYEE DETAILS

router.put("/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID.",
      });
    }

    const {
      name,
      email,
    } = req.body || {};

    if (
      typeof name !== "string" ||
      typeof email !== "string" ||
      !name.trim() ||
      !email.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Name and email are required.",
      });
    }

    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
        email.trim()
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid email address.",
      });
    }

    const employee = await User.findOne({
      _id: req.params.id,

      organizationId: req.organizationId,

      role: "Employee",
    });

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: "Employee not found.",
      });
    }

    const normalizedEmail =
      email.trim().toLowerCase();

    const existingUser = await User.findOne({
      email: normalizedEmail,

      _id: {
        $ne: employee._id,
      },
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "Email is already in use.",
      });
    }

    const updates = {
      $set: {
        name: name.trim(),
        email: normalizedEmail,
      },
    };

    // Invalidate sessions if email changes

    if (normalizedEmail !== employee.email) {
      updates.$inc = {
        tokenVersion: 1,
      };
    }

    const updatedEmployee =
      await User.findOneAndUpdate(
        {
          _id: employee._id,

          organizationId: req.organizationId,

          role: "Employee",

          updatedAt: employee.updatedAt,
        },
        updates,
        {
          returnDocument: "after",
          runValidators: true,
        }
      );

    if (!updatedEmployee) {
      return res.status(409).json({
        success: false,
        message:
          "Employee was modified. Please refresh and try again.",
      });
    }

    res.status(200).json({
      success: true,
      message: "Employee updated successfully.",
      user: getUserResponse(updatedEmployee),
    });

  } catch (error) {
    handleError(res, error);
  }
});

// ACTIVATE OR DEACTIVATE EMPLOYEE

router.patch("/:id/status", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID.",
      });
    }

    const { isActive } = req.body || {};

    if (typeof isActive !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "Invalid account status.",
      });
    }

    // Prevent Admin from deactivating own account

    if (req.params.id === req.user.id) {
      return res.status(400).json({
        success: false,
        message:
          "You cannot deactivate your own account.",
      });
    }

    const employee = await User.findOne({
      _id: req.params.id,

      organizationId: req.organizationId,

      role: "Employee",
    });

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: "Employee not found.",
      });
    }

    const currentStatus =
      employee.isActive !== false;

    if (currentStatus === isActive) {
      return res.status(200).json({
        success: true,

        message: isActive
          ? "Employee is already active."
          : "Employee is already inactive.",

        user: getUserResponse(employee),
      });
    }

    // Change status and invalidate old tokens

    const updatedEmployee =
      await User.findOneAndUpdate(
        {
          _id: employee._id,

          organizationId: req.organizationId,

          role: "Employee",

          updatedAt: employee.updatedAt,
        },
        {
          $set: {
            isActive,
          },

          $inc: {
            tokenVersion: 1,
          },
        },
        {
          returnDocument: "after",
          runValidators: true,
        }
      );

    if (!updatedEmployee) {
      return res.status(409).json({
        success: false,
        message:
          "Employee was modified. Please refresh and try again.",
      });
    }

    res.status(200).json({
      success: true,

      message: isActive
        ? "Employee activated successfully."
        : "Employee deactivated successfully.",

      user: getUserResponse(updatedEmployee),
    });

  } catch (error) {
    handleError(res, error);
  }
});

module.exports = router;