const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { rateLimit } = require("express-rate-limit");

const User = require("../models/User");
const Organization = require("../models/Organization");

const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

// ========================================
// RATE LIMITING
// ========================================

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skipSuccessfulRequests: true,

  message: {
    success: false,
    message:
      "Too many login attempts. Please try again after 15 minutes.",
  },
});

const accountUpdateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,

  message: {
    success: false,
    message:
      "Too many account update attempts. Please try again later.",
  },
});

// ========================================
// SAFE USER RESPONSE
// ========================================

function getUserResponse(user, organization = null) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive === true,
    organizationId: user.organizationId || null,
    organizationName: organization?.name || null,
    organizationCode: organization?.code || null,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

// ========================================
// GET ORGANIZATION
// ========================================

async function getOrganization(user) {
  if (!user.organizationId) {
    return null;
  }

  return Organization.findById(
    user.organizationId
  ).select("name code isActive");
}

// ========================================
// VALIDATION HELPERS
// ========================================

function isValidEmail(email) {
  return (
    typeof email === "string" &&
    email.trim().length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
      email.trim()
    )
  );
}

function isValidPassword(password) {
  return (
    typeof password === "string" &&
    password.length >= 8 &&
    Buffer.byteLength(password) <= 72
  );
}

function isValidCurrentPassword(password) {
  return (
    typeof password === "string" &&
    password.length > 0 &&
    Buffer.byteLength(password) <= 72
  );
}

// ========================================
// PUBLIC REGISTRATION DISABLED
// ========================================

router.post("/register", (req, res) => {
  return res.status(403).json({
    success: false,
    message:
      "Public registration is disabled. Please contact your administrator to create an account.",
  });
});

// ========================================
// LOGIN USER
// ========================================

router.post(
  "/login",
  loginLimiter,
  async (req, res) => {
    try {
      const { email, password } = req.body || {};

      if (
        !isValidEmail(email) ||
        !isValidCurrentPassword(password)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Valid email and password are required.",
        });
      }

      const normalizedEmail =
        email.trim().toLowerCase();

      const user = await User.findOne({
        email: normalizedEmail,
      }).select("+password");

      if (
        !user ||
        !(await bcrypt.compare(
          password,
          user.password
        ))
      ) {
        return res.status(401).json({
          success: false,
          message: "Invalid email or password.",
        });
      }

      // Verify active account

      if (user.isActive !== true) {
        return res.status(403).json({
          success: false,
          message:
            "Your account is inactive. Contact your administrator.",
        });
      }

      // Verify role

      if (
        !["Admin", "Employee"].includes(user.role)
      ) {
        return res.status(403).json({
          success: false,
          message: "Invalid user role.",
        });
      }

      // Organization is mandatory

      if (!user.organizationId) {
        return res.status(403).json({
          success: false,
          message:
            "Your account is not linked to an organization.",
        });
      }

      const organization =
        await getOrganization(user);

      if (!organization) {
        return res.status(403).json({
          success: false,
          message:
            "Your organization could not be found.",
        });
      }

      if (organization.isActive !== true) {
        return res.status(403).json({
          success: false,
          message:
            "Your organization is inactive. Contact your administrator.",
        });
      }

      // Verify token version

      const tokenVersion =
        user.tokenVersion ?? 0;

      if (
        !Number.isInteger(tokenVersion) ||
        tokenVersion < 0
      ) {
        return res.status(403).json({
          success: false,
          message:
            "Invalid account session configuration.",
        });
      }

      // Verify JWT configuration

      if (!process.env.JWT_SECRET) {
        console.error(
          "JWT_SECRET is not configured."
        );

        return res.status(500).json({
          success: false,
          message:
            "Authentication configuration error.",
        });
      }

      // Generate JWT

      const token = jwt.sign(
        {
          id: user._id.toString(),
          tokenVersion,
        },

        process.env.JWT_SECRET,

        {
          expiresIn: "1d",
          algorithm: "HS256",
        }
      );

      res.set("Cache-Control", "no-store");

      return res.json({
        success: true,
        message: "Login successful.",
        token,

        user: getUserResponse(
          user,
          organization
        ),
      });

    } catch (error) {
      console.error(
        "Login error:",
        error.message
      );

      return res.status(500).json({
        success: false,
        message: "Login failed.",
      });
    }
  }
);

// ========================================
// GET LOGGED-IN USER PROFILE
// ========================================

router.get(
  "/profile",
  authMiddleware,

  async (req, res) => {
    try {
      const user = await User.findOne({
        _id: req.user.id,
        organizationId: req.user.organizationId,
        isActive: true,
      });

      if (!user) {
        return res.status(401).json({
          success: false,
          message:
            "Account is unavailable. Please login again.",
        });
      }

      const organization =
        await getOrganization(user);

      if (
        !organization ||
        organization.isActive !== true
      ) {
        return res.status(403).json({
          success: false,
          message:
            "Your organization is unavailable.",
        });
      }

      res.set("Cache-Control", "no-store");

      return res.json({
        success: true,

        user: {
          _id: user._id,

          ...getUserResponse(
            user,
            organization
          ),
        },
      });

    } catch (error) {
      console.error(
        "Profile error:",
        error.message
      );

      return res.status(500).json({
        success: false,
        message: "Unable to fetch profile.",
      });
    }
  }
);

// ========================================
// UPDATE USER PROFILE
// ========================================

router.put(
  "/profile",
  authMiddleware,
  accountUpdateLimiter,

  async (req, res) => {
    try {
      const {
        name,
        email,
        currentPassword,
      } = req.body || {};

      if (
        typeof name !== "string" ||
        !name.trim() ||
        name.trim().length > 100 ||
        !isValidEmail(email)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Valid name and email are required.",
        });
      }

      const normalizedEmail =
        email.trim().toLowerCase();

      const user = await User.findOne({
        _id: req.user.id,
        organizationId: req.user.organizationId,
        isActive: true,
      }).select("+password");

      if (!user) {
        return res.status(401).json({
          success: false,
          message:
            "Account is unavailable. Please login again.",
        });
      }

      const emailChanged =
        normalizedEmail !== user.email;

      // Require current password for email change

      if (emailChanged) {
        if (
          !isValidCurrentPassword(currentPassword)
        ) {
          return res.status(400).json({
            success: false,
            message:
              "Current password is required to change email.",
          });
        }

        const isPasswordCorrect =
          await bcrypt.compare(
            currentPassword,
            user.password
          );

        if (!isPasswordCorrect) {
          return res.status(400).json({
            success: false,
            message:
              "Current password is incorrect.",
          });
        }

        // Duplicate email protection

        const existingUser =
          await User.findOne({
            email: normalizedEmail,

            _id: {
              $ne: user._id,
            },
          }).select("_id");

        if (existingUser) {
          return res.status(409).json({
            success: false,
            message:
              "Email is already in use.",
          });
        }
      }

      // Only allow personal profile fields

      const updateData = {
        $set: {
          name: name.trim(),
          email: normalizedEmail,
        },
      };

      // Invalidate sessions after email change

      if (emailChanged) {
        updateData.$inc = {
          tokenVersion: 1,
        };
      }

      const sessionVersionFilter =
        req.user.tokenVersion === 0
          ? {
              $or: [
                { tokenVersion: 0 },
                {
                  tokenVersion: {
                    $exists: false,
                  },
                },
                { tokenVersion: null },
              ],
            }
          : {
              tokenVersion:
                req.user.tokenVersion,
            };

      // Atomic profile update

      const updatedUser =
        await User.findOneAndUpdate(
          {
            _id: user._id,

            organizationId:
              req.user.organizationId,

            isActive: true,

            email: user.email,

            password: user.password,

            ...sessionVersionFilter,
          },

          updateData,

          {
            returnDocument: "after",
            runValidators: true,
          }
        );

      if (!updatedUser) {
        return res.status(409).json({
          success: false,
          message:
            "Account was changed. Please refresh and try again.",
        });
      }

      const organization =
        await getOrganization(updatedUser);

      res.set("Cache-Control", "no-store");

      return res.json({
        success: true,

        message: emailChanged
          ? "Email updated successfully. Please login again."
          : "Profile updated successfully.",

        requireLogin: emailChanged,

        user: getUserResponse(
          updatedUser,
          organization
        ),
      });

    } catch (error) {
      if (error.code === 11000) {
        return res.status(409).json({
          success: false,
          message: "Email is already in use.",
        });
      }

      if (error.name === "ValidationError") {
        return res.status(400).json({
          success: false,
          message: "Invalid profile information.",
        });
      }

      console.error(
        "Profile update error:",
        error.message
      );

      return res.status(500).json({
        success: false,
        message: "Unable to update profile.",
      });
    }
  }
);

// ========================================
// CHANGE PASSWORD
// ========================================

router.put(
  "/change-password",
  authMiddleware,
  accountUpdateLimiter,

  async (req, res) => {
    try {
      const {
        currentPassword,
        newPassword,
        confirmPassword,
      } = req.body || {};

      if (
        !isValidCurrentPassword(
          currentPassword
        ) ||
        typeof newPassword !== "string" ||
        typeof confirmPassword !== "string" ||
        !newPassword ||
        !confirmPassword
      ) {
        return res.status(400).json({
          success: false,
          message:
            "All valid password fields are required.",
        });
      }

      if (!isValidPassword(newPassword)) {
        return res.status(400).json({
          success: false,
          message:
            "New password must be at least 8 characters and at most 72 bytes.",
        });
      }

      if (newPassword !== confirmPassword) {
        return res.status(400).json({
          success: false,
          message: "New passwords do not match.",
        });
      }

      const user = await User.findOne({
        _id: req.user.id,

        organizationId:
          req.user.organizationId,

        isActive: true,
      }).select("+password");

      if (!user) {
        return res.status(401).json({
          success: false,
          message:
            "Account is unavailable. Please login again.",
        });
      }

      // Verify current password

      const isPasswordCorrect =
        await bcrypt.compare(
          currentPassword,
          user.password
        );

      if (!isPasswordCorrect) {
        return res.status(400).json({
          success: false,
          message:
            "Current password is incorrect.",
        });
      }

      // Prevent reuse of current password

      const isSamePassword =
        await bcrypt.compare(
          newPassword,
          user.password
        );

      if (isSamePassword) {
        return res.status(400).json({
          success: false,
          message:
            "New password must be different from current password.",
        });
      }

      // Hash new password

      const hashedPassword =
        await bcrypt.hash(
          newPassword,
          12
        );

      const sessionVersionFilter =
        req.user.tokenVersion === 0
          ? {
              $or: [
                { tokenVersion: 0 },
                {
                  tokenVersion: {
                    $exists: false,
                  },
                },
                { tokenVersion: null },
              ],
            }
          : {
              tokenVersion:
                req.user.tokenVersion,
            };

      // Update password and invalidate sessions

      const result = await User.updateOne(
        {
          _id: user._id,

          organizationId:
            req.user.organizationId,

          isActive: true,

          password: user.password,

          ...sessionVersionFilter,
        },

        {
          $set: {
            password: hashedPassword,

            passwordChangedAt: new Date(),
          },

          $inc: {
            tokenVersion: 1,
          },
        },

        {
          runValidators: true,
        }
      );

      if (result.modifiedCount !== 1) {
        return res.status(409).json({
          success: false,
          message:
            "Account or password was changed. Please login again.",
        });
      }

      res.set("Cache-Control", "no-store");

      return res.json({
        success: true,

        message:
          "Password changed successfully. Please login again.",

        requireLogin: true,
      });

    } catch (error) {
      console.error(
        "Password change error:",
        error.message
      );

      return res.status(500).json({
        success: false,
        message: "Unable to change password.",
      });
    }
  }
);

module.exports = router;