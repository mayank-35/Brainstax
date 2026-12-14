const requireRole = (...allowedRoles) => {
  return (req, res, next) => {
    // Check authenticated user
    if (!req.user || !req.user.id) {
      return res.status(401).json({
        success: false,
        message: "Access denied. Please login.",
      });
    }

    // Check active account
    if (req.user.isActive !== true) {
      return res.status(403).json({
        success: false,
        message: "Your account is not active.",
      });
    }

    // Check user role
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message:
          "Access denied. You do not have permission to perform this action.",
      });
    }

    next();
  };
};

module.exports = requireRole;