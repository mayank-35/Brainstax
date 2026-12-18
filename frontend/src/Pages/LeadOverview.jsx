import { PageFooter } from "../components/WorkspaceUI";
import "../workspace.css";
import { apiRoot } from "../components/recordApi";

import { useEffectEvent, useState, useEffect } from "react";
import axios from "axios";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";
import { Link } from "react-router-dom";

import {
  Users,
  UserCheck,
  TrendingUp,
  IndianRupee,
  ChartNoAxesCombined,
  RefreshCw,
} from "lucide-react";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  Legend,
} from "recharts";

const API_URL = `${apiRoot}/leads`;

const COLORS = [
  "#700ba8",
  "#9333ea",
  "#c084fc",
  "#d8b4fe",
  "#e9d5ff",
  "#6366f1",
];

const formatCurrency = (value) =>
  Number(value || 0).toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  });

export default function LeadOverview() {
  const [leads, setLeads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Fetch actual leads from MongoDB
  function fetchLeads() {
    setLoading(true);
    setError("");
    return requestData();
  }

  async function requestData() {


    try {
      const token =
        sessionStorage.getItem("token") ||
        localStorage.getItem("token");

      if (!token) {
        throw new Error("Please login again.");
      }

      const response = await axios.get(API_URL, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!Array.isArray(response.data.leads)) {
        throw new Error("Invalid leads response");
      }

      setLeads(response.data.leads);
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Failed to load lead overview."
      );
    } finally {
      setLoading(false);
    }
  }

  const loadInitial = useEffectEvent(requestData);
  useEffect(() => {
    loadInitial();
  }, []);

  // Calculate actual statistics
  const totalLeads = leads.length;

  const openLeads = leads.filter(
    (lead) => lead.status === "Open"
  ).length;

  const convertedLeads = leads.filter(
    (lead) => lead.status === "Won"
  ).length;

  const lostLeads = leads.filter(
    (lead) => lead.status === "Lost"
  ).length;

  const totalLeadValue = leads.reduce(
    (total, lead) => total + Number(lead.value || 0),
    0
  );

  const conversionRate =
    totalLeads > 0
      ? ((convertedLeads / totalLeads) * 100).toFixed(1)
      : "0.0";

  const stats = [
    {
      title: "Total Leads",
      value: totalLeads,
      icon: Users,
    },
    {
      title: "Converted Leads",
      value: convertedLeads,
      icon: UserCheck,
    },
    {
      title: "Conversion Rate",
      value: `${conversionRate}%`,
      icon: TrendingUp,
    },
    {
      title: "Total Lead Value",
      value: formatCurrency(totalLeadValue),
      icon: IndianRupee,
    },
  ];

  // Lead Pipeline
  const pipelineData = [
    {
      name: "Open",
      value: openLeads,
      color: "#3b82f6",
    },
    {
      name: "Won",
      value: convertedLeads,
      color: "#22c55e",
    },
    {
      name: "Lost",
      value: lostLeads,
      color: "#ef4444",
    },
  ];

  // Location-wise analysis
  const locationCounts = new Map();

  leads.forEach((lead) => {
    const location =
      (lead.location || "").trim().toLowerCase() ||
      "unknown";

    locationCounts.set(
      location,
      (locationCounts.get(location) || 0) + 1
    );
  });

  const locationData = Array.from(
    locationCounts,
    ([name, value]) => ({
      name: name.replace(/\b\w/g, (c) =>
        c.toUpperCase()
      ),
      value,
    })
  ).sort((a, b) => b.value - a.value);

  // Last six months performance
  const monthlyData = Array.from(
    { length: 6 },
    (_, index) => {
      const now = new Date();

      const date = new Date(
        now.getFullYear(),
        now.getMonth() - (5 - index),
        1
      );

      const monthLeads = leads.filter((lead) => {
        const created = new Date(lead.createdAt);

        return (
          created.getMonth() === date.getMonth() &&
          created.getFullYear() === date.getFullYear()
        );
      });

      return {
        month: date.toLocaleString("en-IN", {
          month: "short",
          year: "2-digit",
        }),
        leads: monthLeads.length,
        converted: monthLeads.filter(
          (lead) => lead.status === "Won"
        ).length,
      };
    }
  );

  // Recent Leads
  const recentLeads = [...leads]
    .sort(
      (a, b) =>
        new Date(b.createdAt) -
        new Date(a.createdAt)
    )
    .slice(0, 5);

  const statusColors = {
    Open: "bg-blue-100 text-blue-700",
    Won: "bg-green-100 text-green-700",
    Lost: "bg-red-100 text-red-700",
  };

  return (
    <div className="flex min-h-screen bg-[#f4f5f9]">

      <Sidebar />

      <div className="crm-surface flex-1 min-w-0">

        <Navbar />

        <main className="crm-page">

          {/* Page Heading */}

          <div className="flex justify-between items-center mb-6">

            <div>
              <h1 className="text-2xl font-semibold">
                Lead Overview
              </h1>

              <p className="text-sm text-gray-500 mt-2">
                Track lead performance, conversions and sales opportunities.
              </p>
            </div>

            <div className="flex items-center gap-3">

              <button
                onClick={fetchLeads}
                disabled={loading}
                title="Refresh Data"
                className="bg-white border border-gray-200 text-purple-700 p-2 rounded-lg disabled:opacity-50"
              >
                <RefreshCw
                  size={20}
                  className={loading ? "animate-spin" : ""}
                />
              </button>

              <div className="bg-purple-100 text-purple-700 p-2 rounded-lg">
                <ChartNoAxesCombined size={24} />
              </div>

            </div>

          </div>

          {/* Error Message */}

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-600 p-4 rounded-lg mb-6">
              {error}
            </div>
          )}

          {/* Loading */}

          {loading ? (

            <div className="bg-white border border-gray-200 rounded-xl p-8 text-center">

              <RefreshCw
                size={28}
                className="animate-spin text-purple-700 mx-auto mb-4"
              />

              <p className="text-gray-500">
                Loading lead overview...
              </p>

            </div>

          ) : !error && (

            <>

              {/* Summary Cards */}

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 mb-3">

                {stats.map(({ title, value, icon: Icon }) => (

                  <div
                    key={title}
                    className="bg-white border border-gray-200 rounded-2xl p-5"
                  >

                    <div className="flex justify-between items-center">

                      <p className="text-sm text-gray-500">
                        {title}
                      </p>

                      <div className="bg-purple-100 text-purple-700 p-2 rounded-lg">
                        <Icon size={20} />
                      </div>

                    </div>

                    <h2 className="text-lg font-medium text-gray-800 mt-2 break-words">
                      {value}
                    </h2>

                  </div>

                ))}

              </div>

              {/* Pipeline and Location Charts */}

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 mb-3">

                {/* Pipeline Chart */}

                <div className="bg-white border border-gray-200 rounded-2xl p-5 min-w-0">

                  <h2 className="font-semibold mb-2">
                    Lead Pipeline
                  </h2>

                  <p className="text-sm text-gray-500 mb-5">
                    Distribution of leads across sales stages
                  </p>

                  <ResponsiveContainer width="100%" height={238}>

                    <BarChart data={pipelineData}>

                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                      />

                      <XAxis dataKey="name" />

                      <YAxis
                        allowDecimals={false}
                        domain={[0, "auto"]}
                      />

                      <Tooltip />

                      <Bar
                        dataKey="value"
                        name="Leads"
                        radius={[6, 6, 0, 0]}
                      >

                        {pipelineData.map((item) => (

                          <Cell
                            key={item.name}
                            fill={item.color}
                          />

                        ))}

                      </Bar>

                    </BarChart>

                  </ResponsiveContainer>

                </div>

                {/* Location Chart */}

                <div className="bg-white border border-gray-200 rounded-2xl p-5 min-w-0">

                  <h2 className="font-semibold mb-2">
                    Leads by Location
                  </h2>

                  <p className="text-sm text-gray-500 mb-5">
                    Geographic distribution of your business leads
                  </p>

                  {locationData.length > 0 ? (

                    <ResponsiveContainer width="100%" height={238}>

                      <PieChart>

                        <Pie
                          data={locationData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="48%"
                          isAnimationActive={false}
                          innerRadius="51%"
                          outerRadius="84%"
                          paddingAngle={3}
                        >

                          {locationData.map((item, index) => (

                            <Cell
                              key={item.name}
                              fill={COLORS[index % COLORS.length]}
                            />

                          ))}

                        </Pie>

                        <Tooltip />

                        <Legend />

                      </PieChart>

                    </ResponsiveContainer>

                  ) : (

                    <div className="h-[238px] flex items-center justify-center text-gray-400">
                      No location data available.
                    </div>

                  )}

                </div>

              </div>

              {/* Monthly Performance */}

              <div className="bg-white border border-gray-200 rounded-2xl p-5 mb-6 min-w-0">

                <h2 className="font-semibold mb-2">
                  Monthly Lead Performance
                </h2>

                <p className="text-sm text-gray-500 mb-5">
                  Leads generated and currently won by creation month
                </p>

                <ResponsiveContainer width="100%" height={238}>

                  <LineChart data={monthlyData}>

                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                    />

                    <XAxis dataKey="month" />

                    <YAxis allowDecimals={false} />

                    <Tooltip />

                    <Legend />

                    <Line
                      type="monotone"
                      dataKey="leads"
                      name="Generated Leads"
                      stroke="#700ba8"
                      strokeWidth={3}
                      dot={{ r: 4 }}
                    />

                    <Line
                      type="monotone"
                      dataKey="converted"
                      name="Currently Won Leads"
                      stroke="#22c55e"
                      strokeWidth={3}
                      dot={{ r: 4 }}
                    />

                  </LineChart>

                </ResponsiveContainer>

              </div>

              {/* Recent Leads Table */}

              <div className="bg-white border border-gray-200 rounded-xl">

                <div className="p-5 flex justify-between items-center">

                  <div>

                    <h2 className="font-semibold">
                      Recent Leads
                    </h2>

                    <p className="text-sm text-gray-500 mt-2">
                      Latest sales leads added to your account
                    </p>

                  </div>

                  <Link
                    to="/leads"
                    className="bg-purple-700 text-white px-4 py-2 rounded-lg text-sm"
                  >
                    View All Leads
                  </Link>

                </div>

                <div className="crm-table">

                  <table className="w-full text-sm text-left whitespace-nowrap">

                    <thead className="bg-purple-50 text-gray-600">

                      <tr>

                        {[
                          "Lead ID",
                          "Customer",
                          "Company",
                          "Location",
                          "Lead Value",
                          "Created Date",
                          "Status",
                        ].map((heading) => (

                          <th
                            key={heading}
                            className="px-5 py-4 font-medium"
                          >
                            {heading}
                          </th>

                        ))}

                      </tr>

                    </thead>

                    <tbody>

                      {recentLeads.map((lead) => (

                        <tr
                          key={lead._id}
                          className="border-b border-gray-100 hover:bg-gray-50"
                        >

                          <td className="px-5 py-4 text-purple-700">
                            LD-{lead._id.slice(-6).toUpperCase()}
                          </td>

                          <td className="px-5 py-4 font-medium">
                            {lead.name}
                          </td>

                          <td className="px-5 py-4">
                            {lead.company}
                          </td>

                          <td className="px-5 py-4">
                            {lead.location}
                          </td>

                          <td className="px-5 py-4">
                            {formatCurrency(lead.value)}
                          </td>

                          <td className="px-5 py-4">
                            {lead.createdAt
                              ? new Date(
                                  lead.createdAt
                                ).toLocaleDateString("en-IN")
                              : "-"}
                          </td>

                          <td className="px-5 py-4">

                            <span
                              className={`px-3 py-1 rounded-full text-xs ${
                                statusColors[lead.status] ||
                                "bg-gray-100 text-gray-700"
                              }`}
                            >
                              {lead.status}
                            </span>

                          </td>

                        </tr>

                      ))}

                      {recentLeads.length === 0 && (

                        <tr>

                          <td
                            colSpan={7}
                            className="text-center p-10 text-gray-400"
                          >
                            No leads available.
                          </td>

                        </tr>

                      )}

                    </tbody>

                  </table>

                </div>

              </div>

            </>

          )}

        </main>
        <PageFooter />

      </div>

    </div>
  );
}
