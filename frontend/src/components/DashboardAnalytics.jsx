import {
  CalendarDays,
  Users,
  Target,
  Clock,
  TrendingUp,
  FileText,
  Bell,
  AlertCircle,
} from "lucide-react";

import { useNavigate } from "react-router-dom";

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from "recharts";

const COLORS = [
  "#700ba8",
  "#9654c9",
  "#4164dc",
  "#22c55e",
  "#f59e0b",
  "#ef4444",
];

const currency = (value) =>
  Number(value || 0).toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  });

function Card({ title, icon: Icon, children }) {
  return (
    <section className="min-w-0 bg-white border border-gray-200 rounded-xl p-5">
      <div className="flex items-center gap-2 mb-5">
        <Icon size={19} className="text-purple-700" />

        <h3 className="font-semibold text-sm text-gray-800">
          {title}
        </h3>
      </div>

      {children}
    </section>
  );
}

function EmptyData() {
  return (
    <div className="py-10 text-center text-sm text-gray-400">
      No data available
    </div>
  );
}

function Metric({ title, value, color = "purple" }) {
  const themes = {
    purple: "bg-purple-50 text-purple-700",
    green: "bg-green-50 text-green-700",
    red: "bg-red-50 text-red-700",
    orange: "bg-orange-50 text-orange-700",
    blue: "bg-blue-50 text-blue-700",
  };

  return (
    <div
      className={`rounded-xl p-4 ${
        themes[color] || themes.purple
      }`}
    >
      <p className="text-xs font-medium">{title}</p>

      <h3 className="text-2xl font-semibold mt-2">
        {value}
      </h3>
    </div>
  );
}

function ProgressList({ data = [] }) {
  const total = data.reduce(
    (sum, item) => sum + Number(item.value || 0),
    0
  );

  if (!total) return <EmptyData />;

  return (
    <div className="space-y-4">
      {data.map((item) => {
        const percentage = (item.value / total) * 100;

        return (
          <div key={item.name}>
            <div className="flex justify-between gap-2 text-xs mb-2">
              <span className="font-medium">
                {item.name}
              </span>

              <span className="text-gray-500">
                {item.value} ({percentage.toFixed(1)}%)
              </span>
            </div>

            <div className="h-2.5 bg-purple-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#700ba8] rounded-full"
                style={{ width: `${percentage}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function DistributionChart({ data = [] }) {
  if (!data.some((item) => item.value > 0)) {
    return <EmptyData />;
  }

  return (
    <>
      <div className="h-48">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              innerRadius={48}
              outerRadius={78}
              stroke="none"
            >
              {data.map((item, index) => (
                <Cell
                  key={item.name}
                  fill={COLORS[index % COLORS.length]}
                />
              ))}
            </Pie>

            <Tooltip />
          </PieChart>
        </ResponsiveContainer>
      </div>

      <div className="flex flex-wrap justify-center gap-3 mt-3">
        {data.map((item, index) => (
          <div
            key={item.name}
            className="flex items-center gap-2 text-xs text-gray-600"
          >
            <span
              className="w-2.5 h-2.5 rounded-full"
              style={{
                backgroundColor:
                  COLORS[index % COLORS.length],
              }}
            />

            {item.name}: {item.value}
          </div>
        ))}
      </div>
    </>
  );
}

export default function DashboardAnalytics({
  analytics,
}) {
  const navigate = useNavigate();

  if (!analytics) {
    return (
      <div className="border border-gray-200 rounded-xl p-5 mb-6 text-sm text-gray-500">
        CRM analytics unavailable. Refresh the dashboard.
      </div>
    );
  }

  const summary = analytics.summary || {};
  const pipeline = analytics.pipeline || [];
  const sources = analytics.sources || [];
  const categories = analytics.categories || [];
  const salespeople = analytics.salespersonPerformance || [];

  const followUps = analytics.followUps || {};
  const reminders = followUps.reminders || [];

  const quotations = analytics.quotations || {};
  const proformas = analytics.proformas || {};

  const range = analytics.range || {};

  const reminderColors = {
    Due: "bg-orange-50 text-orange-700",
    Overdue: "bg-red-50 text-red-700",
    Upcoming: "bg-blue-50 text-blue-700",
  };

  return (
    <section className="space-y-5 mb-6">

      {/* Analytics Heading */}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <TrendingUp
            size={21}
            className="text-purple-700"
          />

          <h2 className="font-bold text-lg">
            CRM & Sales Analytics
          </h2>
        </div>

        <span className="flex items-center gap-2 text-xs text-gray-500">
          <CalendarDays size={15} />

          {range.from || range.to
            ? `${range.from || "Beginning"} — ${
                range.to || "Present"
              }`
            : "All Time"}
        </span>
      </div>

      {/* Lead Overview */}

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <Metric
          title="Total Leads"
          value={summary.totalLeads || 0}
        />

        <Metric
          title="Active Leads"
          value={summary.activeLeads || 0}
          color="green"
        />

        <Metric
          title="Deactivated"
          value={summary.inactiveLeads || 0}
          color="red"
        />

        <Metric
          title="Ongoing Leads"
          value={summary.ongoingLeads || 0}
          color="blue"
        />

        <Metric
          title="Won Leads"
          value={summary.wonLeads || 0}
          color="green"
        />

        <Metric
          title="Lost Leads"
          value={summary.lostLeads || 0}
          color="red"
        />
      </div>

      {/* Lead Pipeline */}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Card title="Lead Pipeline" icon={Target}>
          {pipeline.some((item) => item.value > 0) ? (
            <div className="h-60">
              <ResponsiveContainer
                width="100%"
                height="100%"
              >
                <BarChart data={pipeline}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                  />

                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 10 }}
                    interval={0}
                    angle={-25}
                    textAnchor="end"
                    height={55}
                  />

                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11 }}
                  />

                  <Tooltip />

                  <Bar
                    dataKey="value"
                    name="Leads"
                    fill="#700ba8"
                    radius={[5, 5, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyData />
          )}
        </Card>

        <Card title="Lead Sources" icon={TrendingUp}>
          <ProgressList data={sources} />
        </Card>

        <Card title="Lead Categories" icon={Users}>
          <DistributionChart data={categories} />
        </Card>
      </div>

      {/* Salesperson Performance */}

      <Card title="Salesperson Performance" icon={Users}>
        {!salespeople.length ? (
          <EmptyData />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm whitespace-nowrap">
              <thead className="bg-purple-50 text-purple-800">
                <tr>
                  {[
                    "Salesperson",
                    "Total Leads",
                    "Ongoing",
                    "Won",
                    "Lost",
                    "Conversion",
                    "Won Value",
                  ].map((heading) => (
                    <th
                      key={heading}
                      className="text-left px-4 py-3 font-medium"
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {salespeople.map((person) => (
                  <tr
                    key={person.id}
                    className="border-b border-gray-100 hover:bg-gray-50"
                  >
                    <td className="px-4 py-4 font-medium">
                      {person.name}
                    </td>

                    <td className="px-4 py-4">
                      {person.total}
                    </td>

                    <td className="px-4 py-4 text-blue-600">
                      {person.ongoing}
                    </td>

                    <td className="px-4 py-4 text-green-600">
                      {person.won}
                    </td>

                    <td className="px-4 py-4 text-red-600">
                      {person.lost}
                    </td>

                    <td className="px-4 py-4">
                      <span className="bg-purple-50 text-purple-700 px-2 py-1 rounded-md">
                        {person.conversionRate}%
                      </span>
                    </td>

                    <td className="px-4 py-4 font-semibold">
                      {currency(person.wonValue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Quotation & Proforma Analytics */}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <Card title="Quotation Analytics" icon={FileText}>
          <div className="grid grid-cols-3 gap-3 mb-5">
            <Metric
              title="Total"
              value={quotations.total || 0}
            />

            <Metric
              title="Sales"
              value={quotations.sales || 0}
              color="blue"
            />

            <Metric
              title="Rental"
              value={quotations.rental || 0}
              color="green"
            />
          </div>

          <ProgressList data={quotations.byStatus || []} />

          <button
            onClick={() => navigate("/quotations")}
            className="mt-5 text-xs text-purple-700 border border-purple-300 rounded-lg px-3 py-2"
          >
            View Quotations →
          </button>
        </Card>

        <Card title="Proforma Analytics" icon={FileText}>
          <div className="mb-5">
            <Metric
              title="Total Proformas"
              value={proformas.total || 0}
            />
          </div>

          <ProgressList data={proformas.byStatus || []} />

          <button
            onClick={() => navigate("/proformas")}
            className="mt-5 text-xs text-purple-700 border border-purple-300 rounded-lg px-3 py-2"
          >
            View Proformas →
          </button>
        </Card>
      </div>

      {/* Follow-up Reminders */}

      <Card title="Lead Follow-up Reminders" icon={Bell}>
        <p className="text-xs text-gray-500 mb-4">
          Current reminders across all accessible leads.
          Independent of the selected creation date range.
        </p>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
          <Metric
            title="Due"
            value={followUps.due || 0}
            color="orange"
          />

          <Metric
            title="Overdue"
            value={followUps.overdue || 0}
            color="red"
          />

          <Metric
            title="Next 7 Days"
            value={followUps.upcoming || 0}
            color="blue"
          />

          <Metric
            title="Total Pending"
            value={followUps.totalPending || 0}
          />
        </div>

        {!reminders.length ? (
          <EmptyData />
        ) : (
          <div className="space-y-3 max-h-96 overflow-y-auto">
            {reminders.map((item, index) => (
              <button
                key={`${item.leadId}-${item.id || index}`}
                onClick={() =>
                  navigate(`/leads/${item.leadId}`)
                }
                className="w-full text-left border border-gray-200 rounded-xl p-4 hover:border-purple-300 transition-all"
              >
                <div className="flex flex-wrap justify-between items-start gap-3">
                  <div className="flex gap-3">
                    <div className="bg-purple-50 text-purple-700 p-2 rounded-lg h-fit">
                      {item.status === "Overdue" ? (
                        <AlertCircle size={18} />
                      ) : (
                        <Clock size={18} />
                      )}
                    </div>

                    <div>
                      <p className="text-sm font-semibold">
                        {item.title}
                      </p>

                      <p className="text-xs text-gray-500 mt-1">
                        {item.leadName}
                        {item.company
                          ? ` — ${item.company}`
                          : ""}
                      </p>

                      <p className="text-xs text-purple-700 mt-2">
                        {new Date(
                          item.start
                        ).toLocaleString("en-IN")}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`text-xs px-2 py-1 rounded-md ${
                      reminderColors[item.status] ||
                      "bg-gray-100 text-gray-600"
                    }`}
                  >
                    {item.status}
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </Card>
    </section>
  );
}