
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");

require("dotenv").config();

const authRoutes = require("./routes/authRoutes");
const leadRoutes = require("./routes/leadRoutes");
const salesOrderRoutes = require("./routes/salesOrderRoutes");
const salesBillingRoutes = require("./routes/salesBillingRoutes");
const rentalOrderRoutes = require("./routes/rentalOrderRoutes");
const rentalMovementRoutes = require("./routes/rentalMovementRoutes");
const contactRoutes = require("./routes/contactRoutes");
const serviceTicketRoutes = require("./routes/serviceTicketRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");

const app = express();

// Check required environment variables
if (!process.env.MONGO_URI || !process.env.JWT_SECRET) {
  console.error("Missing required environment variables");
  process.exit(1);
}

// Allowed frontend URLs
const allowedOrigins = [
  "http://localhost:5173",
  "http://localhost:4173",
  "https://brainstax-pz4b.vercel.app",
  process.env.FRONTEND_URL,
]
  .filter(Boolean)
  .map((url) => url.trim().replace(/\/+$/, ""));

// CORS Configuration
app.use(
  cors({
    origin: function (origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(new Error("Origin not allowed by CORS"));
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

// Middleware
app.use(express.json());

// Authentication Routes
app.use("/api/auth", authRoutes);

// Leads Routes
app.use("/api/leads", leadRoutes);

// Sales Orders Routes
app.use("/api/sales-orders", salesOrderRoutes);

// Sales Billing Routes
app.use("/api/sales-billing", salesBillingRoutes);

// Rental Orders Routes
app.use("/api/rental-orders", rentalOrderRoutes);

// Rental Movement Routes
app.use("/api/rental-movements", rentalMovementRoutes);

// Contacts Routes
app.use("/api/contacts", contactRoutes);

// Service Tickets Routes
app.use("/api/service-tickets", serviceTicketRoutes);

// Dashboard Routes
app.use("/api/dashboard", dashboardRoutes);

// Home Route
app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Brainstax Backend is Running",
  });
});

// Test API
app.get("/api/test", (req, res) => {
  const connected = mongoose.connection.readyState === 1;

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

// Unknown API Routes
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found",
  });
});

// Global Error Handler
app.use((error, req, res, next) => {
  console.error(error.message);

  if (error.message === "Origin not allowed by CORS") {
    return res.status(403).json({
      success: false,
      message: "Origin not allowed",
    });
  }

  res.status(error.status === 400 ? 400 : 500).json({
    success: false,
    message: error.status === 400
      ? "Invalid request"
      : "Internal server error",
  });
});

// Server Port
const PORT = process.env.PORT || 5000;

// Connect MongoDB and Start Server
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => {
    console.log("MongoDB Connected Successfully");

    app.listen(PORT, "0.0.0.0", () => {
      console.log(
        `Brainstax Server running on port ${PORT}`
      );
    });
  })
  .catch((error) => {
    console.error(
      "MongoDB Connection Failed:",
      error.message
    );

    process.exit(1);
  });
