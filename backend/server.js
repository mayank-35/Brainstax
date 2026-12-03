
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

if (!process.env.MONGO_URI || !process.env.JWT_SECRET) {
  console.error("Missing required environment variables");
  process.exit(1);
}

app.use(
  cors({
    origin: "http://localhost:5173",
  })
);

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
  res.send("Brainstax Backend is Running");
});

// Test API
app.get("/api/test", (req, res) => {
  res.json({
    success: true,
    message: "Brainstax API is working",
    database:
      mongoose.connection.readyState === 1
        ? "Connected"
        : "Disconnected",
  });
});

const PORT = process.env.PORT || 5000;

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => {
    console.log("MongoDB Connected Successfully");

    app.listen(PORT, () => {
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
