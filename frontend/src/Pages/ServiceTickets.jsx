
import { useState, useEffect } from "react";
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
} from "lucide-react";

const API_URL = `${import.meta.env.VITE_API_URL}/api/service-tickets`;

const getAuthConfig = () => ({
  headers: {
    Authorization: `Bearer ${
      localStorage.getItem("token") ||
      sessionStorage.getItem("token")
    }`,
  },
});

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
  `ST-${id.slice(-6).toUpperCase()}`;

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

export default function ServiceTickets() {
  const [tickets, setTickets] = useState([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [priorityFilter, setPriorityFilter] = useState("All");
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Fetch Service Tickets
  async function fetchTickets() {
    setLoading(true);
    setError("");

    try {
      const response = await axios.get(
        API_URL,
        getAuthConfig()
      );

      setTickets(response.data.tickets);
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Failed to fetch service tickets."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchTickets();
  }, []);

  // Search and Filters
  const filteredTickets = tickets.filter((ticket) => {
    const matchesSearch = [
      ticketId(ticket._id),
      ticket.customer,
      ticket.company,
      ticket.subject,
      ticket.assignedTo,
    ].some((value) =>
      String(value || "")
        .toLowerCase()
        .includes(search.toLowerCase())
    );

    return (
      matchesSearch &&
      (statusFilter === "All" ||
        ticket.status === statusFilter) &&
      (priorityFilter === "All" ||
        ticket.priority === priorityFilter)
    );
  });

  // Create Ticket Modal
  function addTicket() {
    setForm({ ...emptyForm });
    setEditingId(null);
    setError("");
    setShowModal(true);
  }

  // Edit Ticket Modal
  function editTicket(ticket) {
    setForm({
      customer: ticket.customer,
      company: ticket.company,
      subject: ticket.subject,
      description: ticket.description,
      assignedTo: ticket.assignedTo,
      priority: ticket.priority,
      status: ticket.status,
      date: formatDate(ticket.date),
    });

    setEditingId(ticket._id);
    setError("");
    setShowModal(true);
  }

  // Delete Service Ticket
  async function deleteTicket(id) {
    if (!window.confirm("Delete this service ticket?")) {
      return;
    }

    setError("");

    try {
      await axios.delete(
        `${API_URL}/${id}`,
        getAuthConfig()
      );

      setTickets((old) =>
        old.filter((ticket) => ticket._id !== id)
      );
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Failed to delete service ticket."
      );
    }
  }

  // Create or Update Ticket
  async function saveTicket(e) {
    e.preventDefault();
    setSaving(true);
    setError("");

    try {
      if (editingId) {
        const response = await axios.put(
          `${API_URL}/${editingId}`,
          form,
          getAuthConfig()
        );

        setTickets((old) =>
          old.map((ticket) =>
            ticket._id === editingId
              ? response.data.ticket
              : ticket
          )
        );
      } else {
        const response = await axios.post(
          API_URL,
          form,
          getAuthConfig()
        );

        setTickets((old) => [
          response.data.ticket,
          ...old,
        ]);
      }

      setShowModal(false);
      setForm({ ...emptyForm });
      setEditingId(null);
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Failed to save service ticket."
      );
    } finally {
      setSaving(false);
    }
  }

  // Dynamic Summary Cards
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
  ];

  return (
    <div className="flex min-h-screen bg-[#f4f5f9]">

      <Sidebar />

      <div className="flex-1 min-w-0">

        <Navbar />

        <main className="p-6">

          {/* Page Heading */}

          <div className="flex flex-wrap justify-between items-center gap-4 mb-6">

            <div>
              <h1 className="text-2xl font-semibold">
                Service Tickets
              </h1>

              <p className="text-sm text-gray-500 mt-2">
                Manage customer complaints, service requests and support tickets.
              </p>
            </div>

            <button
              onClick={addTicket}
              disabled={loading}
              className="flex items-center gap-2 bg-[#700ba8] text-white px-4 py-3 rounded-lg cursor-pointer disabled:opacity-50"
            >
              <Plus size={18} />
              Create Ticket
            </button>

          </div>

          {/* Error Message */}

          {error && !showModal && (
            <div className="bg-red-50 border border-red-200 text-red-600 p-3 rounded-lg mb-5">
              {error}
            </div>
          )}

          {/* Summary Cards */}

          <div className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-6">

            {stats.map(({ title, value, icon: Icon, color }) => (

              <div
                key={title}
                className="bg-white border border-gray-200 rounded-xl p-5"
              >

                <div className="flex justify-between items-center">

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

          {/* Tickets Table */}

          <div className="bg-white rounded-xl border border-gray-200">

            <div className="flex flex-wrap justify-between items-center gap-4 p-5">

              <h2 className="font-semibold">
                All Service Tickets
              </h2>

              <div className="flex flex-wrap gap-3">

                <div className="flex items-center gap-2 border border-gray-300 rounded-lg px-3 py-2">

                  <Search size={18} className="text-gray-400" />

                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search tickets..."
                    className="outline-none text-sm"
                  />

                </div>

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="border border-gray-300 rounded-lg px-3 py-2 text-sm"
                >
                  <option value="All">All Status</option>
                  <option>Open</option>
                  <option>In Progress</option>
                  <option>Resolved</option>
                  <option>Closed</option>
                </select>

                <select
                  value={priorityFilter}
                  onChange={(e) => setPriorityFilter(e.target.value)}
                  className="border border-gray-300 rounded-lg px-3 py-2 text-sm"
                >
                  <option value="All">All Priorities</option>
                  <option>Low</option>
                  <option>Medium</option>
                  <option>High</option>
                  <option>Urgent</option>
                </select>

              </div>

            </div>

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

                  ) : (

                    filteredTickets.map((ticket) => (

                      <tr
                        key={ticket._id}
                        className="border-b border-gray-100 hover:bg-gray-50"
                      >

                        <td
                          className="px-4 py-4 text-purple-700 font-medium"
                          title={ticket._id}
                        >
                          {ticketId(ticket._id)}
                        </td>

                        <td className="px-4 py-4">

                          <p className="font-medium">
                            {ticket.customer}
                          </p>

                          <p className="text-xs text-gray-400 mt-1">
                            {ticket.company}
                          </p>

                        </td>

                        <td className="px-4 py-4">
                          {ticket.subject}
                        </td>

                        <td className="px-4 py-4">
                          {ticket.assignedTo}
                        </td>

                        <td className="px-4 py-4">
                          {formatDate(ticket.date)}
                        </td>

                        <td className="px-4 py-4">

                          <span className={`px-3 py-1 rounded-full text-xs ${priorityColors[ticket.priority]}`}>
                            {ticket.priority}
                          </span>

                        </td>

                        <td className="px-4 py-4">

                          <span className={`px-3 py-1 rounded-full text-xs ${statusColors[ticket.status]}`}>
                            {ticket.status}
                          </span>

                        </td>

                        <td className="px-4 py-4">

                          <div className="flex gap-3">

                            <button
                              onClick={() => editTicket(ticket)}
                              className="text-purple-700 cursor-pointer"
                              title="Edit Ticket"
                            >
                              <Pencil size={17} />
                            </button>

                            <button
                              onClick={() => deleteTicket(ticket._id)}
                              className="text-red-500 cursor-pointer"
                              title="Delete Ticket"
                            >
                              <Trash2 size={17} />
                            </button>

                          </div>

                        </td>

                      </tr>

                    ))

                  )}

                  {!loading &&
                    !error &&
                    filteredTickets.length === 0 && (

                    <tr>

                      <td
                        colSpan={8}
                        className="text-center p-10 text-gray-400"
                      >
                        No service tickets found.
                      </td>

                    </tr>

                  )}

                </tbody>

              </table>

            </div>

            <div className="p-4 text-sm text-gray-500">
              Showing {filteredTickets.length} of {tickets.length} tickets
            </div>

          </div>

        </main>

      </div>

      {/* Create / Edit Ticket Modal */}

      {showModal && (

        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">

          <div className="bg-white rounded-xl w-full max-w-xl p-6 max-h-[90vh] overflow-y-auto">

            <div className="flex justify-between items-center mb-6">

              <h2 className="text-xl font-semibold">
                {editingId
                  ? "Edit Service Ticket"
                  : "Create Service Ticket"}
              </h2>

              <button
                onClick={() => setShowModal(false)}
                disabled={saving}
                aria-label="Close"
                className="cursor-pointer"
              >
                <X size={22} />
              </button>

            </div>

            {error && (
              <div className="bg-red-50 border border-red-200 text-red-600 p-3 rounded-lg mb-4 text-sm">
                {error}
              </div>
            )}

            <form onSubmit={saveTicket} className="space-y-4">

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

                {[
                  ["customer", "Customer Name", "text"],
                  ["company", "Company Name", "text"],
                  ["subject", "Ticket Subject", "text"],
                  ["assignedTo", "Assigned Employee", "text"],
                  ["date", "Created Date", "date"],
                ].map(([key, label, type]) => (

                  <div key={key}>

                    <label className="block text-sm font-medium mb-2">
                      {label}
                    </label>

                    <input
                      type={type}
                      required
                      value={form[key]}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          [key]: e.target.value,
                        })
                      }
                      className="w-full border border-gray-300 rounded-lg p-3 outline-none focus:border-purple-700"
                    />

                  </div>

                ))}

              </div>

              <div>

                <label className="block text-sm font-medium mb-2">
                  Issue Description
                </label>

                <textarea
                  required
                  rows={4}
                  value={form.description}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      description: e.target.value,
                    })
                  }
                  placeholder="Describe the customer's issue..."
                  className="w-full border border-gray-300 rounded-lg p-3 outline-none focus:border-purple-700"
                />

              </div>

              <div className="grid grid-cols-2 gap-4">

                <div>

                  <label className="block text-sm font-medium mb-2">
                    Priority
                  </label>

                  <select
                    value={form.priority}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        priority: e.target.value,
                      })
                    }
                    className="w-full border border-gray-300 rounded-lg p-3"
                  >
                    <option>Low</option>
                    <option>Medium</option>
                    <option>High</option>
                    <option>Urgent</option>
                  </select>

                </div>

                <div>

                  <label className="block text-sm font-medium mb-2">
                    Ticket Status
                  </label>

                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        status: e.target.value,
                      })
                    }
                    className="w-full border border-gray-300 rounded-lg p-3"
                  >
                    <option>Open</option>
                    <option>In Progress</option>
                    <option>Resolved</option>
                    <option>Closed</option>
                  </select>

                </div>

              </div>

              <div className="flex justify-end gap-3 pt-4">

                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setShowModal(false)}
                  className="border border-gray-300 px-5 py-2 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="bg-[#700ba8] text-white px-5 py-2 rounded-lg cursor-pointer disabled:opacity-50"
                >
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
