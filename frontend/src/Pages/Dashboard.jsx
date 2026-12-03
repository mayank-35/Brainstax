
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

const API_URL = `${import.meta.env.VITE_API_URL}/api/dashboard`;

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
              style={{ width: `${item.percentage}%` }}
            />
          </div>

        </div>
      ))}
    </div>
  );
}

function DonutChart({ data }) {
  if (!data.length || !data.some(item => item.value > 0)) {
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

  const summary = data?.summary || {};

  const leads = data?.leads || [];
  const salesOrders = data?.salesOrders || [];
  const salesBilling = data?.salesBilling || [];
  const rentalOrders = data?.rentalOrders || [];
  const rentalMovements = data?.rentalMovements || [];
  const contacts = data?.contacts || [];
  const serviceTickets = data?.serviceTickets || [];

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

  const performance = [
    {
      name: "Leads",
      total: leads.length,
      completed: leads.filter(
        item => item.status === "Won"
      ).length,
    },
    {
      name: "Sales",
      total: salesOrders.length,
      completed: salesOrders.filter(
        item => item.status === "Completed"
      ).length,
    },
    {
      name: "Rentals",
      total: rentalOrders.length,
      completed: rentalOrders.filter(
        item => item.status === "Returned"
      ).length,
    },
    {
      name: "Tickets",
      total: serviceTickets.length,
      completed: serviceTickets.filter(
        item => item.status === "Resolved" ||
                item.status === "Closed"
      ).length,
    },
  ];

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
    item => item.status !== "Paid" &&
            item.status !== "Cancelled"
  );

  const dueToday = pendingInvoices.filter(
    item => String(item.dueDate || "").slice(0, 10) === todayDate
  ).length;

  const overdue = pendingInvoices.filter(
    item => item.dueDate &&
      String(item.dueDate).slice(0, 10) < todayDate
  ).length;

  const dueThisWeek = pendingInvoices.filter(
    item => {
      const date = String(item.dueDate || "").slice(0, 10);

      return date > todayDate && date <= nextWeekDate;
    }
  ).length;

  const recentActivities = [
    ...leads.map(item => ({
      id: item._id,
      title: "Lead added",
      name: item.name,
      date: item.createdAt,
    })),

    ...salesOrders.map(item => ({
      id: item._id,
      title: "Sales order created",
      name: item.customer,
      date: item.createdAt,
    })),

    ...rentalOrders.map(item => ({
      id: item._id,
      title: "Rental order created",
      name: item.customer,
      date: item.createdAt,
    })),

    ...serviceTickets.map(item => ({
      id: item._id,
      title: "Service ticket created",
      name: item.subject,
      date: item.createdAt,
    })),

    ...contacts.map(item => ({
      id: item._id,
      title: "Contact added",
      name: item.name,
      date: item.createdAt,
    })),
  ]
    .sort(
      (a, b) =>
        new Date(b.date) - new Date(a.date)
    )
    .slice(0, 5);

  const createOptions = [
    ["New Lead", "/leads"],
    ["Sales Order", "/sales-orders"],
    ["Sales Invoice", "/sales-billing"],
    ["Rental Order", "/rental-orders"],
    ["Rental Movement", "/rental-movement"],
    ["New Contact", "/contacts"],
    ["Service Ticket", "/service-tickets"],
  ];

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
                onClick={() => setShowCreate(!showCreate)}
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
                      onClick={() => navigate(route)}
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

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 mb-4">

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

              {/* Module Overview */}

              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 mb-4">

                {moduleStats.map(item => (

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

              {/* Charts */}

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

              {/* Leaderboards */}

              <div className="grid grid-cols-1 xl:grid-cols-3 gap-3 mb-4">

                <Card title="Customer Leaderboard">

                  <p className="text-xs text-gray-400 mb-3">
                    MOST ACTIVE
                  </p>

                  {!customers.length && <EmptyData />}

                  {customers.slice(0, 5).map(item => (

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

                  {products.slice(0, 5).map(item => (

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

                <Card title="Recent Activities">

                  {!recentActivities.length && <EmptyData />}

                  {recentActivities.map((item, index) => (

                    <div
                      key={`${item.id}-${index}`}
                      className="border-b border-gray-100 py-3"
                    >

                      <div className="flex justify-between gap-2">

                        <p className="text-sm font-medium">
                          {item.title}
                        </p>

                        <span className="text-xs text-gray-400">
                          {String(item.date || "").slice(0, 10)}
                        </span>

                      </div>

                      <p className="text-xs text-purple-700 mt-2">
                        {item.name}
                      </p>

                    </div>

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

              {/* Tasks and Service Tickets */}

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
                    onClick={() => navigate("/sales-billing")}
                    className="border border-purple-500 text-purple-700 rounded-lg p-2 text-xs mt-4 cursor-pointer"
                  >
                    Pending Invoices → {pendingInvoices.length}
                  </button>

                </Card>

                <Card title="Service Ticket Summary">

                  <ProgressList data={ticketStatuses} />

                  <button
                    onClick={() => navigate("/service-tickets")}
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
