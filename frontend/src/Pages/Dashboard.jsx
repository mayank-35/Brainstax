import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";

import { useRecord } from "../components/recordApi";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";
import DashboardAnalytics from "../components/DashboardAnalytics";
import { isRentalOverdue } from "../utils/rentalOverdue";

import {
  CalendarDays,
  Plus,
  Crown,
  ArrowRight,
  Users,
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

// ========================================
// API CONFIGURATION
// ========================================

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
      sessionStorage.getItem("token") ||
      localStorage.getItem("token")
    }`,
  },
});

const currency = (value) =>
  Number(value || 0).toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  });

// ========================================
// DATE RANGE HELPERS
// ========================================

function getDashboardRange(period, from, to) {
  const today = new Date();

  const format = (date) =>
    date.toISOString().slice(0, 10);

  const end = format(today);
  const start = new Date(today);

  switch (period) {
    case "today":
      return {
        from: end,
        to: end,
      };

    case "7days":
      start.setUTCDate(start.getUTCDate() - 6);

      return {
        from: format(start),
        to: end,
      };

    case "30days":
      start.setUTCDate(start.getUTCDate() - 29);

      return {
        from: format(start),
        to: end,
      };

    case "month":
      start.setUTCDate(1);

      return {
        from: format(start),
        to: end,
      };

    case "lastMonth":
    case "lastQuarter":
    case "lastYear": {
      const months = { lastMonth: 1, lastQuarter: 3, lastYear: 12 }[period];
      const boundary = Math.floor(today.getUTCMonth() / months) * months;
      const year = today.getUTCFullYear();
      return {
        from: format(new Date(Date.UTC(year, boundary - months, 1))),
        to: format(new Date(Date.UTC(year, boundary, 0))),
      };
    }

    case "custom":
      return {
        ...(from ? { from } : {}),
        ...(to ? { to } : {}),
      };

    default:
      return {};
  }
}

function localDate(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

// ========================================
// ANALYTICS HELPERS
// ========================================

function cleanName(value) {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
}

function groupData(items, field) {
  const counts = new Map();
  for (const item of items) {
    const name = cleanName(item[field]) || "Others";
    const key = field === "location" ? name.toLowerCase() : name;
    if (!counts.has(key)) counts.set(key, { name, value: 0 });
    counts.get(key).value++;
  }
  return [...counts.values()].sort((a, b) => b.value - a.value);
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

// Supports legacy single-product orders and
// multi-product orders containing an items array.

function groupProducts(orders) {
  const idsBySku = new Map();
  const keysByName = new Map();
  const counts = new Map();

  // A null entry marks an ambiguous alias. Never use it to join products.
  function register(index, alias, key) {
    if (!alias || !key) return;
    if (!index.has(alias)) index.set(alias, key);
    else if (index.get(alias) !== key) index.set(alias, null);
  }

  function product(item) {
    const sku = cleanName(item.sku);
    const name = [item.name, item.productName, item.product, item.product?.name, sku]
      .map(cleanName).find(Boolean);
    const id = item.productId?._id ?? item.productId ?? item.product?._id;
    const key = id != null && id !== "" ? "id:" + id : null;
    register(idsBySku, sku, key);
    return { key, sku, name, alias: name?.toLowerCase() };
  }

  const lines = orders.map(order => {
    const items = [order.items, order.products].find(list => Array.isArray(list) && list.length);
    const entries = (items || []).filter(Boolean).map(product).filter(line => line.name || line.key);
    if (entries.length) return entries;
    const { product: legacyName, productId, sku } = order;
    return [product({ product: legacyName, productId, sku })];
  });

  for (const entries of lines) {
    for (const line of entries) {
      if (!line.key && line.sku) line.key = idsBySku.get(line.sku) || "sku:" + line.sku;
      register(keysByName, line.alias, line.key);
    }
  }

  for (const entries of lines) {
    const seen = new Set();
    for (const { key, alias, name, sku } of entries) {
      const identity = key || keysByName.get(alias) || "name:" + (alias || "");
      if (seen.has(identity)) continue;
      seen.add(identity);
      if (!counts.has(identity)) {
        counts.set(identity, { key: identity, name: name || "Unknown Product", sku, value: 0 });
      }
      const row = counts.get(identity);
      if (!row.sku && sku) row.sku = sku;
      if (name && row.name === "Unknown Product") row.name = name;
      row.value++;
    }
  }

  for (const row of counts.values()) {
    if (keysByName.get(row.name.toLowerCase()) === null && row.sku) {
      row.name += " (" + row.sku + ")";
    }
  }
  return [...counts.values()].sort((a, b) => b.value - a.value);
}

function RewardShield() {
  return (
    <svg viewBox="0 0 120 132" aria-hidden="true" className="w-1/4 max-w-36 shrink-0 -rotate-12">
      <path fill="#670090" d="M60 2Q83 2 99 14Q100 25 115 32Q119 106 60 130Q1 106 5 32Q20 25 21 14Q37 2 60 2Z" />
      <path fill="#ef8700" d="M60 10Q78 10 94 20Q96 30 107 36Q110 98 60 120Q10 98 13 36Q24 30 26 20Q42 10 60 10Z" />
      <path fill="#ffb51d" d="M60 18Q76 18 89 26L99 40Q98 92 60 111Q22 92 21 40L31 26Q44 18 60 18Z" />
      <circle cx="60" cy="62" r="31" fill="#ffc94e" />
      <path fill="#ffe38b" stroke="#ffda70" strokeWidth="6" strokeLinejoin="round" d="M60 41 67 54 82 57 71 68 73 82 60 75 47 82 49 68 38 57 53 54Z" />
      <path d="M95 60Q93 72 85 82" stroke="white" strokeWidth="7" strokeLinecap="round" />
    </svg>
  );
}

// ========================================
// COMMON DASHBOARD COMPONENTS
// ========================================

function Card({ title, children, label, tint }) {
  return (
    <div className={`min-w-0 border border-gray-200 rounded-2xl p-4 [overflow-wrap:anywhere] ${tint ? "bg-[#faf5ff]" : "bg-white"}`}>
      <div className="flex items-center justify-between gap-2 mb-3">
        <h3 className="font-semibold text-sm">
          {title}
        </h3>

        {label && <span className="text-[11px] bg-gray-100 px-2 py-0.5 rounded text-gray-600">{label}</span>}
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

// ========================================
// FINANCIAL METRIC CARD
// ========================================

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
      type="button"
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

// ========================================
// STATUS METRIC CARD
// ========================================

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
      type="button"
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

// ========================================
// PROGRESS LIST
// ========================================

function ProgressList({ data }) {
  if (!data.length) return <EmptyData />;

  return (
    <div className="space-y-3">
      {percentageData(data).map((item) => (
        <div key={item.key ?? item.name}>
          <div className="flex justify-between gap-2 text-xs mb-2">
            <span className="font-medium">
              {item.name}
            </span>

            <span className="text-gray-400">
              {item.value} &middot; {item.percentage}%
            </span>
          </div>

          <div className="h-3 bg-[#e3cdef] rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#700ba8] to-[#943bce]"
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

// ========================================
// DONUT CHART
// ========================================

function DonutChart({ data, compact = false }) {
  if (
    !data.length ||
    !data.some((item) => item.value > 0)
  ) {
    return <EmptyData />;
  }

  const chartData = percentageData(data);

  return (
    <div className={compact ? "grid grid-cols-2 items-center gap-2" : ""}>
      <div className={compact ? "order-last min-w-0 h-36" : "h-44"}>
        <ResponsiveContainer
          width="100%"
          height="100%"
        >
          <PieChart>
            <Pie
              data={chartData}
              dataKey="value"
              nameKey="name"
              innerRadius="58%"
              outerRadius="94%"
              isAnimationActive={false}
              stroke="none"
            >
              {chartData.map((item, index) => (
                <Cell
                  key={item.key ?? item.name}
                  fill={colors[index % colors.length]}
                />
              ))}
            </Pie>

            <Tooltip />
          </PieChart>
        </ResponsiveContainer>
      </div>

      <div className={compact
        ? "min-w-0 max-h-36 overflow-y-auto space-y-2 text-[11px]"
        : "flex flex-wrap gap-2 mt-2 text-[11px]"}>
        {chartData.map((item, index) => (
          <div
            key={item.key ?? item.name}
            className="flex items-center gap-1 text-gray-500"
          >
            <span
              className="w-2.5 h-2.5 shrink-0"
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
// Sales and tasks

function Salespeople({ people }) {
  if (!people.length) {
    return (
      <div className="flex min-h-48 flex-col items-center justify-center gap-3 text-center">
        <span className="rounded-full bg-white p-4 text-purple-600">
          <Users size={28} aria-hidden="true" />
        </span>
        <p className="text-sm font-semibold text-gray-800">No salesperson rankings yet</p>
        <p className="max-w-56 text-xs leading-5 text-gray-600">
          No assigned salesperson data is available for this period. Try a wider date range.
        </p>
      </div>
    );
  }
  return (
    <>
      <div className="flex justify-center items-start pt-6 pb-5">
        {people.slice(0, 3).map((person, index) => (
          <div key={person.id} className={`w-1/3 px-1 text-center text-xs ${index === 0 ? "order-2" : index === 1 ? "order-1 mt-5" : "order-3 mt-5"}`}>
            <div className="relative mx-auto mb-3 grid place-items-center rounded-full border-2 border-[#700ba8] bg-purple-100 size-14 text-lg text-purple-900">
              {!index && <Crown className="absolute -top-6 text-amber-400 fill-amber-300" />}
              {person.name.slice(0, 1).toUpperCase()}
              <span className="absolute -bottom-2 bg-[#700ba8] text-white rounded-full text-xs size-5 leading-5">{index + 1}</span>
            </div>
            <strong>{person.name}</strong>
            <p className="mt-1 text-[11px]">{currency(person.wonValue)}</p>
          </div>
        ))}
      </div>
      <div className="space-y-1 max-h-56 overflow-auto">
        {people.slice(3).map((person, index) => (
          <div key={person.id} className="flex gap-2 bg-white p-2 rounded-lg text-xs">
            <span>{index + 4}</span>{person.name}
            <span className="ml-auto text-purple-700">{currency(person.wonValue)}</span>
          </div>
        ))}
      </div>
    </>
  );
}

function TaskSummary() {
  const navigate = useNavigate();
  const { record, error } = useRecord("/tasks", "tasks");
  const now = new Date();
  const sunday = new Date(now);
  sunday.setDate(now.getDate() + (7 - now.getDay()) % 7);
  const open = (record || []).filter(task => task.status !== "Completed");
  const dates = open.filter(task => task.due).map(task => new Date(task.due));
  const today = localDate(now);

  return (
    <Card title="Tasks Management" label={
      <button type="button" onClick={() => navigate("/tasks")} className="bg-[#700ba8] text-white rounded px-3 py-1.5 cursor-pointer">
        View All Tasks
      </button>
    }>
      {error ? <p role="alert">Task data unavailable</p> : !record ? "Loading tasks..." : (
        <>
          <div className="grid grid-cols-3 gap-2">
            {[
              ["Due Today", dates.filter(date => localDate(date) === today).length],
              ["Due This Week", dates.filter(date => localDate(date) >= today && localDate(date) <= localDate(sunday)).length],
              ["Overdue", dates.filter(date => date < now).length],
            ].map(([name, count]) => (
              <div key={name} className="rounded-lg bg-purple-50 p-2 text-xs text-purple-700">
                {name}
                <p className={name === "Overdue" ? "text-lg text-red-600" : "text-lg text-gray-800"}>{count}</p>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2 mt-3 text-xs text-purple-700">
            {groupData(open, "type").map(item => (
              <span key={item.key ?? item.name} className="border border-purple-400 rounded-lg px-3 py-2">{item.name} &middot; {item.value}</span>
            ))}
          </div>
        </>
      )}
    </Card>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showCreate, setShowCreate] = useState(false);

  const [period, setPeriod] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  function fetchDashboard() {
    setRefreshKey((previous) => previous + 1);
  }

  // ========================================
  // FETCH DASHBOARD DATA
  // ========================================

  useEffect(() => {
    const controller = new AbortController();

    async function loadDashboard() {
      if (
        period === "custom" &&
        fromDate &&
        toDate &&
        fromDate > toDate
      ) {
        setError(
          "Start date must not exceed end date."
        );

        setLoading(false);
        return;
      }

      setLoading(true);
      setError("");

      try {
        const response = await axios.get(API_URL, {
          ...getAuthConfig(),

          params: getDashboardRange(
            period,
            fromDate,
            toDate
          ),

          signal: controller.signal,
        });

        if (!controller.signal.aborted) {
          setData(response.data);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(
            err.response?.data?.message ||
              "Failed to load dashboard data."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadDashboard();

    return () => controller.abort();
  }, [period, fromDate, toDate, refreshKey]);

  // ========================================
  // DATABASE DATA
  // ========================================

  const summary = data?.summary || {};

  const analytics = data?.analytics;

  const leadSummary =
    analytics?.summary || summary;

  const leads = data?.leads || [];
  const salesOrders = data?.salesOrders || [];
  const salesBilling = data?.salesBilling || [];
  const salesReturns = data?.salesReturns || [];
  const rentalOrders = data?.rentalOrders || [];
  const rentalMovements = data?.rentalMovements || [];

  const overdueRentalMovements = rentalMovements.filter(
    (item) => isRentalOverdue(item, rentalOrders)
  ).length;
  const contacts = data?.contacts || [];
  const serviceTickets = data?.serviceTickets || [];

  // ========================================
  // LEAD METRICS
  // ========================================

  const metrics = [
    {
      title: "Total Leads",
      value: leadSummary.totalLeads || 0,
      route: "/leads",
    },
    {
      title: "Won",
      value: leadSummary.wonLeads || 0,
      route: "/leads",
    },
    {
      title: "Lost",
      value: leadSummary.lostLeads || 0,
      route: "/leads",
    },
    {
      title: "Won Lead Value",
      value: currency(leadSummary.wonValue),
      route: "/leads",
    },
    {
      title: "Lost Lead Value",
      value: currency(leadSummary.lostValue),
      route: "/leads",
    },
    {
      title: "Lead Conversion Rate",
      value: `${leadSummary.conversionRate || 0}%`,
      route: "/leads",
    },
  ];

  // ========================================
  // FINANCIAL METRICS
  // ========================================

  const financialMetrics = [
    ...[
      ["Rental invoices", summary.rentalBilledAmount, "Active rental invoices"],
      ["Rental receipts", summary.rentalReceivedAmount, "Payments recorded against rental invoices"],
      ["Rental outstanding", summary.rentalOutstandingAmount, "Unpaid rental invoices"],
    ].map(([title, amount, description]) => ({
      title, value: currency(amount), description, icon: Receipt, color: "purple", route: "/rental-orders",
    })),
    {
      title: "Sales invoices",
      value: currency(summary.totalInvoiceAmount),
      description: "Total active invoices including GST",
      icon: Receipt,
      color: "purple",
      route: "/sales-billing",
    },
    {
      title: "Sales receipts",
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
      title: "Sales outstanding",
      value: currency(
        summary.totalPendingPaymentAmount
      ),
      description: "Outstanding invoice payments",
      icon: Clock,
      color: "orange",
      route: "/sales-billing",
    },
    {
      title: "Pending Refunds",
      value: currency(
        summary.totalPendingRefundAmount
      ),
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

  const products = groupProducts(salesOrders);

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
      name: "Quotations",
      value: summary.totalQuotations || 0,
      route: "/quotations",
    },
    {
      name: "Proformas",
      value: summary.totalProformas || 0,
      route: "/proformas",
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
  const todayDate = localDate(today);

  const nextWeek = new Date(today);
  nextWeek.setDate(nextWeek.getDate() + 7);

  const nextWeekDate = localDate(nextWeek);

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
      String(item.dueDate).slice(0, 10) <
        todayDate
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
        !Number.isNaN(
          new Date(item.date).getTime()
        )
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
    ["Sales Quotation", "/quotations"],
    ["Rental Quotation", "/quotations?type=rental"],
    ["Sales Order", "/sales-orders"],
    ["Proforma Invoice", "/proformas"],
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

        <main className="p-3 sm:p-4 lg:p-6">

          {/* Dashboard Heading */}

          <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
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
                type="button"
                aria-expanded={showCreate}
                onClick={() =>
                  setShowCreate((previous) => !previous)
                }
                className="flex items-center gap-2 bg-[#700ba8] text-white px-4 py-2 rounded-lg text-sm cursor-pointer"
              >
                <Plus size={16} />
                Create New
              </button>

              {showCreate && (
                <>
                  <button
                    type="button"
                    aria-label="Close create menu"
                    onClick={() => setShowCreate(false)}
                    className="fixed inset-0 z-20 cursor-default"
                  />

                  <div className="absolute right-0 top-12 bg-white border border-gray-200 rounded-xl shadow-lg w-56 z-30 max-h-96 overflow-y-auto">
                    {createOptions.map(([name, route]) => (
                      <button
                        type="button"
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
                </>
              )}
            </div>
          </div>

          {/* Error Message */}

          {error && (
            <div
              role="alert"
              className="bg-red-50 border border-red-200 text-red-600 rounded-lg p-4 mb-5"
            >
              {error}

              {data && (
                <p className="text-xs mt-2">
                  Previously loaded data is displayed below.
                </p>
              )}
            </div>
          )}

          {/* Loading State */}

          {loading && !data ? (
            <div className="bg-white rounded-xl p-12 text-center text-purple-700">
              <RefreshCw
                size={24}
                className="animate-spin mx-auto mb-3"
              />

              Loading dashboard data...
            </div>
          ) : !data ? (
            <div className="bg-white rounded-xl p-12 text-center">
              <p className="text-gray-500 mb-4">
                Dashboard data unavailable.
              </p>

              <button
                type="button"
                onClick={fetchDashboard}
                className="bg-[#700ba8] text-white px-4 py-2 rounded-lg"
              >
                Try Again
              </button>
            </div>
          ) : (
            <div className="bg-white border border-purple-200 rounded-2xl p-3 sm:p-4">

              {/* Quick Metrics */}

              <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
                <div className="flex flex-wrap items-center gap-4">
                  <h2 className="font-semibold text-base">
                    Quick Metrics
                  </h2>

                  {/* Date Range Filter */}

                  <div className="flex flex-wrap items-center gap-2">
                    <CalendarDays
                      size={17}
                      className="text-purple-700"
                    />

                    <select
                      aria-label="Analytics date range"
                      value={period}
                      onChange={(e) =>
                        setPeriod(e.target.value)
                      }
                      className="border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white outline-none focus:border-purple-500 cursor-pointer"
                    >
                      <option value="all">
                        All Time
                      </option>

                      <option value="today">
                        Today
                      </option>

                      <option value="7days">
                        Last 7 Days
                      </option>

                      <option value="30days">
                        Last 30 Days
                      </option>

                      <option value="month">
                        This Month
                      </option>

                      <option value="lastMonth">Last Month</option>
                      <option value="lastQuarter">Last Quarter</option>
                      <option value="lastYear">Last Year</option>
                      <option value="custom">
                        Custom Range
                      </option>
                    </select>

                    {period === "custom" && (
                      <>
                        <input
                          type="date"
                          aria-label="Start date"
                          value={fromDate}
                          onChange={(e) =>
                            setFromDate(e.target.value)
                          }
                          className="border border-gray-200 rounded-lg px-3 py-2 text-sm"
                        />

                        <span className="text-gray-400 text-sm">
                          to
                        </span>

                        <input
                          type="date"
                          aria-label="End date"
                          value={toDate}
                          min={fromDate || undefined}
                          onChange={(e) =>
                            setToDate(e.target.value)
                          }
                          className="border border-gray-200 rounded-lg px-3 py-2 text-sm"
                        />
                      </>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={loading}
                  onClick={fetchDashboard}
                  className="flex items-center gap-2 border border-purple-200 text-purple-700 px-3 py-2 rounded-lg text-sm cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw
                    size={15}
                    className={
                      loading ? "animate-spin" : ""
                    }
                  />

                  {loading ? "Refreshing..." : "Refresh"}
                </button>
              </div>

              <p className="text-[11px] text-gray-500 mb-2">
                UTC creation dates filter Quick Metrics, salespeople, lead sources, and CRM analytics. Other summaries are all-time or current.
              </p>

              {loading && (
                <div
                  role="status"
                  className="text-xs text-purple-700 bg-purple-50 rounded-lg p-3 mb-4"
                >
                  Updating analytics. Previous results are
                  displayed until loading completes.
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 mb-3">
                {metrics.map(item => (
                  <div key={item.title} className="min-w-0 border border-gray-200 rounded-lg px-5 py-4">
                    <p className="flex items-center gap-1 text-sm text-gray-500">{item.title} <ArrowRight size={13} aria-hidden="true" /></p>
                    <div className="flex flex-wrap items-end justify-between gap-1 mt-2">
                      <h2 className="text-base font-medium break-all">{item.value}</h2>
                      <button
                        type="button"
                        onClick={() => navigate(item.route)}
                        className="bg-[#700ba8] hover:bg-purple-900 text-white text-xs px-3 py-1.5 rounded-md cursor-pointer"
                      >
                        View All
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Existing Charts */}

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-[35fr_25fr_40fr] md:max-xl:[&>*:last-child]:col-span-2 gap-3 mb-4">
                <Card title="Top Locations" label="All-time leads">
                  <div className="max-h-56 overflow-auto">
                    <ProgressList data={locations} />
                  </div>
                </Card>

                <Card title="Rental Movement Summary" label="Rental">
                  <DonutChart data={meters} />

                  <button
                    type="button"
                    onClick={() => navigate("/rental-movement")}
                    className={`mt-4 w-full flex items-center justify-between gap-2 rounded-lg border px-3 py-3 text-sm transition-colors cursor-pointer ${
                      overdueRentalMovements > 0
                        ? "bg-red-50 border-red-200 text-red-600 hover:bg-red-100"
                        : "bg-green-50 border-green-200 text-green-700 hover:bg-green-100"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Clock size={17} />
                      <span className="font-medium">
                        Overdue Movements
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-lg font-semibold">
                        {overdueRentalMovements}
                      </span>
                      <ArrowRight size={15} />
                    </div>
                  </button>
                </Card>

                <Card title="Sales Performance">
                  <div className="h-56">
                    <ResponsiveContainer
                      width="100%"
                      height="100%"
                    >
                      <BarChart data={performance}>
                        <defs>
                          <linearGradient id="completedSales">
                            <stop stopColor="#700ba8" />
                            <stop offset="1" stopColor="#963acb" />
                          </linearGradient>
                        </defs>
                        <CartesianGrid
                          stroke="#eeeeee"
                        />

                        <XAxis
                          dataKey="name"
                          tick={{ fontSize: 10 }}
                        />

                        <YAxis width={32}
                          allowDecimals={false}
                          tick={{ fontSize: 10 }}
                        />

                        <Tooltip />

                        <Legend align="left" iconSize={9} wrapperStyle={{ fontSize: 11 }} />

                        <Bar
                          dataKey="total"
                          name="Total"
                          fill="#b5b5b5"
                          radius={[4, 4, 0, 0]}
                        />

                        <Bar
                          dataKey="completed"
                          name="Completed"
                          fill="url(#completedSales)"
                          radius={[4, 4, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </Card>
              </div>

              {/* Leaderboards */}

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-[34fr_34fr_32fr] gap-3 mb-4">
                <Card title="Customer Leaderboard" label="Sales">
                  <p className="text-xs text-gray-400 mb-3">
                    MOST ACTIVE CUSTOMERS
                  </p>

                  {!customers.length && <EmptyData />}

                  {customers.slice(0, 3).map((item) => (
                    <div
                      key={item.key ?? item.name}
                      className="flex justify-between gap-2 bg-purple-50 rounded-lg p-2.5 mb-1 text-xs"
                    >
                      <span>{item.name}</span>

                      <span className="text-purple-700 shrink-0">
                        {item.value} {item.value === 1 ? "Order" : "Orders"}
                      </span>
                    </div>
                  ))}

                  <p className="text-xs text-gray-400 mt-6 mb-3">
                    PRODUCTS BY ORDER COUNT
                  </p>

                  {!products.length && <EmptyData />}

                  {products.slice(0, 4).map((item) => (
                    <div
                      key={item.key ?? item.name}
                      className="flex justify-between gap-2 bg-purple-50 rounded-lg p-2.5 mb-1 text-xs"
                    >
                      <span>{item.name}</span>

                      <span className="text-purple-700 shrink-0">
                        {item.value} {item.value === 1 ? "Order" : "Orders"}
                      </span>
                    </div>
                  ))}
                </Card>

                <Card title="Salesperson Leaderboard" label="Won lead value" tint>
                  <Salespeople people={(analytics?.salespersonPerformance || [])
                    .filter(person => person.id !== "unassigned")
                    .sort((a, b) => b.wonValue - a.wonValue || b.won - a.won)} />
                </Card>

                <div className="grid min-w-0 grid-cols-1 gap-3 md:max-xl:col-span-2 md:max-xl:grid-cols-2">
                  <Card title="Top Products" label="Sales orders">
                    <div className="min-w-0">
                      <DonutChart data={products} compact />
                    </div>
                  </Card>
                  <Card title="Top Channels" label="Lead sources">
                    <div className="max-h-40 overflow-auto">
                      <ProgressList data={analytics?.sources || []} />
                    </div>
                  </Card>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <TaskSummary key={refreshKey} />
                {/* Sales Achievement Rewards */}

                <div className="bg-gradient-to-r from-[#6109a0] via-[#8122be] to-[#ad2dd2] text-white rounded-xl p-5 flex items-center justify-between gap-4">
                  <div>
                    <h2 className="font-bold text-lg">
                      Sales Achievement Rewards
                    </h2>

                    <p className="text-sm mt-2">
                      Earn 10 points for every deal won.
                    </p>

                    <h3 className="text-2xl font-bold mt-2">
                      {(summary.wonLeads || 0) * 10} Points
                    </h3>

                    <p className="text-sm mt-2">
                      Total Deals Won:{" "}
                      {summary.wonLeads || 0}
                    </p>

                    <p className="text-xs text-purple-200 mt-2">
                      All-time achievement
                    </p>
                  </div>

                  <RewardShield />
                </div>
              </div>

              <details className="mt-4 border-t border-gray-200">
                <summary className="cursor-pointer pt-3 text-sm font-semibold text-purple-800">
                  Advanced Analytics
                </summary>
                <div className="pt-4">
                  {/* New CRM Analytics */}

                  <DashboardAnalytics
                    analytics={analytics}
                  />

                  {/* Financial Overview */}

                  <div className="mb-6">
                    <div className="flex flex-wrap items-center gap-2 mb-4">
                      <Wallet
                        size={21}
                        className="text-purple-700"
                      />

                      <h2 className="font-bold text-lg">
                        Sales & Financial Overview
                      </h2>

                      <span className="text-xs text-gray-500 bg-gray-100 rounded-md px-2 py-1">
                        All Time
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                      {financialMetrics.map((item) => (
                        <FinancialCard
                          key={item.title}
                          {...item}
                          onClick={() =>
                            navigate(item.route)
                          }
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
                        type="button"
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

                  <div className="flex items-center gap-2 mb-4">
                    <h2 className="font-bold text-lg">
                      Module Overview
                    </h2>

                    <span className="text-xs text-gray-500">
                      All Time
                    </span>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3 mb-6">
                    {moduleStats.map((item) => (
                      <button
                        type="button"
                        key={item.key ?? item.name}
                        onClick={() =>
                          navigate(item.route)
                        }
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
                            value:
                              summary.totalReceivedAmount,
                            color: "text-green-700",
                          },
                          {
                            name: "Completed Refunds",
                            value:
                              summary.totalRefundedAmount,
                            color: "text-red-600",
                          },
                          {
                            name: "Pending Refunds",
                            value:
                              summary.totalPendingRefundAmount,
                            color: "text-orange-600",
                          },
                        ].map((item) => (
                          <div
                            key={item.key ?? item.name}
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

                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 mb-4">
                    {/* Recent Activities */}

                    <Card title="Recent Activities">
                      {!recentActivities.length && (
                        <EmptyData />
                      )}

                      {recentActivities.map(
                        (item, index) => (
                          <button
                            type="button"
                            key={`${item.id}-${index}`}
                            onClick={() =>
                              navigate(item.route)
                            }
                            className="block w-full text-left border-b border-gray-100 py-3 hover:bg-purple-50 cursor-pointer"
                          >
                            <div className="flex justify-between gap-2">
                              <p className="text-sm font-medium">
                                {item.title}
                              </p>

                              <span className="text-xs text-gray-400 shrink-0">
                                {String(
                                  item.date || ""
                                ).slice(0, 10)}
                              </span>
                            </div>

                            <p className="text-xs text-purple-700 mt-2">
                              {item.name}
                            </p>
                          </button>
                        )
                      )}
                    </Card>

                    <div className="min-w-0 space-y-3">
                      <Card title="Contact Categories">
                        <ProgressList data={contactTypes} />
                      </Card>
                    </div>
                  </div>

                  {/* Payment and Service Tickets */}

                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 mb-4">
                    <Card title="Payment Follow Up">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {[
                          ["Due Today", dueToday],
                          ["Next 7 Days", dueThisWeek],
                          ["Overdue", overdue],
                        ].map(([name, value]) => (
                          <div
                            key={name}
                            className={`rounded-lg p-4 ${
                              name === "Overdue"
                                ? "bg-red-50 text-red-700"
                                : "bg-purple-50 text-purple-700"
                            }`}
                          >
                            <p className="text-xs">
                              {name}
                            </p>

                            <h3 className="text-xl font-semibold mt-2">
                              {value}
                            </h3>
                          </div>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          navigate("/sales-billing")
                        }
                        className="border border-purple-500 text-purple-700 rounded-lg p-2 text-xs mt-4 cursor-pointer"
                      >
                        Pending Invoices →{" "}
                        {pendingInvoices.length}
                      </button>
                    </Card>

                    <Card title="Service Ticket Summary">
                      <ProgressList data={ticketStatuses} />

                      <button
                        type="button"
                        onClick={() =>
                          navigate("/service-tickets")
                        }
                        className="border border-purple-500 text-purple-700 rounded-lg p-2 text-xs mt-4 cursor-pointer"
                      >
                        View Service Tickets
                      </button>
                    </Card>
                  </div>
                </div>
              </details>
            </div>
          )}
        </main>

        {/* Footer */}

        <footer className="bg-white px-6 py-4 text-xs text-gray-500 flex flex-wrap justify-between gap-3">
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
