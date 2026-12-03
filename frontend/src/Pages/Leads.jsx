
import { useState, useEffect } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";

import {
  Plus,
  Search,
  Pencil,
  Trash2,
  X,
  ShoppingCart,
  CheckCircle,
} from "lucide-react";

const API_URL = `${import.meta.env.VITE_API_URL}/api/leads`;

const ORDERS_API =
  `${import.meta.env.VITE_API_URL}/api/sales-orders`;

const getAuthConfig = () => ({
  headers: {
    Authorization: `Bearer ${
      localStorage.getItem("token") ||
      sessionStorage.getItem("token")
    }`,
  },
});

const emptyForm = {
  name: "",
  company: "",
  email: "",
  phone: "",
  location: "",
  value: "",
  status: "Open",
};

export default function Leads() {
  const navigate = useNavigate();

  const [leads, setLeads] = useState([]);
  const [convertedIds, setConvertedIds] = useState([]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("All");
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function handleError(err, message) {
    if (err.response?.status === 401) {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      sessionStorage.removeItem("token");
      sessionStorage.removeItem("user");

      navigate("/", { replace: true });
      return;
    }

    setError(err.response?.data?.message || message);
  }

  // Fetch Leads and Converted Orders
  async function fetchLeads() {
    setLoading(true);
    setError("");

    try {
      const [leadsResponse, ordersResponse] =
        await Promise.all([
          axios.get(API_URL, getAuthConfig()),
          axios.get(ORDERS_API, getAuthConfig()),
        ]);

      setLeads(leadsResponse.data.leads);

      const ids = ordersResponse.data.orders
        .filter((order) => order.leadId)
        .map((order) => String(order.leadId));

      setConvertedIds(ids);
    } catch (err) {
      handleError(err, "Failed to fetch leads.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchLeads();
  }, []);

  const getDisplayId = (lead) =>
    `LD-${lead._id.slice(-6).toUpperCase()}`;

  const isConverted = (lead) =>
    convertedIds.includes(String(lead._id));

  // Search and Filter
  const filteredLeads = leads.filter((lead) => {
    const matchesSearch = [
      lead.name,
      lead.company,
      lead.email,
      lead.phone,
      lead.location,
      lead._id,
      getDisplayId(lead),
    ].some((item) =>
      String(item || "")
        .toLowerCase()
        .includes(search.toLowerCase())
    );

    return (
      matchesSearch &&
      (status === "All" || lead.status === status)
    );
  });

  // Add Lead
  function addLead() {
    setForm({ ...emptyForm });
    setEditingId(null);
    setError("");
    setShowModal(true);
  }

  // Edit Lead
  function editLead(lead) {
    setForm({
      name: lead.name,
      company: lead.company,
      email: lead.email,
      phone: lead.phone,
      location: lead.location,
      value: lead.value,
      status: lead.status,
    });

    setEditingId(lead._id);
    setError("");
    setShowModal(true);
  }

  // Convert Won Lead to Sales Order
  function convertLead(lead) {
    if (lead.status !== "Won") {
      setError("Only won leads can be converted.");
      return;
    }

    if (isConverted(lead)) {
      setError("This lead is already converted.");
      return;
    }

    navigate("/sales-orders", {
      state: {
        convertLead: lead,
      },
    });
  }

  // Delete Lead
  async function deleteLead(id) {
    if (convertedIds.includes(String(id))) {
      setError(
        "This lead is linked to a sales order and cannot be deleted here."
      );
      return;
    }

    if (
      !window.confirm(
        "Are you sure you want to delete this lead?"
      )
    ) {
      return;
    }

    setError("");

    try {
      await axios.delete(
        `${API_URL}/${id}`,
        getAuthConfig()
      );

      setLeads((old) =>
        old.filter((lead) => lead._id !== id)
      );
    } catch (err) {
      handleError(err, "Failed to delete lead.");
    }
  }

  // Save Lead
  async function saveLead(e) {
    e.preventDefault();

    setSaving(true);
    setError("");

    const updatedLead = {
      ...form,
      value: Number(form.value),
    };

    try {
      if (editingId) {
        const response = await axios.put(
          `${API_URL}/${editingId}`,
          updatedLead,
          getAuthConfig()
        );

        setLeads((old) =>
          old.map((lead) =>
            lead._id === editingId
              ? response.data.lead
              : lead
          )
        );
      } else {
        const response = await axios.post(
          API_URL,
          updatedLead,
          getAuthConfig()
        );

        setLeads((old) => [
          response.data.lead,
          ...old,
        ]);
      }

      setShowModal(false);
      setForm({ ...emptyForm });
      setEditingId(null);
    } catch (err) {
      handleError(err, "Failed to save lead.");
    } finally {
      setSaving(false);
    }
  }

  const statusColors = {
    Open: "bg-blue-100 text-blue-700",
    Won: "bg-green-100 text-green-700",
    Lost: "bg-red-100 text-red-700",
  };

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
                Leads Management
              </h1>

              <p className="text-sm text-gray-500 mt-2">
                Manage, track and convert your sales leads.
              </p>

            </div>

            <button
              onClick={addLead}
              disabled={loading}
              className="flex items-center gap-2 bg-[#700ba8] text-white px-4 py-2.5 rounded-lg cursor-pointer disabled:opacity-50"
            >
              <Plus size={18} />
              Add Lead
            </button>

          </div>

          {/* Error Message */}

          {error && !showModal && (

            <div className="flex justify-between items-center bg-red-50 border border-red-200 text-red-600 p-3 rounded-lg mb-5">

              {error}

              <button onClick={() => setError("")}>
                <X size={18} />
              </button>

            </div>

          )}

          {/* Summary Cards */}

          <div className="grid grid-cols-2 xl:grid-cols-5 gap-4 mb-6">

            {[
              ["Total Leads", leads.length],
              [
                "Open Leads",
                leads.filter(
                  (l) => l.status === "Open"
                ).length,
              ],
              [
                "Won Leads",
                leads.filter(
                  (l) => l.status === "Won"
                ).length,
              ],
              [
                "Lost Leads",
                leads.filter(
                  (l) => l.status === "Lost"
                ).length,
              ],
              [
                "Converted Leads",
                leads.filter(isConverted).length,
              ],
            ].map(([title, count]) => (

              <div
                key={title}
                className="bg-white border border-gray-200 rounded-xl p-5"
              >

                <p className="text-sm text-gray-500">
                  {title}
                </p>

                <h2 className="text-3xl font-semibold text-purple-800 mt-3">
                  {loading ? "..." : count}
                </h2>

              </div>

            ))}

          </div>

          {/* Leads Table */}

          <div className="bg-white rounded-xl border border-gray-200">

            <div className="flex flex-wrap justify-between items-center gap-4 p-5">

              <h2 className="font-semibold">
                All Leads
              </h2>

              <div className="flex flex-wrap gap-3">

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
                    placeholder="Search leads..."
                    className="outline-none text-sm"
                  />

                </div>

                <select
                  value={status}
                  onChange={(e) =>
                    setStatus(e.target.value)
                  }
                  className="border border-gray-300 rounded-lg px-3 py-2 text-sm"
                >
                  <option value="All">
                    All Status
                  </option>
                  <option value="Open">Open</option>
                  <option value="Won">Won</option>
                  <option value="Lost">Lost</option>
                </select>

              </div>

            </div>

            <div className="overflow-x-auto">

              <table className="w-full text-sm text-left whitespace-nowrap">

                <thead className="bg-purple-50 text-gray-600">

                  <tr>

                    {[
                      "Lead ID",
                      "Name",
                      "Company",
                      "Email",
                      "Phone",
                      "Location",
                      "Lead Value",
                      "Status",
                      "Conversion",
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
                        colSpan={10}
                        className="text-center p-10 text-purple-700"
                      >
                        Loading leads...
                      </td>

                    </tr>

                  ) : (

                    filteredLeads.map((lead) => (

                      <tr
                        key={lead._id}
                        className="border-b border-gray-100 hover:bg-gray-50"
                      >

                        <td
                          className="px-4 py-4 text-purple-700"
                          title={lead._id}
                        >
                          {getDisplayId(lead)}
                        </td>

                        <td className="px-4 py-4 font-medium">
                          {lead.name}
                        </td>

                        <td className="px-4 py-4">
                          {lead.company}
                        </td>

                        <td className="px-4 py-4">
                          {lead.email}
                        </td>

                        <td className="px-4 py-4">
                          {lead.phone}
                        </td>

                        <td className="px-4 py-4">
                          {lead.location}
                        </td>

                        <td className="px-4 py-4">
                          ₹{Number(
                            lead.value
                          ).toLocaleString("en-IN")}
                        </td>

                        <td className="px-4 py-4">

                          <span
                            className={`px-3 py-1 rounded-full text-xs ${statusColors[lead.status]}`}
                          >
                            {lead.status}
                          </span>

                        </td>

                        {/* Conversion Column */}

                        <td className="px-4 py-4">

                          {isConverted(lead) ? (

                            <span className="inline-flex items-center gap-1 bg-green-100 text-green-700 px-3 py-2 rounded-lg text-xs">

                              <CheckCircle size={14} />

                              Converted

                            </span>

                          ) : lead.status === "Won" ? (

                            <button
                              onClick={() =>
                                convertLead(lead)
                              }
                              className="inline-flex items-center gap-2 bg-[#700ba8] text-white px-3 py-2 rounded-lg text-xs cursor-pointer hover:bg-purple-800"
                            >

                              <ShoppingCart size={14} />

                              Convert to Order

                            </button>

                          ) : (

                            <span className="text-gray-400 text-xs">
                              Not Eligible
                            </span>

                          )}

                        </td>

                        {/* Actions */}

                        <td className="px-4 py-4">

                          <div className="flex gap-3">

                            <button
                              onClick={() =>
                                editLead(lead)
                              }
                              className="text-purple-700 cursor-pointer"
                              title="Edit Lead"
                            >
                              <Pencil size={17} />
                            </button>

                            <button
                              disabled={isConverted(lead)}
                              onClick={() =>
                                deleteLead(lead._id)
                              }
                              className="text-red-500 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                              title={
                                isConverted(lead)
                                  ? "Lead linked to sales order"
                                  : "Delete Lead"
                              }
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
                    filteredLeads.length === 0 && (

                    <tr>

                      <td
                        colSpan={10}
                        className="text-center p-10 text-gray-400"
                      >
                        No leads found.
                      </td>

                    </tr>

                  )}

                </tbody>

              </table>

            </div>

            <div className="p-4 text-sm text-gray-500">

              Showing {filteredLeads.length} of{" "}
              {leads.length} leads

            </div>

          </div>

        </main>

      </div>

      {/* Add / Edit Lead Modal */}

      {showModal && (

        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">

          <div className="bg-white rounded-xl w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto">

            <div className="flex justify-between items-center mb-6">

              <h2 className="text-xl font-semibold">
                {editingId
                  ? "Edit Lead"
                  : "Add New Lead"}
              </h2>

              <button
                onClick={() => setShowModal(false)}
                disabled={saving}
                aria-label="Close"
              >
                <X size={22} />
              </button>

            </div>

            {error && (

              <div className="bg-red-50 border border-red-200 text-red-600 p-3 rounded-lg mb-4 text-sm">
                {error}
              </div>

            )}

            <form
              onSubmit={saveLead}
              className="space-y-4"
            >

              {[
                ["name", "Full Name", "text"],
                ["company", "Company Name", "text"],
                ["email", "Email Address", "email"],
                ["phone", "Phone Number", "tel"],
                ["location", "Location", "text"],
                ["value", "Lead Value (₹)", "number"],
              ].map(([key, label, type]) => (

                <div key={key}>

                  <label className="block text-sm font-medium mb-2">
                    {label}
                  </label>

                  <input
                    type={type}
                    min={
                      type === "number"
                        ? 0
                        : undefined
                    }
                    step={
                      type === "number"
                        ? "0.01"
                        : undefined
                    }
                    required
                    value={form[key]}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        [key]: e.target.value,
                      })
                    }
                    className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:border-purple-700"
                  />

                </div>

              ))}

              <div>

                <label className="block text-sm font-medium mb-2">
                  Lead Status
                </label>

                <select
                  value={form.status}
                  disabled={
                    convertedIds.includes(
                      String(editingId)
                    )
                  }
                  onChange={(e) =>
                    setForm({
                      ...form,
                      status: e.target.value,
                    })
                  }
                  className="w-full border border-gray-300 rounded-lg p-3 disabled:bg-gray-100"
                >

                  <option>Open</option>
                  <option>Won</option>
                  <option>Lost</option>

                </select>

                {convertedIds.includes(
                  String(editingId)
                ) && (

                  <p className="text-xs text-purple-700 mt-2">
                    Status is locked because this lead
                    is linked to a sales order.
                  </p>

                )}

              </div>

              <div className="flex justify-end gap-3 pt-4">

                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setShowModal(false)}
                  className="border border-gray-300 px-5 py-2 rounded-lg"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="bg-[#700ba8] text-white px-5 py-2 rounded-lg disabled:opacity-50"
                >
                  {saving
                    ? "Saving..."
                    : editingId
                      ? "Update Lead"
                      : "Save Lead"}
                </button>

              </div>

            </form>

          </div>

        </div>

      )}

    </div>
  );
}
