import { PageFooter } from "../components/WorkspaceUI";
import { SummaryGroup } from "../components/WorkspaceUI";
import ModalFrame from "../components/ModalFrame";
import "../workspace.css";
import { useEffectEvent, useState, useEffect, useRef } from "react";
import { useRecord } from "../components/recordApi";
import { Link, useOutletContext } from "react-router-dom";
import axios from "axios";

import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";

import {
  Plus,
  Search,
  Pencil,
  Trash2,
  X,
  Ticket,
  Clock,
  CheckCircle,
  AlertCircle,
  RefreshCw,
  ShieldAlert,
  Eye,
} from "lucide-react";

// ========================================
// API CONFIGURATION
// ========================================

const BASE_URL = (
  import.meta.env.VITE_API_URL ||
  "http://localhost:5000"
)
  .replace(/\/+$/, "")
  .replace(/\/api$/, "");

const API_URL = `${BASE_URL}/api/service-tickets`;

const getAuthConfig = () => ({
  headers: {
    Authorization: `Bearer ${
      sessionStorage.getItem("token") ||
      localStorage.getItem("token")
    }`,
  },
});

// ========================================
// DEFAULT FORM
// ========================================

const emptyForm = {
  customer: "",
  company: "",
  subject: "",
  description: "",
  assignedTo: "",
  assignedUserId: "",
  issueType: "Other",
  orderId: "",
  due: "",
  priority: "Medium",
  status: "Open",
  date: "",
  updatedAt: "",
};

const statuses = [
  "Open",
  "In Progress",
  "Resolved",
  "Closed",
];

const priorities = [
  "Low",
  "Medium",
  "High",
  "Urgent",
];

const issueTypes = [
  "Installation",
  "Maintenance",
  "Repair",
  "Product Issue",
  "Delivery Issue",
  "Billing Issue",
  "Technical Support",
  "Customer Complaint",
  "Other",
];

const statusColors = {
  Open: "bg-blue-100 text-blue-700",
  "In Progress": "bg-yellow-100 text-yellow-700",
  Resolved: "bg-green-100 text-green-700",
  Closed: "bg-gray-100 text-gray-700",
};

const priorityColors = {
  Low: "bg-green-100 text-green-700",
  Medium: "bg-yellow-100 text-yellow-700",
  High: "bg-orange-100 text-orange-700",
  Urgent: "bg-red-100 text-red-700",
};

const inputClass =
  "w-full rounded-lg border border-gray-300 p-3 text-sm outline-none focus:border-purple-700 disabled:bg-gray-100";

const formatDate = (date) =>
  date ? String(date).slice(0, 10) : "";

const ticketId = (id) =>
  `ST-${String(id || "").slice(-6).toUpperCase()}`;

const getToday = () => {
  const now = new Date();

  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
};

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00Z`);

  return (
    Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

function isActive(ticket) {
  return ["Open", "In Progress"].includes(
    ticket.status
  );
}

function isOverdue(ticket) {
  return (
    isActive(ticket) &&
    Boolean(ticket.due) &&
    new Date(ticket.due).getTime() < Date.now()
  );
}

// ========================================
// FORM FIELD
// ========================================

function Field({ label, required, children }) {
  return (
    <label className="block space-y-2">
      <span className="text-sm font-medium text-gray-700">
        {label}

        {required && (
          <span className="ml-1 text-red-500">
            *
          </span>
        )}
      </span>

      {children}
    </label>
  );
}

// ========================================
// SERVICE TICKETS COMPONENT
// ========================================

export default function ServiceTickets() {
  const { user } = useOutletContext() || {};

  const isAdmin = user?.role === "Admin";

  const userId = user?._id || user?.id;

  const { record: people } = useRecord(
    "/quotations/assignees",
    "users"
  );

  const { record: orders } = useRecord(
    "/sales-orders",
    "orders"
  );

  const [tickets, setTickets] = useState([]);

  const [search, setSearch] = useState("");

  const [statusFilter, setStatusFilter] =
    useState("All");

  const [priorityFilter, setPriorityFilter] =
    useState("All");

  const [specialFilter, setSpecialFilter] =
    useState("All");

  const [showModal, setShowModal] =
    useState(false);

  const [editingId, setEditingId] =
    useState(null);

  const [form, setForm] = useState({
    ...emptyForm,
  });

  const [loading, setLoading] = useState(true);

  const [saving, setSaving] = useState(false);

  const [deletingId, setDeletingId] =
    useState(null);

  const [error, setError] = useState("");

  const [success, setSuccess] = useState("");

  const savingRef = useRef(false);

  const deletingRef = useRef(false);

  // ========================================
  // FETCH SERVICE TICKETS
  // ========================================

  function fetchTickets() {
    setLoading(true);
    setError("");
    return requestData();
  }

  async function requestData(signal) {


    try {
      const response = await axios.get(API_URL, {
        ...getAuthConfig(),
        signal,
      });

      setTickets(
        Array.isArray(response.data.tickets)
          ? response.data.tickets
          : []
      );
    } catch (err) {
      if (axios.isCancel(err)) return;

      setTickets([]);

      setError(
        err.response?.data?.message ||
          "Failed to fetch service tickets."
      );
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }

  const loadInitial = useEffectEvent(requestData);
  useEffect(() => {
    const controller = new AbortController();

    loadInitial(controller.signal);

    return () => controller.abort();
  }, []);

  // ========================================
  // PERMISSIONS
  // ========================================

  function canEdit(ticket) {
    return (
      isActive(ticket) &&
      (
        isAdmin ||
        String(ticket.createdBy) === String(userId)
      )
    );
  }

  function canDelete(ticket) {
    return (
      isAdmin &&
      ticket.status === "Open" &&
      !ticket.isEscalated &&
      !ticket.taskSummary?.total &&
      !ticket.attachments?.length &&
      !ticket.resolutionHistory?.length
    );
  }

  // ========================================
  // SEARCH AND FILTERS
  // ========================================

  const filteredTickets = tickets.filter(
    (ticket) => {
      const matchesSearch = [
        ticketId(ticket._id),
        ticket.customer,
        ticket.company,
        ticket.subject,
        ticket.description,
        ticket.assignedTo,
        ticket.priority,
        ticket.status,
        ticket.issueType,
      ].some((value) =>
        String(value || "")
          .toLowerCase()
          .includes(search.trim().toLowerCase())
      );

      const matchesStatus =
        statusFilter === "All" ||
        ticket.status === statusFilter;

      const matchesPriority =
        priorityFilter === "All" ||
        ticket.priority === priorityFilter;

      const matchesSpecial =
        specialFilter === "All" ||
        (
          specialFilter === "Overdue" &&
          isOverdue(ticket)
        ) ||
        (
          specialFilter === "Escalated" &&
          ticket.isEscalated
        ) ||
        (
          specialFilter === "Reopened" &&
          Number(ticket.reopenCount || 0) > 0
        );

      return (
        matchesSearch &&
        matchesStatus &&
        matchesPriority &&
        matchesSpecial
      );
    }
  );

  // ========================================
  // CREATE TICKET
  // ========================================

  function addTicket() {
    if (
      savingRef.current ||
      deletingRef.current ||
      loading
    ) {
      return;
    }

    setForm({
      ...emptyForm,
      date: getToday(),
      status: "Open",
      assignedUserId: userId || "",
      assignedTo: user?.name || "",
    });

    setEditingId(null);
    setError("");
    setSuccess("");
    setShowModal(true);
  }

  // ========================================
  // EDIT TICKET
  // ========================================

  function editTicket(ticket) {
    if (
      savingRef.current ||
      deletingRef.current ||
      loading ||
      !canEdit(ticket)
    ) {
      return;
    }

    setForm({
      customer: ticket.customer || "",
      company: ticket.company || "",
      subject: ticket.subject || "",
      description: ticket.description || "",
      assignedTo: ticket.assignedTo || "",
      assignedUserId: ticket.assignedUserId || "",
      issueType: ticket.issueType || "Other",
      orderId: ticket.orderId || "",
      due: formatDate(ticket.due),
      priority: ticket.priority || "Medium",
      status: ticket.status || "Open",
      date: formatDate(ticket.date),
      updatedAt: ticket.updatedAt || "",
    });

    setEditingId(ticket._id);
    setError("");
    setSuccess("");
    setShowModal(true);
  }

  function closeModal() {
    if (savingRef.current) return;

    setShowModal(false);
    setEditingId(null);
    setForm({ ...emptyForm });
    setError("");
  }

  // ========================================
  // FORM CHANGE
  // ========================================

  function handleChange(e) {
    if (savingRef.current) return;

    const { name, value } = e.target;

    setForm((old) => ({
      ...old,
      [name]: value,
    }));
  }

  // ========================================
  // EMPLOYEE ASSIGNMENT
  // ========================================

  function handleAssignee(e) {
    const id = e.target.value;

    const person = (people || []).find(
      (item) => String(item._id) === id
    );

    setForm((old) => ({
      ...old,
      assignedUserId: id,
      assignedTo:
        person?.name ||
        (
          id === String(userId)
            ? user?.name || ""
            : ""
        ),
    }));
  }

  // ========================================
  // LINK SALES ORDER
  // ========================================

  function handleOrderChange(e) {
    const id = e.target.value;

    const order = (orders || []).find(
      (item) => String(item._id) === id
    );

    setForm((old) => ({
      ...old,
      orderId: id,
      customer: order?.customer || old.customer,
      company: order?.company || old.company,
    }));
  }

  // ========================================
  // DELETE TICKET
  // ========================================

  async function deleteTicket(ticket) {
    if (
      deletingRef.current ||
      savingRef.current ||
      loading ||
      !canDelete(ticket)
    ) {
      return;
    }

    if (
      !window.confirm(
        `Delete service ticket ${ticketId(
          ticket._id
        )}?`
      )
    ) {
      return;
    }

    deletingRef.current = true;

    setDeletingId(ticket._id);
    setError("");
    setSuccess("");

    try {
      await axios.delete(
        `${API_URL}/${ticket._id}`,
        getAuthConfig()
      );

      setTickets((old) =>
        old.filter(
          (item) => item._id !== ticket._id
        )
      );

      setSuccess(
        "Service ticket deleted successfully."
      );
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Failed to delete service ticket."
      );
    } finally {
      deletingRef.current = false;
      setDeletingId(null);
    }
  }

  // ========================================
  // SAVE TICKET
  // ========================================

  async function saveTicket(e) {
    e.preventDefault();

    if (
      savingRef.current ||
      deletingRef.current
    ) {
      return;
    }

    setError("");
    setSuccess("");

    const payload = {
      customer: form.customer.trim(),
      company: form.company.trim(),
      subject: form.subject.trim(),
      description: form.description.trim(),
      assignedTo: form.assignedTo.trim(),
      assignedUserId: form.assignedUserId,
      issueType: form.issueType,
      orderId: form.orderId,
      due: form.due || null,
      priority: form.priority,
      date: form.date,

      ...(editingId
        ? { updatedAt: form.updatedAt }
        : { status: "Open" }),
    };

    if (
      !payload.customer ||
      !payload.company ||
      !payload.subject ||
      !payload.description ||
      !payload.assignedTo ||
      !payload.date
    ) {
      setError(
        "Please fill all required fields."
      );

      return;
    }

    if (!isValidDate(payload.date)) {
      setError("Please select a valid date.");
      return;
    }

    if (
      payload.due &&
      (
        !isValidDate(payload.due) ||
        payload.due < payload.date
      )
    ) {
      setError(
        "Due date cannot precede the ticket date."
      );

      return;
    }

    if (!priorities.includes(payload.priority)) {
      setError("Invalid ticket priority.");
      return;
    }

    savingRef.current = true;
    setSaving(true);

    try {
      if (editingId) {
        const response = await axios.put(
          `${API_URL}/${editingId}`,
          payload,
          getAuthConfig()
        );

        setTickets((old) =>
          old.map((ticket) =>
            ticket._id === editingId
              ? response.data.ticket
              : ticket
          )
        );

        setSuccess(
          "Service ticket updated successfully."
        );
      } else {
        const response = await axios.post(
          API_URL,
          payload,
          getAuthConfig()
        );

        setTickets((old) => [
          response.data.ticket,
          ...old,
        ]);

        setSuccess(
          "Service ticket created successfully."
        );
      }

      setShowModal(false);
      setForm({ ...emptyForm });
      setEditingId(null);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Failed to save service ticket."
      );

      if (
        [401, 403].includes(
          err.response?.status
        )
      ) {
        setTickets([]);
        setShowModal(false);
        setEditingId(null);
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  // ========================================
  // SUMMARY CARDS
  // ========================================

  const stats = [
    {
      title: "Total Tickets",
      value: tickets.length,
      icon: Ticket,
      color: "bg-purple-100 text-purple-700",
      filter: "All",
    },
    {
      title: "Open Tickets",
      value: tickets.filter(
        (t) => t.status === "Open"
      ).length,
      icon: AlertCircle,
      color: "bg-blue-100 text-blue-700",
      filter: "Open",
    },
    {
      title: "In Progress",
      value: tickets.filter(
        (t) => t.status === "In Progress"
      ).length,
      icon: Clock,
      color: "bg-yellow-100 text-yellow-700",
      filter: "In Progress",
    },
    {
      title: "Resolved Tickets",
      value: tickets.filter(
        (t) => t.status === "Resolved"
      ).length,
      icon: CheckCircle,
      color: "bg-green-100 text-green-700",
      filter: "Resolved",
    },
    {
      title: "Closed Tickets",
      value: tickets.filter(
        (t) => t.status === "Closed"
      ).length,
      icon: CheckCircle,
      color: "bg-gray-100 text-gray-700",
      filter: "Closed",
    },
    {
      title: "Overdue Tickets",
      value: tickets.filter(isOverdue).length,
      icon: Clock,
      color: "bg-red-100 text-red-700",
      special: "Overdue",
    },
    {
      title: "Escalated Tickets",
      value: tickets.filter(
        (t) => t.isEscalated
      ).length,
      icon: ShieldAlert,
      color: "bg-orange-100 text-orange-700",
      special: "Escalated",
    },
  ];

  function selectCard(stat) {
    setSearch("");
    setPriorityFilter("All");
    setStatusFilter(stat.filter || "All");
    setSpecialFilter(stat.special || "All");
  }

  function clearFilters() {
    setSearch("");
    setStatusFilter("All");
    setPriorityFilter("All");
    setSpecialFilter("All");
  }

  const assignees = [...(people || [])];

  if (
    userId &&
    !assignees.some(
      (person) =>
        String(person._id) === String(userId)
    )
  ) {
    assignees.push({
      _id: userId,
      name: user?.name || "Current User",
    });
  }

  // ========================================
  // PAGE UI
  // ========================================

  return (
    <div className="flex min-h-screen bg-[#f5f6fa]">

      <Sidebar />

      <div className="crm-surface min-w-0 flex-1">

        <Navbar />

        <main className="crm-page work-list space-y-4">

          {/* PAGE HEADER */}

          <div className="flex flex-wrap items-center justify-between gap-4">

            <div>

              <h1 className="text-2xl font-semibold text-gray-800">
                Service Tickets
              </h1>

              <p className="mt-1 text-sm text-gray-500">
                Manage customer issues, service requests
                and ticket resolutions.
              </p>

            </div>

            <div className="flex gap-3">

              <button
                type="button"
                onClick={() => fetchTickets()}
                disabled={
                  loading || saving || Boolean(deletingId)
                }
                className="flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm hover:bg-gray-50 disabled:opacity-50"
              >
                <RefreshCw
                  size={17}
                  className={
                    loading ? "animate-spin" : ""
                  }
                />

                Refresh

              </button>

              <button
                type="button"
                onClick={addTicket}
                disabled={
                  loading || saving || Boolean(deletingId)
                }
                className="flex items-center gap-2 rounded-lg bg-[#6a0dad] px-5 py-2.5 text-sm text-white hover:bg-purple-800 disabled:opacity-50"
              >
                <Plus size={19} />

                New Ticket

              </button>

            </div>

          </div>

          {/* ALERT MESSAGES */}

          {error && !showModal && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"
            >
              {error}
            </div>
          )}

          {success && (
            <div className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-700">
              {success}
            </div>
          )}

          {/* SUMMARY CARDS */}

          <SummaryGroup title="Ticket filters">
          <div className="grid grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">

            {stats.map((stat) => {
              const Icon = stat.icon;

              return (
                <button
                  type="button"
                  key={stat.title}
                  onClick={() => selectCard(stat)}
                  className="rounded-xl border border-gray-200 bg-white p-3 text-left transition hover:border-purple-400 hover:shadow-sm"
                >

                  <div className="flex items-center justify-between gap-2">

                    <p className="text-xs font-medium text-gray-500">
                      {stat.title}
                    </p>

                    <div
                      className={`rounded-lg p-2 ${stat.color}`}
                    >
                      <Icon size={19} />
                    </div>

                  </div>

                  <h2 className="mt-4 text-3xl font-semibold text-purple-800">
                    {loading ? "..." : stat.value}
                  </h2>

                </button>
              );
            })}

          </div>
          </SummaryGroup>

          {/* TICKET TABLE */}

          <section className="rounded-xl border border-gray-200 bg-white">

            <div className="space-y-4 p-5">

              <div className="flex flex-wrap items-center justify-between gap-3">

                <div>

                  <h2 className="font-semibold text-gray-800">
                    {isAdmin
                      ? "All Service Tickets"
                      : "My Service Tickets"}
                  </h2>

                  <p className="mt-1 text-xs text-gray-500">
                    {isAdmin
                      ? "Organization service tickets"
                      : "Tickets created by or assigned to you"}
                  </p>

                </div>

                <span className="text-sm text-gray-500">
                  {filteredTickets.length} tickets
                </span>

              </div>

              {/* FILTERS */}

              <div className="flex flex-wrap gap-3">

                <div className="flex min-w-[200px] flex-1 items-center gap-2 rounded-lg border border-gray-300 px-3 py-2">

                  <Search
                    size={18}
                    className="text-gray-400"
                  />

                  <input
                    value={search}
                    onChange={(e) =>
                      setSearch(e.target.value)
                    }
                    placeholder="Search tickets..."
                    className="w-full text-sm outline-none"
                  />

                </div>

                <select
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value)
                  }
                  className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
                >

                  <option value="All">
                    All Status
                  </option>

                  {statuses.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}

                </select>

                <select
                  value={priorityFilter}
                  onChange={(e) =>
                    setPriorityFilter(e.target.value)
                  }
                  className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
                >

                  <option value="All">
                    All Priorities
                  </option>

                  {priorities.map((priority) => (
                    <option
                      key={priority}
                      value={priority}
                    >
                      {priority}
                    </option>
                  ))}

                </select>

                <select
                  value={specialFilter}
                  onChange={(e) =>
                    setSpecialFilter(e.target.value)
                  }
                  className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
                >

                  <option value="All">
                    All Tickets
                  </option>

                  <option value="Overdue">
                    Overdue
                  </option>

                  <option value="Escalated">
                    Escalated
                  </option>

                  <option value="Reopened">
                    Reopened
                  </option>

                </select>

                <button
                  type="button"
                  onClick={clearFilters}
                  className="rounded-lg border border-purple-200 px-4 py-2 text-sm text-purple-700 hover:bg-purple-50"
                >
                  Clear Filters
                </button>

              </div>

            </div>

            {/* TABLE */}

            <div className="crm-table directory-table" role="region" aria-label="Service tickets" tabIndex={0}>

              <table className="w-full whitespace-nowrap text-left text-sm">

                <thead className="bg-purple-50 text-gray-600">

                  <tr>

                    {[
                      "Ticket ID",
                      "Customer",
                      "Subject",
                      "Assigned To",
                      "Created Date",
                      "Due Date",
                      "Priority",
                      "Status",
                      "Actions",
                    ].map((heading) => (
                      <th
                        key={heading}
                        className="px-4 py-4 font-medium"
                      >
                        {heading}
                      </th>
                    ))}

                  </tr>

                </thead>

                <tbody>

                  {loading ? (
                    <tr>
                      <td
                        colSpan={9}
                        className="p-12 text-center text-purple-700"
                      >
                        Loading service tickets...
                      </td>
                    </tr>
                  ) : filteredTickets.length === 0 ? (
                    <tr>
                      <td
                        colSpan={9}
                        className="p-12 text-center text-gray-400"
                      >

                        <Ticket
                          size={38}
                          className="mx-auto mb-3"
                        />

                        {error
                          ? "Unable to display tickets."
                          : "No service tickets found."}

                      </td>
                    </tr>
                  ) : (
                    filteredTickets.map((ticket) => (

                      <tr
                        key={ticket._id}
                        className="border-b border-gray-100 hover:bg-gray-50"
                      >

                        {/* TICKET ID */}

                        <td className="px-4 py-4">

                          <Link
                            to={`/service-tickets/${ticket._id}`}
                            className="font-medium text-purple-700 hover:underline"
                          >
                            {ticketId(ticket._id)}
                          </Link>

                        </td>

                        {/* CUSTOMER */}

                        <td className="px-4 py-4">

                          <p className="font-medium text-gray-800">
                            {ticket.customer}
                          </p>

                          <p className="mt-1 text-xs text-gray-500">
                            {ticket.company}
                          </p>

                        </td>

                        {/* SUBJECT */}

                        <td className="px-4 py-4">

                          <Link
                            to={`/service-tickets/${ticket._id}`}
                            className="block max-w-[240px] truncate font-medium hover:text-purple-700"
                            title={ticket.subject}
                          >
                            {ticket.subject}
                          </Link>

                          <p className="mt-1 text-xs text-gray-500">
                            {ticket.issueType || "Other"}
                          </p>

                          {ticket.isEscalated && (
                            <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-orange-100 px-2 py-1 text-xs text-orange-700">

                              <ShieldAlert size={12} />

                              Escalated

                            </span>
                          )}

                          {Number(
                            ticket.reopenCount || 0
                          ) > 0 && (
                            <p className="mt-1 text-xs text-purple-600">
                              Reopened {ticket.reopenCount} time(s)
                            </p>
                          )}

                        </td>

                        {/* ASSIGNEE */}

                        <td className="px-4 py-4 text-gray-600">
                          {ticket.assignedTo || "—"}
                        </td>

                        {/* CREATED DATE */}

                        <td className="px-4 py-4 text-gray-600">
                          {formatDate(ticket.date) || "—"}
                        </td>

                        {/* DUE DATE */}

                        <td className="px-4 py-4">

                          <p
                            className={
                              isOverdue(ticket)
                                ? "font-medium text-red-600"
                                : "text-gray-600"
                            }
                          >
                            {formatDate(ticket.due) || "—"}
                          </p>

                          {isOverdue(ticket) && (
                            <span className="text-xs text-red-600">
                              Overdue
                            </span>
                          )}

                        </td>

                        {/* PRIORITY */}

                        <td className="px-4 py-4">

                          <span
                            className={`rounded-full px-3 py-1 text-xs font-medium ${
                              priorityColors[
                                ticket.priority
                              ] || "bg-gray-100"
                            }`}
                          >
                            {ticket.priority}
                          </span>

                        </td>

                        {/* STATUS */}

                        <td className="px-4 py-4">

                          <span
                            className={`rounded-full px-3 py-1 text-xs font-medium ${
                              statusColors[
                                ticket.status
                              ] || "bg-gray-100"
                            }`}
                          >
                            {ticket.status}
                          </span>

                        </td>

                        {/* ACTIONS */}

                        <td className="px-4 py-4">

                          <div className="flex items-center gap-2">

                            <Link
                              to={`/service-tickets/${ticket._id}`}
                              title="View Ticket"
                              aria-label="View Ticket"
                              className="rounded-lg p-2 text-purple-700 hover:bg-purple-100"
                            >
                              <Eye size={18} />
                            </Link>

                            {canEdit(ticket) && (
                              <button
                                type="button"
                                onClick={() =>
                                  editTicket(ticket)
                                }
                                title="Edit Ticket"
                                aria-label="Edit Ticket"
                                disabled={
                                  saving ||
                                  Boolean(deletingId)
                                }
                                className="rounded-lg p-2 text-blue-600 hover:bg-blue-100 disabled:opacity-50"
                              >
                                <Pencil size={17} />
                              </button>
                            )}

                            {canDelete(ticket) && (
                              <button
                                type="button"
                                onClick={() =>
                                  deleteTicket(ticket)
                                }
                                title="Delete Ticket"
                                aria-label="Delete Ticket"
                                disabled={
                                  saving ||
                                  Boolean(deletingId)
                                }
                                className="rounded-lg p-2 text-red-600 hover:bg-red-100 disabled:opacity-50"
                              >

                                {deletingId === ticket._id ? (
                                  <RefreshCw
                                    size={17}
                                    className="animate-spin"
                                  />
                                ) : (
                                  <Trash2 size={17} />
                                )}

                              </button>
                            )}

                          </div>

                        </td>

                      </tr>
                    ))
                  )}

                </tbody>

              </table>

            </div>

            <div className="border-t border-gray-100 p-4 text-xs text-gray-500">
              Showing {filteredTickets.length} of{" "}
              {tickets.length} service tickets
            </div>

          </section>

        </main>
        <PageFooter />

      </div>

      {/* ========================================
          CREATE / EDIT TICKET MODAL
      ======================================== */}

      {showModal && (

        <ModalFrame label="Service ticket" onDismiss={closeModal} busy={saving}>

          <div
            aria-label={
              editingId
                ? "Edit Service Ticket"
                : "Create Service Ticket"
            }
            className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl bg-white shadow-xl"
          >

            {/* MODAL HEADER */}

            <div className="flex shrink-0 items-center justify-between border-b border-gray-200 p-5">

              <div>

                <h2 className="text-lg font-semibold text-purple-800">

                  {editingId
                    ? "Edit Service Ticket"
                    : "Create Service Ticket"}

                </h2>

                <p className="mt-1 text-xs text-gray-500">
                  Enter customer and service request details.
                </p>

              </div>

              <button
                type="button"
                onClick={closeModal}
                disabled={saving}
                aria-label="Close"
                className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
              >
                <X size={22} />
              </button>

            </div>

            {/* FORM */}

            <form
              onSubmit={saveTicket}
              className="flex min-h-0 flex-1 flex-col"
            >

              <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-6">

                {error && (
                  <div
                    role="alert"
                    className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
                  >
                    {error}
                  </div>
                )}

                {/* SALES ORDER */}

                <Field label="Related Sales Order">

                  <select
                    name="orderId"
                    value={form.orderId}
                    onChange={handleOrderChange}
                    disabled={saving}
                    className={inputClass}
                  >

                    <option value="">
                      No linked order
                    </option>

                    {form.orderId &&
                      !(orders || []).some(
                        (order) =>
                          order._id === form.orderId
                      ) && (
                        <option value={form.orderId}>
                          Existing linked order
                        </option>
                      )}

                    {(orders || []).map((order) => (
                      <option
                        key={order._id}
                        value={order._id}
                      >
                        SO-
                        {String(order._id)
                          .slice(-6)
                          .toUpperCase()}
                        {" — "}
                        {order.customer}
                        {" — "}
                        {order.company}
                      </option>
                    ))}

                  </select>

                </Field>

                <div className="grid gap-5 md:grid-cols-2">

                  {/* CUSTOMER */}

                  <Field label="Customer Name" required>

                    <input
                      name="customer"
                      value={form.customer}
                      onChange={handleChange}
                      required
                      disabled={
                        saving || Boolean(form.orderId)
                      }
                      placeholder="Enter customer name"
                      className={inputClass}
                    />

                  </Field>

                  {/* COMPANY */}

                  <Field label="Company Name" required>

                    <input
                      name="company"
                      value={form.company}
                      onChange={handleChange}
                      required
                      disabled={
                        saving || Boolean(form.orderId)
                      }
                      placeholder="Enter company name"
                      className={inputClass}
                    />

                  </Field>

                  {/* ISSUE TYPE */}

                  <Field label="Issue Type" required>

                    <select
                      name="issueType"
                      value={form.issueType}
                      onChange={handleChange}
                      disabled={saving}
                      className={inputClass}
                    >

                      {form.issueType &&
                        !issueTypes.includes(
                          form.issueType
                        ) && (
                          <option value={form.issueType}>
                            {form.issueType}
                          </option>
                        )}

                      {issueTypes.map((type) => (
                        <option key={type} value={type}>
                          {type}
                        </option>
                      ))}

                    </select>

                  </Field>

                  {/* ASSIGNED TO */}

                  <Field label="Assigned To" required>

                    <select
                      name="assignedUserId"
                      value={form.assignedUserId}
                      onChange={handleAssignee}
                      disabled={saving || !isAdmin}
                      className={inputClass}
                    >

                      <option value="">
                        {form.assignedTo ||
                          "Select employee"}
                      </option>

                      {form.assignedUserId &&
                        !assignees.some(
                          (person) =>
                            String(person._id) ===
                            String(form.assignedUserId)
                        ) && (
                          <option
                            value={form.assignedUserId}
                          >
                            {form.assignedTo}
                          </option>
                        )}

                      {assignees.map((person) => (
                        <option
                          key={person._id}
                          value={person._id}
                        >
                          {person.name}
                        </option>
                      ))}

                    </select>

                  </Field>

                  {/* PRIORITY */}

                  <Field label="Priority" required>

                    <select
                      name="priority"
                      value={form.priority}
                      onChange={handleChange}
                      disabled={saving}
                      className={inputClass}
                    >

                      {priorities.map((priority) => (
                        <option
                          key={priority}
                          value={priority}
                        >
                          {priority}
                        </option>
                      ))}

                    </select>

                  </Field>

                  {/* STATUS LOCKED */}

                  <Field label="Status">

                    <input
                      value={
                        editingId
                          ? form.status
                          : "Open"
                      }
                      readOnly
                      disabled
                      className={inputClass}
                    />

                    <p className="text-xs text-gray-500">
                      {editingId
                        ? "Update status from Ticket Details."
                        : "New tickets always start as Open."}
                    </p>

                  </Field>

                  {/* TICKET DATE */}

                  <Field label="Ticket Date" required>

                    <input
                      type="date"
                      name="date"
                      value={form.date}
                      onChange={handleChange}
                      required
                      disabled={saving}
                      className={inputClass}
                    />

                  </Field>

                  {/* DUE DATE */}

                  <Field label="Resolution Due Date">

                    <input
                      type="date"
                      name="due"
                      value={form.due}
                      min={form.date}
                      onChange={handleChange}
                      disabled={saving}
                      className={inputClass}
                    />

                  </Field>

                </div>

                {/* SUBJECT */}

                <Field label="Ticket Subject" required>

                  <input
                    name="subject"
                    value={form.subject}
                    onChange={handleChange}
                    required
                    maxLength={200}
                    disabled={saving}
                    placeholder="Enter ticket subject"
                    className={inputClass}
                  />

                </Field>

                {/* DESCRIPTION */}

                <Field label="Issue Description" required>

                  <textarea
                    name="description"
                    value={form.description}
                    onChange={handleChange}
                    required
                    rows={5}
                    maxLength={4000}
                    disabled={saving}
                    placeholder="Describe the customer issue..."
                    className={inputClass}
                  />

                </Field>

              </div>

              {/* MODAL FOOTER */}

              <div className="flex shrink-0 justify-end gap-3 border-t border-gray-200 bg-white p-5">

                <button
                  type="button"
                  onClick={closeModal}
                  disabled={saving}
                  className="rounded-lg border border-gray-300 px-5 py-2.5 text-sm text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="flex items-center gap-2 rounded-lg bg-[#6a0dad] px-6 py-2.5 text-sm text-white hover:bg-purple-800 disabled:opacity-50"
                >

                  {saving && (
                    <RefreshCw
                      size={16}
                      className="animate-spin"
                    />
                  )}

                  {saving
                    ? "Saving..."
                    : editingId
                    ? "Update Ticket"
                    : "Create Ticket"}

                </button>

              </div>

            </form>

          </div>

        </ModalFrame>
      )}

    </div>
  );
}