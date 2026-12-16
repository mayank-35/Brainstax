const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const { rateLimit } = require("express-rate-limit");

require("dotenv").config();

// ========================================
// ENVIRONMENT VALIDATION
// ========================================

if (!process.env.MONGO_URI || !process.env.JWT_SECRET) {
  console.error("Missing required environment variables");
  process.exit(1);
}

const isProduction =
  process.env.NODE_ENV === "production";

// ========================================
// IMPORT ROUTES
// ========================================

const authRoutes = require("./routes/authRoutes");
const userRoutes = require("./routes/userRoutes");
const leadRoutes = require("./routes/leadRoutes");
const salesOrderRoutes = require("./routes/salesOrderRoutes");
const salesBillingRoutes = require("./routes/salesBillingRoutes");
const salesReturnRoutes = require("./routes/salesReturnRoutes");
const rentalOrderRoutes = require("./routes/rentalOrderRoutes");
const rentalMovementRoutes = require("./routes/rentalMovementRoutes");
const contactRoutes = require("./routes/contactRoutes");
const serviceTicketRoutes = require("./routes/serviceTicketRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");
const quotationRoutes = require("./routes/quotationRoutes");

// ========================================
// INITIALIZE EXPRESS
// ========================================

const app = express();

app.disable("x-powered-by");

// Enable only when deployed behind a trusted proxy

if (process.env.TRUST_PROXY === "1") {
  app.set("trust proxy", 1);
}

// ========================================
// SECURITY HEADERS
// ========================================

app.use((req, res, next) => {
  res.setHeader(
    "X-Content-Type-Options",
    "nosniff"
  );

  res.setHeader(
    "X-Frame-Options",
    "DENY"
  );

  res.setHeader(
    "Referrer-Policy",
    "no-referrer"
  );

  res.setHeader(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()"
  );

  next();
});

// ========================================
// ALLOWED FRONTEND URLS
// ========================================

const allowedOrigins = [
  ...(!isProduction
    ? [
        "http://localhost:5173",
        "http://localhost:4173",
      ]
    : []),

  process.env.FRONTEND_URL || "https://brainstax-pz4b.vercel.app",
]
  .filter(Boolean)
  .map((url) =>
    url.trim().replace(/\/+$/, "")
  );

// ========================================
// CORS CONFIGURATION
// ========================================

app.use(
  cors({
    origin: function (origin, callback) {
      if (
        !origin ||
        allowedOrigins.includes(origin)
      ) {
        return callback(null, true);
      }

      return callback(
        new Error("Origin not allowed by CORS")
      );
    },

    methods: [
      "GET",
      "POST",
      "PUT",
      "PATCH",
      "DELETE",
      "OPTIONS",
    ],

    allowedHeaders: [
      "Content-Type",
      "Authorization",
    ],
  })
);

// ========================================
// GENERAL API RATE LIMITER
// ========================================

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,

  limit: 1000,

  standardHeaders: "draft-7",

  legacyHeaders: false,

  handler: (req, res) => {
    return res.status(429).json({
      success: false,

      message:
        "Too many requests. Please try again later.",
    });
  },
});

// ========================================
// LOGIN RATE LIMITER
// ========================================

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,

  limit: 10,

  standardHeaders: "draft-7",

  legacyHeaders: false,

  skipSuccessfulRequests: true,

  handler: (req, res) => {
    return res.status(429).json({
      success: false,

      message:
        "Too many login attempts. Please try again after 15 minutes.",
    });
  },
});

// ========================================
// PASSWORD CHANGE RATE LIMITER
// ========================================

const passwordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,

  limit: 10,

  standardHeaders: "draft-7",

  legacyHeaders: false,

  handler: (req, res) => {
    return res.status(429).json({
      success: false,

      message:
        "Too many password change attempts. Please try again later.",
    });
  },
});

// ========================================
// REGISTRATION RATE LIMITER
// ========================================

const registerLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,

  limit: 5,

  standardHeaders: "draft-7",

  legacyHeaders: false,

  handler: (req, res) => {
    return res.status(429).json({
      success: false,

      message:
        "Too many registration attempts.",
    });
  },
});

// ========================================
// APPLY SECURITY MIDDLEWARE
// ========================================

app.use("/api", apiLimiter);

app.post("/api/auth/login", loginLimiter);

app.post("/api/auth/register", registerLimiter);

app.put(
  "/api/auth/change-password",
  passwordLimiter
);

// ========================================
// REQUEST BODY LIMIT
// ========================================

app.use(
  express.json({
    limit: "1mb",
  })
);

// Prevent caching of private API responses

app.use("/api", (req, res, next) => {
  res.setHeader(
    "Cache-Control",
    "no-store"
  );

  next();
});

// ========================================
// AUTHENTICATION ROUTES
// ========================================

app.use("/api/auth", authRoutes);

// ========================================
// USER MANAGEMENT ROUTES
// ========================================

app.use("/api/users", userRoutes);

// ========================================
// LEADS ROUTES
// ========================================

app.use("/api/leads", leadRoutes);

// ========================================
// QUOTATION ROUTES
// ========================================

app.use("/api/quotations", quotationRoutes);
app.use("/api/products", require("./routes/productRoutes"));
app.use("/api/proformas", require("./routes/proformaRoutes"));
app.use("/api/companies", require("./routes/companyRoutes"));
app.use("/api/tasks", require("./routes/taskRoutes"));

// ========================================
// SALES ORDER ROUTES
// ========================================

app.use("/api/sales-orders", salesOrderRoutes);

// ========================================
// SALES BILLING ROUTES
// ========================================

app.use("/api/sales-billing", salesBillingRoutes);

// ========================================
// SALES RETURN ROUTES
// ========================================

app.use("/api/sales-returns", salesReturnRoutes);

// ========================================
// RENTAL ORDER ROUTES
// ========================================

app.use("/api/rental-orders", rentalOrderRoutes);

// ========================================
// RENTAL MOVEMENT ROUTES
// ========================================

app.use(
  "/api/rental-movements",
  rentalMovementRoutes
);

// ========================================
// CONTACT ROUTES
// ========================================

app.use("/api/contacts", contactRoutes);

// ========================================
// SERVICE TICKET ROUTES
// ========================================

app.use(
  "/api/service-tickets",
  serviceTicketRoutes
);

// ========================================
// DASHBOARD ROUTES
// ========================================

app.use("/api/dashboard", dashboardRoutes);

// ========================================
// HOME ROUTE
// ========================================

app.get("/", (req, res) => {
  res.json({
    success: true,

    message: "Brainstax Backend is Running",
  });
});

// ========================================
// HEALTH CHECK API
// ========================================

app.get("/api/test", (req, res) => {
  const connected =
    mongoose.connection.readyState === 1;

  res.status(connected ? 200 : 503).json({
    success: connected,

    message: connected
      ? "Brainstax API is working"
      : "Database unavailable",

    database: connected
      ? "Connected"
      : "Disconnected",
  });
});

// ========================================
// UNKNOWN API ROUTES
// ========================================

app.use((req, res) => {
  res.status(404).json({
    success: false,

    message: "Route not found",
  });
});

// ========================================
// GLOBAL ERROR HANDLER
// ========================================

app.use((error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  console.error(
    "Server Error:",
    isProduction ? error.name : error.message
  );

  // CORS Error

  if (
    error.message === "Origin not allowed by CORS"
  ) {
    return res.status(403).json({
      success: false,

      message: "Origin not allowed",
    });
  }

  // Request Body Too Large

  if (
    error.type === "entity.too.large" ||
    error.status === 413
  ) {
    return res.status(413).json({
      success: false,

      message: "Request body is too large",
    });
  }

  // Invalid JSON Request

  if (
    error.type === "entity.parse.failed" ||
    error.status === 400
  ) {
    return res.status(400).json({
      success: false,

      message: "Invalid request",
    });
  }

  // Internal Server Error

  return res.status(500).json({
    success: false,

    message: "Internal server error",
  });
});

// ========================================
// SERVER PORT
// ========================================

const PORT = process.env.PORT || 5000;

// ========================================
// CONNECT DATABASE AND START SERVER
// ========================================

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => {
    console.log(
      "MongoDB Connected Successfully"
    );

    app.listen(PORT, process.env.BIND_HOST || "0.0.0.0", () => {
      console.log(
        `Brainstax Server running on port ${PORT}`
      );

      console.log(
        `Environment: ${
          isProduction
            ? "Production"
            : "Development"
        }`
      );
    });
  })
  .catch((error) => {
    console.error(
      "MongoDB Connection Failed:",
      isProduction ? error.name : error.message
    );

    process.exit(1);
  });
