import { useState, useEffect, useRef } from "react";
import { useOutletContext } from "react-router-dom";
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
} from "lucide-react";

// ========================================
// API CONFIGURATION
// ========================================

const BASE_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:5000"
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
// DEFAULT FORM AND HELPERS
// ========================================

const emptyForm = {
  customer: "",
  company: "",
  subject: "",
  description: "",
  assignedTo: "",
  priority: "Medium",
  status: "Open",
  date: "",
};

const formatDate = (date) =>
  date ? String(date).slice(0, 10) : "";

const ticketId = (id) =>
  `ST-${String(id || "").slice(-6).toUpperCase()}`;

const getToday = () => {
  const now = new Date();

  const year = now.getFullYear();

  const month = String(
    now.getMonth() + 1
  ).padStart(2, "0");

  const day = String(
    now.getDate()
  ).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00Z`);

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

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
  "w-full border border-gray-300 rounded-lg p-3 outline-none focus:border-purple-700 disabled:bg-gray-100";

// ========================================
// SERVICE TICKETS COMPONENT
// ========================================

export default function ServiceTickets() {
  const { user } = useOutletContext() || {};

  const isAdmin = user?.role === "Admin";

  const [tickets, setTickets] = useState([]);
  const [search, setSearch] = useState("");

  const [statusFilter, setStatusFilter] =
    useState("All");

  const [priorityFilter, setPriorityFilter] =
    useState("All");

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);

  const [form, setForm] = useState({
    ...emptyForm,
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const savingRef = useRef(false);
  const deletingRef = useRef(false);

  // ========================================
  // FETCH SERVICE TICKETS
  // ========================================

  async function fetchTickets(signal) {
    setLoading(true);
    setError("");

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

  useEffect(() => {
    const controller = new AbortController();

    fetchTickets(controller.signal);

    return () => controller.abort();
  }, []);

  // ========================================
  // SEARCH AND FILTERS
  // ========================================

  const filteredTickets = tickets.filter((ticket) => {
    const matchesSearch = [
      ticketId(ticket._id),
      ticket.customer,
      ticket.company,
      ticket.subject,
      ticket.description,
      ticket.assignedTo,
      ticket.priority,
      ticket.status,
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

    return (
      matchesSearch &&
      matchesStatus &&
      matchesPriority
    );
  });

  // ========================================
  // CREATE TICKET MODAL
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
    });

    setEditingId(null);
    setError("");
    setSuccess("");
    setShowModal(true);
  }

  // ========================================
  // EDIT TICKET MODAL
  // ========================================

  function editTicket(ticket) {
    if (
      savingRef.current ||
      deletingRef.current ||
      loading
    ) {
      return;
    }

    setForm({
      customer: ticket.customer || "",
      company: ticket.company || "",
      subject: ticket.subject || "",
      description: ticket.description || "",
      assignedTo: ticket.assignedTo || "",
      priority: ticket.priority || "Medium",
      status: ticket.status || "Open",
      date: formatDate(ticket.date),
    });

    setEditingId(ticket._id);
    setError("");
    setSuccess("");
    setShowModal(true);
  }

  // ========================================
  // CLOSE MODAL
  // ========================================

  function closeModal() {
    if (savingRef.current) return;

    setShowModal(false);
    setEditingId(null);
    setForm({ ...emptyForm });
    setError("");
  }

  // ========================================
  // HANDLE FORM CHANGE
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
  // DELETE SERVICE TICKET
  // ========================================

  async function deleteTicket(ticket) {
    if (
      deletingRef.current ||
      savingRef.current ||
      loading
    ) {
      return;
    }

    if (
      !window.confirm(
        `Delete service ticket ${ticketId(ticket._id)}?`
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

      if ([401, 403].includes(err.response?.status)) {
        setTickets([]);
      }
    } finally {
      deletingRef.current = false;
      setDeletingId(null);
    }
  }

  // ========================================
  // CREATE OR UPDATE TICKET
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
      priority: form.priority,
      status: form.status,
      date: form.date,
    };

    // Required field validation

    if (
      !payload.customer ||
      !payload.company ||
      !payload.subject ||
      !payload.description ||
      !payload.assignedTo ||
      !payload.date
    ) {
      setError("Please fill all required fields.");
      return;
    }

    // Date validation

    if (!isValidDate(payload.date)) {
      setError("Please select a valid date.");
      return;
    }

    // Priority validation

    if (!priorities.includes(payload.priority)) {
      setError("Invalid ticket priority.");
      return;
    }

    // Status validation

    if (!statuses.includes(payload.status)) {
      setError("Invalid ticket status.");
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

      if ([401, 403].includes(err.response?.status)) {
        setTickets([]);
        setShowModal(false);
        setEditingId(null);
        setForm({ ...emptyForm });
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
    },
    {
      title: "Open Tickets",
      value: tickets.filter(
        (t) => t.status === "Open"
      ).length,
      icon: AlertCircle,
      color: "bg-blue-100 text-blue-700",
    },
    {
      title: "In Progress",
      value: tickets.filter(
        (t) => t.status === "In Progress"
      ).length,
      icon: Clock,
      color: "bg-yellow-100 text-yellow-700",
    },
    {
      title: "Resolved Tickets",
      value: tickets.filter(
        (t) => t.status === "Resolved"
      ).length,
      icon: CheckCircle,
      color: "bg-green-100 text-green-700",
    },
    {
      title: "Closed Tickets",
      value: tickets.filter(
        (t) => t.status === "Closed"
      ).length,
      icon: CheckCircle,
      color: "bg-gray-100 text-gray-700",
    },
  ];

  return (
    <div className="flex min-h-screen bg-[#f4f5f9]">

      <Sidebar />

      <div className="flex-1 min-w-0">

        <Navbar />

        <main className="p-6">

          {/* PAGE HEADING */}

          <div className="flex flex-wrap justify-between items-center gap-4 mb-6">

            <div>

              <h1 className="text-2xl font-semibold text-gray-800">
                Service Tickets
              </h1>

              <p className="text-sm text-gray-500 mt-2">
                {isAdmin
                  ? "Manage all organization complaints, service requests and support tickets."
                  : "Manage your customer complaints, service requests and support tickets."}
              </p>

            </div>

            <div className="flex items-center gap-3">

              <button
                onClick={() => fetchTickets()}
                disabled={
                  loading ||
                  saving ||
                  Boolean(deletingId)
                }
                title="Refresh Tickets"
                className="flex items-center gap-2 bg-white border border-gray-300 text-gray-700 px-4 py-3 rounded-lg cursor-pointer disabled:opacity-50"
              >

                <RefreshCw
                  size={18}
                  className={loading ? "animate-spin" : ""}
                />

                Refresh

              </button>

              <button
                onClick={addTicket}
                disabled={
                  loading ||
                  saving ||
                  Boolean(deletingId)
                }
                className="flex items-center gap-2 bg-[#700ba8] hover:bg-purple-900 text-white px-4 py-3 rounded-lg cursor-pointer disabled:opacity-50"
              >

                <Plus size={18} />

                Create Ticket

              </button>

            </div>

          </div>

          {/* ERROR MESSAGE */}

          {error && !showModal && (

            <div className="flex items-center justify-between gap-3 bg-red-50 border border-red-200 text-red-700 p-4 rounded-lg mb-5">

              <div className="flex items-center gap-2">

                <AlertCircle size={19} />

                <span>{error}</span>

              </div>

              <button
                onClick={() => setError("")}
                aria-label="Dismiss error"
                className="cursor-pointer"
              >

                <X size={18} />

              </button>

            </div>

          )}

          {/* SUCCESS MESSAGE */}

          {success && (

            <div className="flex items-center justify-between gap-3 bg-green-50 border border-green-200 text-green-700 p-4 rounded-lg mb-5">

              <div className="flex items-center gap-2">

                <CheckCircle size={19} />

                <span>{success}</span>

              </div>

              <button
                onClick={() => setSuccess("")}
                aria-label="Dismiss success message"
                className="cursor-pointer"
              >

                <X size={18} />

              </button>

            </div>

          )}

          {/* SUMMARY CARDS */}

          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4 mb-6">

            {stats.map(({ title, value, icon: Icon, color }) => (

              <div
                key={title}
                className="bg-white border border-gray-200 rounded-xl p-5"
              >

                <div className="flex justify-between items-center gap-2">

                  <p className="text-sm text-gray-500">
                    {title}
                  </p>

                  <div className={`p-2 rounded-lg ${color}`}>

                    <Icon size={20} />

                  </div>

                </div>

                <h2 className="text-3xl font-semibold text-purple-800 mt-3">

                  {loading ? "..." : value}

                </h2>

              </div>

            ))}

          </div>

          {/* SERVICE TICKETS TABLE */}

          <div className="bg-white rounded-xl border border-gray-200">

            <div className="flex flex-wrap justify-between items-center gap-4 p-5">

              <div>

                <h2 className="font-semibold text-gray-800">

                  {isAdmin
                    ? "All Service Tickets"
                    : "My Service Tickets"}

                </h2>

                <p className="text-xs text-gray-500 mt-1">

                  {isAdmin
                    ? "Organization service tickets"
                    : "Service tickets created by you"}

                </p>

              </div>

              <div className="flex flex-wrap gap-3">

                {/* SEARCH */}

                <div className="flex items-center gap-2 border border-gray-300 rounded-lg px-3 py-2">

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
                    className="outline-none text-sm"
                  />

                </div>

                {/* STATUS FILTER */}

                <select
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value)
                  }
                  className="border border-gray-300 rounded-lg px-3 py-2 text-sm"
                >

                  <option value="All">
                    All Status
                  </option>

                  {statuses.map((status) => (

                    <option
                      key={status}
                      value={status}
                    >
                      {status}
                    </option>

                  ))}

                </select>

                {/* PRIORITY FILTER */}

                <select
                  value={priorityFilter}
                  onChange={(e) =>
                    setPriorityFilter(e.target.value)
                  }
                  className="border border-gray-300 rounded-lg px-3 py-2 text-sm"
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

              </div>

            </div>

            {/* TABLE */}

            <div className="overflow-x-auto">

              <table className="w-full text-sm text-left whitespace-nowrap">

                <thead className="bg-purple-50 text-gray-600">

                  <tr>

                    {[
                      "Ticket ID",
                      "Customer",
                      "Subject",
                      "Assigned To",
                      "Created Date",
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
                        colSpan={8}
                        className="text-center p-10 text-purple-700"
                      >

                        Loading service tickets...

                      </td>

                    </tr>

                  ) : filteredTickets.length === 0 ? (

                    <tr>

                      <td
                        colSpan={8}
                        className="text-center p-12 text-gray-400"
                      >

                        <Ticket
                          size={38}
                          className="mx-auto mb-3"
                        />

                        {error
                          ? "Unable to display service tickets."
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

                        <td
                          className="px-4 py-4 text-purple-700 font-medium"
                          title={ticket._id}
                        >

                          {ticketId(ticket._id)}

                        </td>

                        {/* CUSTOMER */}

                        <td className="px-4 py-4">

                          <p className="font-medium text-gray-800">

                            {ticket.customer}

                          </p>

                          <p className="text-xs text-gray-400 mt-1">

                            {ticket.company}

                          </p>

                        </td>

                        {/* SUBJECT */}

                        <td className="px-4 py-4">

                          <p
                            className="font-medium max-w-[240px] truncate"
                            title={ticket.subject}
                          >

                            {ticket.subject}

                          </p>

                          <p
                            className="text-xs text-gray-400 mt-1 max-w-[240px] truncate"
                            title={ticket.description}
                          >

                            {ticket.description}

                          </p>

                        </td>

                        {/* ASSIGNED TO */}

                        <td className="px-4 py-4">

                          {ticket.assignedTo}

                        </td>

                        {/* DATE */}

                        <td className="px-4 py-4">

                          {formatDate(ticket.date)}

                        </td>

                        {/* PRIORITY */}

                        <td className="px-4 py-4">

                          <span
                            className={`px-3 py-1 rounded-full text-xs font-medium ${
                              priorityColors[ticket.priority] ||
                              "bg-gray-100 text-gray-700"
                            }`}
                          >

                            {ticket.priority}

                          </span>

                        </td>

                        {/* STATUS */}

                        <td className="px-4 py-4">

                          <span
                            className={`px-3 py-1 rounded-full text-xs font-medium ${
                              statusColors[ticket.status] ||
                              "bg-gray-100 text-gray-700"
                            }`}
                          >

                            {ticket.status}

                          </span>

                        </td>

                        {/* ACTIONS */}

                        <td className="px-4 py-4">

                          <div className="flex items-center gap-3">

                            <button
                              onClick={() =>
                                editTicket(ticket)
                              }
                              disabled={
                                saving ||
                                Boolean(deletingId)
                              }
                              className="text-purple-700 hover:text-purple-900 cursor-pointer disabled:opacity-50"
                              title="Edit Ticket"
                            >

                              <Pencil size={17} />

                            </button>

                            <button
                              onClick={() =>
                                deleteTicket(ticket)
                              }
                              disabled={
                                saving ||
                                Boolean(deletingId)
                              }
                              className="text-red-500 hover:text-red-700 cursor-pointer disabled:opacity-50"
                              title="Delete Ticket"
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

                          </div>

                        </td>

                      </tr>

                    ))

                  )}

                </tbody>

              </table>

            </div>

            {/* TABLE FOOTER */}

            <div className="border-t border-gray-100 p-4 text-sm text-gray-500">

              Showing {filteredTickets.length} of{" "}
              {tickets.length} tickets

            </div>

          </div>

        </main>

      </div>

      {/* ======================================== */}
      {/* CREATE / EDIT TICKET MODAL */}
      {/* ======================================== */}

      {showModal && (

        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">

          <div className="bg-white rounded-xl w-full max-w-xl p-6 max-h-[90vh] overflow-y-auto">

            {/* MODAL HEADER */}

            <div className="flex justify-between items-center mb-6">

              <div>

                <h2 className="text-xl font-semibold text-gray-800">

                  {editingId
                    ? "Edit Service Ticket"
                    : "Create Service Ticket"}

                </h2>

                <p className="text-sm text-gray-500 mt-1">

                  {editingId
                    ? "Update service ticket information."
                    : "Enter customer issue and service details."}

                </p>

              </div>

              <button
                onClick={closeModal}
                disabled={saving}
                aria-label="Close"
                className="text-gray-500 hover:text-gray-800 cursor-pointer disabled:opacity-50"
              >

                <X size={22} />

              </button>

            </div>

            {/* FORM ERROR */}

            {error && (

              <div className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-700 p-3 rounded-lg mb-4 text-sm">

                <AlertCircle
                  size={18}
                  className="shrink-0"
                />

                {error}

              </div>

            )}

            {/* TICKET FORM */}

            <form
              onSubmit={saveTicket}
              className="space-y-4"
            >

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

                {[
                  ["customer", "Customer Name", "text"],
                  ["company", "Company Name", "text"],
                  ["subject", "Ticket Subject", "text"],
                  ["assignedTo", "Assigned Employee", "text"],
                  ["date", "Created Date", "date"],
                ].map(([key, label, type]) => (

                  <div key={key}>

                    <label
                      htmlFor={`ticket-${key}`}
                      className="block text-sm font-medium mb-2"
                    >

                      {label} *

                    </label>

                    <input
                      id={`ticket-${key}`}
                      name={key}
                      type={type}
                      required
                      disabled={saving}
                      value={form[key]}
                      onChange={handleChange}
                      className={inputClass}
                    />

                  </div>

                ))}

              </div>

              {/* DESCRIPTION */}

              <div>

                <label
                  htmlFor="ticket-description"
                  className="block text-sm font-medium mb-2"
                >

                  Issue Description *

                </label>

                <textarea
                  id="ticket-description"
                  name="description"
                  required
                  rows={4}
                  disabled={saving}
                  value={form.description}
                  onChange={handleChange}
                  placeholder="Describe the customer's issue..."
                  className={inputClass}
                />

              </div>

              {/* PRIORITY AND STATUS */}

              <div className="grid grid-cols-2 gap-4">

                <div>

                  <label
                    htmlFor="ticket-priority"
                    className="block text-sm font-medium mb-2"
                  >

                    Priority

                  </label>

                  <select
                    id="ticket-priority"
                    name="priority"
                    value={form.priority}
                    disabled={saving}
                    onChange={handleChange}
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

                </div>

                <div>

                  <label
                    htmlFor="ticket-status"
                    className="block text-sm font-medium mb-2"
                  >

                    Ticket Status

                  </label>

                  <select
                    id="ticket-status"
                    name="status"
                    value={form.status}
                    disabled={saving}
                    onChange={handleChange}
                    className={inputClass}
                  >

                    {statuses.map((status) => (

                      <option
                        key={status}
                        value={status}
                      >

                        {status}

                      </option>

                    ))}

                  </select>

                </div>

              </div>

              {/* FORM BUTTONS */}

              <div className="flex justify-end gap-3 pt-4">

                <button
                  type="button"
                  disabled={saving}
                  onClick={closeModal}
                  className="border border-gray-300 px-5 py-2 rounded-lg cursor-pointer disabled:opacity-50"
                >

                  Cancel

                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="flex items-center gap-2 bg-[#700ba8] hover:bg-purple-900 text-white px-5 py-2 rounded-lg cursor-pointer disabled:opacity-50"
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
                    : "Save Ticket"}

                </button>

              </div>

            </form>

          </div>

        </div>

      )}

    </div>
  );
}