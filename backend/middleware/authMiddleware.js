const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

const User = require("../models/User");
const Organization = require("../models/Organization");

const authMiddleware = async (req, res, next) => {
  const authorization = req.headers.authorization;

  // ========================================
  // VERIFY AUTHORIZATION HEADER
  // ========================================

  if (
    typeof authorization !== "string" ||
    !authorization.startsWith("Bearer ")
  ) {
    return res.status(401).json({
      success: false,
      message: "Access denied. Please login.",
    });
  }

  const token = authorization.slice(7).trim();

  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Authentication token is required.",
    });
  }

  // ========================================
  // VERIFY JWT CONFIGURATION
  // ========================================

  if (!process.env.JWT_SECRET) {
    console.error("JWT_SECRET is not configured.");

    return res.status(500).json({
      success: false,
      message: "Authentication configuration error.",
    });
  }

  // ========================================
  // VERIFY JWT TOKEN
  // ========================================

  let decoded;

  try {
    decoded = jwt.verify(
      token,
      process.env.JWT_SECRET,
      {
        algorithms: ["HS256"],
      }
    );
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired token.",
    });
  }

  if (
    !decoded ||
    typeof decoded !== "object" ||
    typeof decoded.id !== "string" ||
    !mongoose.isValidObjectId(decoded.id) ||
    !Number.isInteger(decoded.iat) ||
    !Number.isInteger(decoded.exp) ||
    decoded.exp <= decoded.iat ||
    decoded.iat > Math.floor(Date.now() / 1000) + 30
  ) {
    return res.status(401).json({
      success: false,
      message: "Invalid authentication token.",
    });
  }

  try {
    // ========================================
    // FETCH CURRENT USER
    // ========================================

    const user = await User.findById(decoded.id)
      .select(
        "name email role isActive organizationId passwordChangedAt tokenVersion"
      );

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "User no longer exists.",
      });
    }

    // ========================================
    // ACTIVE ACCOUNT VERIFICATION
    // ========================================

    if (user.isActive !== true) {
      return res.status(403).json({
        success: false,
        message:
          "Your account is inactive. Contact your administrator.",
      });
    }

    // ========================================
    // TOKEN VERSION VERIFICATION
    // ========================================

    const currentTokenVersion =
      user.tokenVersion ?? 0;

    const loginTokenVersion =
      decoded.tokenVersion ?? 0;

    if (
      !Number.isInteger(currentTokenVersion) ||
      currentTokenVersion < 0 ||
      !Number.isInteger(loginTokenVersion) ||
      loginTokenVersion < 0 ||
      loginTokenVersion !== currentTokenVersion
    ) {
      return res.status(401).json({
        success: false,
        message:
          "Your session has expired. Please login again.",
      });
    }

    // ========================================
    // LEGACY PASSWORD CHANGE PROTECTION
    // ========================================

    if (
      decoded.tokenVersion === undefined &&
      user.passwordChangedAt
    ) {
      const changedAt = Math.floor(
        user.passwordChangedAt.getTime() / 1000
      );

      if (decoded.iat <= changedAt) {
        return res.status(401).json({
          success: false,
          message:
            "Password changed. Please login again.",
        });
      }
    }

    // ========================================
    // ROLE VERIFICATION
    // ========================================

    const role = user.role;

    if (!["Admin", "Employee"].includes(role)) {
      return res.status(403).json({
        success: false,
        message: "Invalid user role.",
      });
    }

    // ========================================
    // ORGANIZATION MEMBERSHIP
    // ========================================

    if (
      !user.organizationId ||
      !mongoose.isValidObjectId(user.organizationId)
    ) {
      return res.status(403).json({
        success: false,
        message:
          "Your account is not linked to an organization.",
      });
    }

    const organization = await Organization.findById(
      user.organizationId
    ).select("name code isActive");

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

    // ========================================
    // ATTACH VERIFIED USER INFORMATION
    // ========================================

    req.user = {
      id: user._id.toString(),

      name: user.name,

      email: user.email,

      role,

      isActive: true,

      organizationId:
        organization._id.toString(),

      organizationName:
        organization.name,

      organizationCode:
        organization.code,

      tokenVersion:
        currentTokenVersion,

      iat: decoded.iat,

      exp: decoded.exp,
    };

    next();

  } catch (error) {
    console.error(
      "Authentication error:",
      error.message
    );

    return res.status(500).json({
      success: false,
      message: "Authentication failed.",
    });
  }
};

module.exports = authMiddleware;