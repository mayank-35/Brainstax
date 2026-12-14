import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";

import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";

import {
  CalendarDays,
  Plus,
  Trophy,
  RefreshCw,
  Wallet,
  Receipt,
  RotateCcw,
  IndianRupee,
  Clock,
  CheckCircle,
  XCircle,
  ShoppingCart,
} from "lucide-react";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";

const BASE_URL = (import.meta.env.VITE_API_URL || "")
  .replace(/\/+$/, "")
  .replace(/\/api$/, "");

const API_URL = `${BASE_URL}/api/dashboard`;

const colors = [
  "#4164dc",
  "#6380e4",
  "#9caeeb",
  "#c4cff5",
  "#700ba8",
  "#b46ce5",
];

const getAuthConfig = () => ({
  headers: {
    Authorization: `Bearer ${
      localStorage.getItem("token") ||
      sessionStorage.getItem("token")
    }`,
  },
});

const currency = (value) =>
  Number(value || 0).toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  });

function groupData(items, field) {
  const counts = new Map();

  items.forEach((item) => {
    const name = item[field] || "Others";

    counts.set(name, (counts.get(name) || 0) + 1);
  });

  return Array.from(counts, ([name, value]) => ({
    name,
    value,
  })).sort((a, b) => b.value - a.value);
}

function percentageData(items) {
  const total = items.reduce(
    (sum, item) => sum + item.value,
    0
  );

  return items.map((item) => ({
    ...item,
    percentage: total
      ? Number(((item.value / total) * 100).toFixed(1))
      : 0,
  }));
}

// ========================================
// COMMON DASHBOARD COMPONENTS
// ========================================

function Card({ title, children }) {
  return (
    <div className="bg-white border border-gray-200 rounded-xl p-5">

      <div className="flex items-center justify-between mb-5">
        <h3 className="font-semibold text-sm">
          {title}
        </h3>

        <span className="text-xs bg-purple-50 px-2 py-1 rounded text-purple-700">
          Sales
        </span>
      </div>

      {children}

    </div>
  );
}

function EmptyData() {
  return (
    <div className="text-center text-sm text-gray-400 py-10">
      No data available
    </div>
  );
}

// Financial metric card

function FinancialCard({
  title,
  value,
  description,
  icon: Icon,
  color,
  onClick,
}) {
  const themes = {
    purple: "bg-purple-50 text-purple-700",
    green: "bg-green-50 text-green-700",
    red: "bg-red-50 text-red-600",
    orange: "bg-orange-50 text-orange-600",
    blue: "bg-blue-50 text-blue-700",
  };

  return (
    <button
      onClick={onClick}
      className="w-full text-left bg-white border border-gray-200 rounded-xl p-5 hover:border-purple-300 hover:shadow-sm transition-all cursor-pointer"
    >

      <div className="flex items-center justify-between gap-3">

        <p className="text-sm text-gray-500">
          {title}
        </p>

        <div
          className={`p-2.5 rounded-lg ${
            themes[color] || themes.purple
          }`}
        >
          <Icon size={20} />
        </div>

      </div>

      <h2 className="text-xl font-semibold mt-3 break-words">
        {value}
      </h2>

      <p className="text-xs text-gray-400 mt-3">
        {description}
      </p>

    </button>
  );
}

// Status metric card

function StatusCard({
  title,
  value,
  icon: Icon,
  color,
  onClick,
}) {
  const themes = {
    green: "bg-green-50 border-green-100 text-green-700",
    orange: "bg-orange-50 border-orange-100 text-orange-700",
    red: "bg-red-50 border-red-100 text-red-700",
    purple: "bg-purple-50 border-purple-100 text-purple-700",
    blue: "bg-blue-50 border-blue-100 text-blue-700",
  };

  return (
    <button
      onClick={onClick}
      className={`text-left border rounded-xl p-4 cursor-pointer hover:opacity-80 transition-all ${
        themes[color] || themes.purple
      }`}
    >

      <div className="flex items-center justify-between gap-2">

        <p className="text-xs font-medium">
          {title}
        </p>

        <Icon size={17} />

      </div>

      <h2 className="text-2xl font-semibold mt-3">
        {value}
      </h2>

    </button>
  );
}

function ProgressList({ data }) {
  if (!data.length) return <EmptyData />;

  return (
    <div className="space-y-5">

      {percentageData(data).map((item) => (

        <div key={item.name}>

          <div className="flex justify-between text-xs mb-2">

            <span className="font-medium">
              {item.name}
            </span>

            <span className="text-gray-400">
              {item.percentage}%
            </span>

          </div>

          <div className="h-3 bg-purple-100 rounded-full overflow-hidden">

            <div
              className="h-full bg-gradient-to-r from-purple-800 to-purple-500"
              style={{
                width: `${item.percentage}%`,
              }}
            />

          </div>

        </div>

      ))}

    </div>
  );
}

function DonutChart({ data }) {
  if (
    !data.length ||
    !data.some((item) => item.value > 0)
  ) {
    return <EmptyData />;
  }

  const chartData = percentageData(data);

  return (
    <div>

      <div className="h-44">

        <ResponsiveContainer width="100%" height="100%">

          <PieChart>

            <Pie
              data={chartData}
              dataKey="value"
              nameKey="name"
              innerRadius={50}
              outerRadius={80}
              stroke="none"
            >

              {chartData.map((item, index) => (

                <Cell
                  key={item.name}
                  fill={colors[index % colors.length]}
                />

              ))}

            </Pie>

            <Tooltip />

          </PieChart>

        </ResponsiveContainer>

      </div>

      <div className="flex flex-wrap gap-3 mt-3">

        {chartData.map((item, index) => (

          <div
            key={item.name}
            className="flex items-center gap-1 text-xs text-gray-500"
          >

            <span
              className="w-2.5 h-2.5"
              style={{
                backgroundColor:
                  colors[index % colors.length],
              }}
            />

            {item.name} {item.percentage}%

          </div>

        ))}

      </div>

    </div>
  );
}

// ========================================
// MAIN DASHBOARD
// ========================================

export default function Dashboard() {

  const navigate = useNavigate();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showCreate, setShowCreate] = useState(false);

  async function fetchDashboard() {
    setLoading(true);
    setError("");

    try {
      const response = await axios.get(
        API_URL,
        getAuthConfig()
      );

      setData(response.data);

    } catch (err) {

      setError(
        err.response?.data?.message ||
        "Failed to load dashboard data."
      );

    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchDashboard();
  }, []);

  // ========================================
  // DATABASE DATA
  // ========================================

  const summary = data?.summary || {};

  const leads = data?.leads || [];
  const salesOrders = data?.salesOrders || [];
  const salesBilling = data?.salesBilling || [];
  const salesReturns = data?.salesReturns || [];
  const rentalOrders = data?.rentalOrders || [];
  const rentalMovements = data?.rentalMovements || [];
  const contacts = data?.contacts || [];
  const serviceTickets = data?.serviceTickets || [];

  // ========================================
  // LEAD METRICS
  // ========================================

  const metrics = [
    {
      title: "Total Leads",
      value: summary.totalLeads || 0,
      route: "/leads",
    },
    {
      title: "Won",
      value: summary.wonLeads || 0,
      route: "/lead-overview",
    },
    {
      title: "Lost",
      value: summary.lostLeads || 0,
      route: "/lead-overview",
    },
    {
      title: "Won Order Value",
      value: currency(summary.wonValue),
      route: "/leads",
    },
    {
      title: "Lost Order Value",
      value: currency(summary.lostValue),
      route: "/leads",
    },
    {
      title: "Lead Conversion Rate",
      value: `${summary.conversionRate || 0}%`,
      route: "/lead-overview",
    },
  ];

  // ========================================
  // FINANCIAL METRICS
  // ========================================

  const financialMetrics = [
    {
      title: "Total Invoice Amount",
      value: currency(summary.totalInvoiceAmount),
      description: "Total active invoices including GST",
      icon: Receipt,
      color: "purple",
      route: "/sales-billing",
    },
    {
      title: "Total Received",
      value: currency(summary.totalReceivedAmount),
      description: "Recorded payments before refunds",
      icon: Wallet,
      color: "green",
      route: "/sales-billing",
    },
    {
      title: "Total Refunded",
      value: currency(summary.totalRefundedAmount),
      description: "Completed customer refunds",
      icon: RotateCcw,
      color: "red",
      route: "/sales-returns",
    },
    {
      title: "Net Received",
      value: currency(summary.totalNetReceivedAmount),
      description: "Received amount after completed refunds",
      icon: IndianRupee,
      color: "green",
      route: "/sales-billing",
    },
    {
      title: "Pending Payments",
      value: currency(summary.totalPendingPaymentAmount),
      description: "Outstanding invoice payments",
      icon: Clock,
      color: "orange",
      route: "/sales-billing",
    },
    {
      title: "Pending Refunds",
      value: currency(summary.totalPendingRefundAmount),
      description: "Approved refunds awaiting completion",
      icon: RotateCcw,
      color: "orange",
      route: "/sales-returns",
    },
  ];

  // ========================================
  // SALES ORDER APPROVAL METRICS
  // ========================================

  const approvalMetrics = [
    {
      title: "Approved Orders",
      value: summary.approvedSalesOrders || 0,
      icon: CheckCircle,
      color: "green",
    },
    {
      title: "Pending Approval",
      value: summary.pendingSalesOrders || 0,
      icon: Clock,
      color: "orange",
    },
    {
      title: "Rejected Orders",
      value: summary.rejectedSalesOrders || 0,
      icon: XCircle,
      color: "red",
    },
  ];

  // ========================================
  // SALES RETURN METRICS
  // ========================================

  const returnMetrics = [
    {
      title: "Total Returns",
      value: summary.totalSalesReturns || 0,
      icon: RotateCcw,
      color: "purple",
    },
    {
      title: "Approved Returns",
      value: summary.approvedReturns || 0,
      icon: CheckCircle,
      color: "green",
    },
    {
      title: "Pending Returns",
      value: summary.pendingReturns || 0,
      icon: Clock,
      color: "orange",
    },
    {
      title: "Rejected Returns",
      value: summary.rejectedReturns || 0,
      icon: XCircle,
      color: "red",
    },
  ];

  // ========================================
  // CHART DATA
  // ========================================

  const locations = groupData(leads, "location");

  const meters = groupData(
    rentalMovements,
    "status"
  );

  const products = groupData(
    salesOrders,
    "product"
  );

  const customers = groupData(
    salesOrders,
    "customer"
  );

  const contactTypes = groupData(
    contacts,
    "type"
  );

  const ticketStatuses = groupData(
    serviceTickets,
    "status"
  );

  const returnStatuses = groupData(
    salesReturns,
    "approvalStatus"
  );

  const refundStatuses = groupData(
    salesReturns,
    "refundStatus"
  );

  const performance = [
    {
      name: "Leads",
      total: leads.length,
      completed: leads.filter(
        (item) => item.status === "Won"
      ).length,
    },
    {
      name: "Sales",
      total: salesOrders.length,
      completed: salesOrders.filter(
        (item) => item.status === "Completed"
      ).length,
    },
    {
      name: "Rentals",
      total: rentalOrders.length,
      completed: rentalOrders.filter(
        (item) => item.status === "Returned"
      ).length,
    },
    {
      name: "Returns",
      total: salesReturns.length,
      completed: salesReturns.filter(
        (item) =>
          item.approvalStatus === "Approved" &&
          item.refundStatus === "Refunded"
      ).length,
    },
    {
      name: "Tickets",
      total: serviceTickets.length,
      completed: serviceTickets.filter(
        (item) =>
          item.status === "Resolved" ||
          item.status === "Closed"
      ).length,
    },
  ];

  // ========================================
  // MODULE OVERVIEW
  // ========================================

  const moduleStats = [
    {
      name: "Sales Orders",
      value: salesOrders.length,
      route: "/sales-orders",
    },
    {
      name: "Invoices",
      value: salesBilling.length,
      route: "/sales-billing",
    },
    {
      name: "Sales Returns",
      value: salesReturns.length,
      route: "/sales-returns",
    },
    {
      name: "Rental Orders",
      value: rentalOrders.length,
      route: "/rental-orders",
    },
    {
      name: "Rental Movements",
      value: rentalMovements.length,
      route: "/rental-movement",
    },
    {
      name: "Contacts",
      value: contacts.length,
      route: "/contacts",
    },
    {
      name: "Service Tickets",
      value: serviceTickets.length,
      route: "/service-tickets",
    },
  ];

  // ========================================
  // PAYMENT FOLLOW UP
  // ========================================

  const today = new Date();

  const todayDate = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0"),
  ].join("-");

  const nextWeek = new Date(today);

  nextWeek.setDate(nextWeek.getDate() + 7);

  const nextWeekDate = [
    nextWeek.getFullYear(),
    String(nextWeek.getMonth() + 1).padStart(2, "0"),
    String(nextWeek.getDate()).padStart(2, "0"),
  ].join("-");

  const pendingInvoices = salesBilling.filter(
    (item) =>
      item.status !== "Paid" &&
      item.status !== "Cancelled"
  );

  const dueToday = pendingInvoices.filter(
    (item) =>
      String(item.dueDate || "").slice(0, 10) ===
      todayDate
  ).length;

  const overdue = pendingInvoices.filter(
    (item) =>
      item.dueDate &&
      String(item.dueDate).slice(0, 10) < todayDate
  ).length;

  const dueThisWeek = pendingInvoices.filter(
    (item) => {
      const date = String(
        item.dueDate || ""
      ).slice(0, 10);

      return (
        date > todayDate &&
        date <= nextWeekDate
      );
    }
  ).length;

  // ========================================
  // RECENT ACTIVITIES
  // ========================================

  const recentActivities = [
    ...leads.map((item) => ({
      id: item._id,
      title: "Lead added",
      name: item.name,
      date: item.createdAt,
      route: "/leads",
    })),

    ...salesOrders.map((item) => ({
      id: item._id,
      title: "Sales order created",
      name: item.customer,
      date: item.createdAt,
      route: "/sales-orders",
    })),

    ...salesBilling.map((item) => ({
      id: item._id,
      title: "Sales invoice created",
      name: item.customer,
      date: item.createdAt,
      route: "/sales-billing",
    })),

    ...salesReturns.map((item) => ({
      id: item._id,
      title: "Sales return created",
      name: item.customer,
      date: item.createdAt,
      route: "/sales-returns",
    })),

    ...salesReturns
      .filter((item) => item.approvedAt)
      .map((item) => ({
        id: item._id,
        title: "Sales return approved",
        name: item.customer,
        date: item.approvedAt,
        route: "/sales-returns",
      })),

    ...salesReturns
      .filter(
        (item) =>
          item.refundStatus === "Refunded" &&
          item.refundedAt
      )
      .map((item) => ({
        id: item._id,
        title: "Refund completed",
        name: `${item.customer} — ${currency(
          item.refundAmount
        )}`,
        date: item.refundedAt,
        route: "/sales-returns",
      })),

    ...rentalOrders.map((item) => ({
      id: item._id,
      title: "Rental order created",
      name: item.customer,
      date: item.createdAt,
      route: "/rental-orders",
    })),

    ...serviceTickets.map((item) => ({
      id: item._id,
      title: "Service ticket created",
      name: item.subject,
      date: item.createdAt,
      route: "/service-tickets",
    })),

    ...contacts.map((item) => ({
      id: item._id,
      title: "Contact added",
      name: item.name,
      date: item.createdAt,
      route: "/contacts",
    })),
  ]
    .filter(
      (item) =>
        item.date &&
        !Number.isNaN(new Date(item.date).getTime())
    )
    .sort(
      (a, b) =>
        new Date(b.date) - new Date(a.date)
    )
    .slice(0, 7);

  // ========================================
  // CREATE NEW MENU
  // ========================================

  const createOptions = [
    ["New Lead", "/leads"],
    ["Sales Order", "/sales-orders"],
    ["Sales Invoice", "/sales-billing"],
    ["Sales Return", "/sales-returns"],
    ["Rental Order", "/rental-orders"],
    ["Rental Movement", "/rental-movement"],
    ["New Contact", "/contacts"],
    ["Service Ticket", "/service-tickets"],
  ];

  // ========================================
  // DASHBOARD UI
  // ========================================

  return (
    <div className="flex min-h-screen bg-[#f4f5f9] text-gray-800">

      <Sidebar />

      <div className="flex-1 min-w-0">

        <Navbar />

        <main className="p-6">

          {/* Dashboard Heading */}

          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">

            <div>

              <h1 className="text-2xl font-semibold">
                Dashboard
              </h1>

              <p className="text-sm text-gray-500 mt-2">
                Track leads, monitor performance, and stay on
                top of your sales operations — all in one place.
              </p>

            </div>

            <div className="relative">

              <button
                onClick={() =>
                  setShowCreate(!showCreate)
                }
                className="flex items-center gap-2 bg-[#700ba8] text-white px-4 py-2 rounded-lg text-sm cursor-pointer"
              >
                <Plus size={16} />
                Create New
              </button>

              {showCreate && (

                <div className="absolute right-0 top-12 bg-white border border-gray-200 rounded-xl shadow-lg w-52 z-30 overflow-hidden">

                  {createOptions.map(([name, route]) => (

                    <button
                      key={name}
                      onClick={() => {
                        setShowCreate(false);
                        navigate(route);
                      }}
                      className="block w-full text-left px-4 py-3 text-sm hover:bg-purple-50 cursor-pointer"
                    >
                      {name}
                    </button>

                  ))}

                </div>

              )}

            </div>

          </div>

          {error && (

            <div className="bg-red-50 border border-red-200 text-red-600 rounded-lg p-4 mb-5">
              {error}
            </div>

          )}

          {loading ? (

            <div className="bg-white rounded-xl p-12 text-center text-purple-700">
              Loading dashboard data...
            </div>

          ) : !data ? (

            <div className="bg-white rounded-xl p-12 text-center">

              <p className="text-gray-500 mb-4">
                Dashboard data unavailable.
              </p>

              <button
                onClick={fetchDashboard}
                className="bg-[#700ba8] text-white px-4 py-2 rounded-lg"
              >
                Try Again
              </button>

            </div>

          ) : (

            <div className="bg-white border border-purple-200 rounded-2xl p-5">

              {/* Quick Metrics */}

              <div className="flex flex-wrap items-center justify-between gap-3 mb-5">

                <div className="flex items-center gap-5">

                  <h2 className="font-bold text-lg">
                    Quick Metrics
                  </h2>

                  <span className="flex items-center gap-2 border border-gray-200 rounded-lg px-3 py-2 text-sm">

                    <CalendarDays
                      size={16}
                      className="text-purple-700"
                    />

                    All Time

                  </span>

                </div>

                <button
                  onClick={fetchDashboard}
                  className="flex items-center gap-2 border border-purple-200 text-purple-700 px-3 py-2 rounded-lg text-sm cursor-pointer"
                >
                  <RefreshCw size={15} />
                  Refresh
                </button>

              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 mb-6">

                {metrics.map((item) => (

                  <div
                    key={item.title}
                    className="border border-gray-200 rounded-xl p-5"
                  >

                    <p className="text-sm text-gray-500">
                      {item.title} →
                    </p>

                    <h2 className="text-xl font-semibold mt-3">
                      {item.value}
                    </h2>

                    <div className="flex items-center justify-between mt-3">

                      <span className="flex items-center gap-1 text-xs text-green-600">

                        <span className="w-2 h-2 rounded-full bg-green-500" />

                        Database data

                      </span>

                      <button
                        onClick={() => navigate(item.route)}
                        className="bg-[#700ba8] text-white text-xs px-3 py-2 rounded-md cursor-pointer"
                      >
                        View All
                      </button>

                    </div>

                  </div>

                ))}

              </div>

              {/* Financial Overview */}

              <div className="mb-6">

                <div className="flex items-center gap-2 mb-4">

                  <Wallet
                    size={21}
                    className="text-purple-700"
                  />

                  <h2 className="font-bold text-lg">
                    Sales & Financial Overview
                  </h2>

                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">

                  {financialMetrics.map((item) => (

                    <FinancialCard
                      key={item.title}
                      {...item}
                      onClick={() => navigate(item.route)}
                    />

                  ))}

                </div>

                {/* Projected Net Received */}

                <div className="mt-3 bg-purple-50 border border-purple-100 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">

                  <div>

                    <p className="text-sm font-semibold text-purple-800">
                      Projected Net Received
                    </p>

                    <p className="text-xs text-gray-500 mt-1">
                      Expected balance after completing all
                      approved pending refunds.
                    </p>

                  </div>

                  <h2 className="text-xl font-semibold text-purple-800">
                    {currency(
                      summary.projectedNetReceivedAmount
                    )}
                  </h2>

                </div>

              </div>

              {/* Sales Order Approval */}

              <div className="mb-6">

                <div className="flex items-center gap-2 mb-4">

                  <ShoppingCart
                    size={21}
                    className="text-purple-700"
                  />

                  <h2 className="font-bold text-lg">
                    Sales Order Approval
                  </h2>

                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">

                  {approvalMetrics.map((item) => (

                    <StatusCard
                      key={item.title}
                      {...item}
                      onClick={() =>
                        navigate("/sales-orders")
                      }
                    />

                  ))}

                </div>

              </div>

              {/* Sales Return Summary */}

              <div className="mb-6">

                <div className="flex flex-wrap items-center justify-between gap-3 mb-4">

                  <div className="flex items-center gap-2">

                    <RotateCcw
                      size={21}
                      className="text-purple-700"
                    />

                    <h2 className="font-bold text-lg">
                      Sales Return Summary
                    </h2>

                  </div>

                  <button
                    onClick={() =>
                      navigate("/sales-returns")
                    }
                    className="text-xs bg-[#700ba8] text-white px-3 py-2 rounded-lg cursor-pointer"
                  >
                    View Sales Returns
                  </button>

                </div>

                <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">

                  {returnMetrics.map((item) => (

                    <StatusCard
                      key={item.title}
                      {...item}
                      onClick={() =>
                        navigate("/sales-returns")
                      }
                    />

                  ))}

                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-3">

                  {[
                    [
                      "Returned Quantity",
                      summary.totalReturnedQuantity || 0,
                    ],
                    [
                      "Completed Refunds",
                      summary.completedRefunds || 0,
                    ],
                    [
                      "Pending Refund Requests",
                      summary.pendingRefunds || 0,
                    ],
                  ].map(([name, value]) => (

                    <div
                      key={name}
                      className="border border-gray-200 rounded-xl p-4"
                    >

                      <p className="text-xs text-gray-500">
                        {name}
                      </p>

                      <h3 className="text-xl font-semibold text-purple-700 mt-2">
                        {value}
                      </h3>

                    </div>

                  ))}

                </div>

              </div>

              {/* Module Overview */}

              <h2 className="font-bold text-lg mb-4">
                Module Overview
              </h2>

              <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3 mb-6">

                {moduleStats.map((item) => (

                  <button
                    key={item.name}
                    onClick={() => navigate(item.route)}
                    className="text-left bg-purple-50 border border-purple-100 rounded-xl p-4 hover:bg-purple-100 cursor-pointer"
                  >

                    <p className="text-xs text-purple-600">
                      {item.name}
                    </p>

                    <h2 className="text-2xl font-semibold text-purple-800 mt-2">
                      {item.value}
                    </h2>

                  </button>

                ))}

              </div>

              {/* Existing Charts */}

              <div className="grid grid-cols-1 xl:grid-cols-3 gap-3 mb-4">

                <Card title="Top Locations">
                  <ProgressList data={locations} />
                </Card>

                <Card title="Rental Movement Summary">
                  <DonutChart data={meters} />
                </Card>

                <Card title="Sales Performance">

                  <div className="h-56">

                    <ResponsiveContainer width="100%" height="100%">

                      <BarChart data={performance}>

                        <CartesianGrid strokeDasharray="3 3" />

                        <XAxis
                          dataKey="name"
                          tick={{ fontSize: 10 }}
                        />

                        <YAxis
                          allowDecimals={false}
                          tick={{ fontSize: 10 }}
                        />

                        <Tooltip />

                        <Legend />

                        <Bar
                          dataKey="total"
                          name="Total"
                          fill="#b5b5b5"
                        />

                        <Bar
                          dataKey="completed"
                          name="Completed"
                          fill="#700ba8"
                        />

                      </BarChart>

                    </ResponsiveContainer>

                  </div>

                </Card>

              </div>

              {/* Return and Refund Charts */}

              <div className="grid grid-cols-1 xl:grid-cols-3 gap-3 mb-4">

                <Card title="Sales Return Status">
                  <DonutChart data={returnStatuses} />
                </Card>

                <Card title="Refund Status">
                  <DonutChart data={refundStatuses} />
                </Card>

                <Card title="Payment & Refund Overview">

                  <div className="space-y-3">

                    {[
                      {
                        name: "Total Received",
                        value: summary.totalReceivedAmount,
                        color: "text-green-700",
                      },
                      {
                        name: "Completed Refunds",
                        value: summary.totalRefundedAmount,
                        color: "text-red-600",
                      },
                      {
                        name: "Pending Refunds",
                        value: summary.totalPendingRefundAmount,
                        color: "text-orange-600",
                      },
                    ].map((item) => (

                      <div
                        key={item.name}
                        className="flex flex-wrap justify-between gap-2 border-b border-gray-100 pb-3 text-sm"
                      >

                        <span className="text-gray-500">
                          {item.name}
                        </span>

                        <span
                          className={`font-semibold ${item.color}`}
                        >
                          {currency(item.value)}
                        </span>

                      </div>

                    ))}

                    <div className="bg-purple-50 rounded-lg p-4">

                      <p className="text-xs text-purple-700">
                        Net Received
                      </p>

                      <h3 className="text-xl font-semibold text-purple-800 mt-2">
                        {currency(
                          summary.totalNetReceivedAmount
                        )}
                      </h3>

                    </div>

                  </div>

                </Card>

              </div>

              {/* Leaderboards */}

              <div className="grid grid-cols-1 xl:grid-cols-3 gap-3 mb-4">

                <Card title="Customer Leaderboard">

                  <p className="text-xs text-gray-400 mb-3">
                    MOST ACTIVE
                  </p>

                  {!customers.length && <EmptyData />}

                  {customers.slice(0, 5).map((item) => (

                    <div
                      key={item.name}
                      className="flex justify-between bg-purple-50 rounded-lg p-3 mb-2 text-sm"
                    >

                      <span>{item.name}</span>

                      <span className="text-purple-700">
                        {item.value} Orders
                      </span>

                    </div>

                  ))}

                  <p className="text-xs text-gray-400 mt-6 mb-3">
                    ORDER PERFORMANCE
                  </p>

                  {!products.length && <EmptyData />}

                  {products.slice(0, 5).map((item) => (

                    <div
                      key={item.name}
                      className="flex justify-between bg-purple-50 rounded-lg p-3 mb-2 text-sm"
                    >

                      <span>{item.name}</span>

                      <span className="text-purple-700">
                        {item.value} Orders
                      </span>

                    </div>

                  ))}

                </Card>

                {/* Recent Activities */}

                <Card title="Recent Activities">

                  {!recentActivities.length && <EmptyData />}

                  {recentActivities.map((item, index) => (

                    <button
                      key={`${item.id}-${index}`}
                      onClick={() => navigate(item.route)}
                      className="block w-full text-left border-b border-gray-100 py-3 hover:bg-purple-50 cursor-pointer"
                    >

                      <div className="flex justify-between gap-2">

                        <p className="text-sm font-medium">
                          {item.title}
                        </p>

                        <span className="text-xs text-gray-400">
                          {String(
                            item.date || ""
                          ).slice(0, 10)}
                        </span>

                      </div>

                      <p className="text-xs text-purple-700 mt-2">
                        {item.name}
                      </p>

                    </button>

                  ))}

                </Card>

                <div className="space-y-3">

                  <Card title="Top Products">
                    <DonutChart data={products} />
                  </Card>

                  <Card title="Contact Categories">
                    <ProgressList data={contactTypes} />
                  </Card>

                </div>

              </div>

              {/* Payment and Service Tickets */}

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 mb-4">

                <Card title="Payment Follow Up">

                  <div className="grid grid-cols-3 gap-3">

                    {[
                      ["Due Today", dueToday],
                      ["Next 7 Days", dueThisWeek],
                      ["Overdue", overdue],
                    ].map(([name, value]) => (

                      <div
                        key={name}
                        className="bg-purple-50 rounded-lg p-4"
                      >

                        <p className="text-xs text-purple-600">
                          {name}
                        </p>

                        <h3 className="text-xl mt-2">
                          {value}
                        </h3>

                      </div>

                    ))}

                  </div>

                  <button
                    onClick={() =>
                      navigate("/sales-billing")
                    }
                    className="border border-purple-500 text-purple-700 rounded-lg p-2 text-xs mt-4 cursor-pointer"
                  >
                    Pending Invoices → {pendingInvoices.length}
                  </button>

                </Card>

                <Card title="Service Ticket Summary">

                  <ProgressList data={ticketStatuses} />

                  <button
                    onClick={() =>
                      navigate("/service-tickets")
                    }
                    className="border border-purple-500 text-purple-700 rounded-lg p-2 text-xs mt-4 cursor-pointer"
                  >
                    View Service Tickets
                  </button>

                </Card>

              </div>

              {/* Rewards */}

              <div className="bg-gradient-to-r from-purple-800 to-fuchsia-600 text-white rounded-xl p-6 flex items-center justify-between gap-4">

                <div>

                  <h2 className="font-bold text-lg">
                    Sales Achievement Rewards
                  </h2>

                  <p className="text-sm mt-2">
                    Earn 10 points for every deal won.
                  </p>

                  <h3 className="text-3xl font-bold mt-4">
                    {(summary.wonLeads || 0) * 10} Points
                  </h3>

                  <p className="text-sm mt-2">
                    Total Deals Won: {summary.wonLeads || 0}
                  </p>

                </div>

                <Trophy
                  size={80}
                  className="text-yellow-300 shrink-0"
                />

              </div>

            </div>

          )}

        </main>

        <footer className="bg-white px-6 py-4 text-xs text-gray-500 flex justify-between">

          <span>
            © Brainstax 2026 | All Rights Reserved
          </span>

          <span className="text-purple-700">
            Terms & Conditions | Privacy Policy
          </span>

        </footer>

      </div>

    </div>
  );
}