import { useState, useEffect } from "react";
import {
  useNavigate,
  useOutletContext,
} from "react-router-dom";

import axios from "axios";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";

import {
  Plus,
  Search,
  FileText,
  Send,
  CheckCircle,
  XCircle,
  Pencil,
  Trash2,
  X,
  Eye,
} from "lucide-react";

const BASE_URL = (
  import.meta.env.VITE_API_URL ||
  "http://localhost:5000"
)
  .replace(/\/+$/, "")
  .replace(/\/api$/, "");

const API = `${BASE_URL}/api/quotations`;
const LEADS_API = `${BASE_URL}/api/leads`;

const getAuthConfig = () => ({
  headers: {
    Authorization: `Bearer ${
      sessionStorage.getItem("token") ||
      localStorage.getItem("token")
    }`,
  },
});

const emptyForm = () => ({
  leadId: "",
  items: [{ product: "", quantity: "", price: "" }],
  gst: 18,
  validUntil: "",
  notes: "",
});

const money = (value) =>
  Number(value || 0).toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
  });

const statusColors = {
  Draft: "bg-gray-100 text-gray-700",
  Sent: "bg-blue-100 text-blue-700",
  Approved: "bg-green-100 text-green-700",
  Rejected: "bg-red-100 text-red-700",
  Converted: "bg-purple-100 text-purple-700",
};

const inputClass =
  "w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:border-purple-600";

export default function Quotations() {
  const navigate = useNavigate();

  // ========================================
  // ROLE BASED ACCESS
  // ========================================

  const { user } = useOutletContext() || {};

  const isAdmin = user?.role === "Admin";

  const [quotations, setQuotations] = useState([]);
  const [leads, setLeads] = useState([]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // ========================================
  // FETCH QUOTATIONS AND LEADS
  // ========================================

  const fetchData = async () => {
    try {
      setLoading(true);

      const [quotationRes, leadRes] = await Promise.all([
        axios.get(API, getAuthConfig()),
        axios.get(LEADS_API, getAuthConfig()),
      ]);

      setQuotations(
        quotationRes.data.quotations || []
      );

      setLeads(
        leadRes.data.leads || []
      );

    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to load quotations"
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // ========================================
  // VIEW QUOTATION DETAILS
  // ========================================

  const viewQuotation = (id) => {
    navigate(`/quotations/${id}`);
  };

  // ========================================
  // AUTOMATIC CALCULATION
  // ========================================

  const subtotal = Number(
    form.items
      .reduce(
        (sum, item) =>
          sum +
          (Number(item.quantity) || 0) *
            (Number(item.price) || 0),
        0
      )
      .toFixed(2)
  );

  const gstAmount = Number(
    ((subtotal * Number(form.gst)) / 100).toFixed(2)
  );

  const total = Number(
    (subtotal + gstAmount).toFixed(2)
  );

  // ========================================
  // UPDATE PRODUCT
  // ========================================

  const updateItem = (index, field, value) => {
    setForm((prev) => ({
      ...prev,
      items: prev.items.map((item, i) =>
        i === index
          ? { ...item, [field]: value }
          : item
      ),
    }));
  };

  // ========================================
  // ADD PRODUCT
  // ========================================

  const addItem = () => {
    setForm((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          product: "",
          quantity: "",
          price: "",
        },
      ],
    }));
  };

  // ========================================
  // REMOVE PRODUCT
  // ========================================

  const removeItem = (index) => {
    setForm((prev) => ({
      ...prev,
      items: prev.items.filter(
        (_, i) => i !== index
      ),
    }));
  };

  // ========================================
  // CREATE QUOTATION MODAL
  // ========================================

  const openAddModal = () => {
    setEditingId(null);
    setForm(emptyForm());
    setError("");
    setSuccess("");
    setShowModal(true);
  };

  // ========================================
  // EDIT QUOTATION MODAL
  // ========================================

  const openEditModal = (quotation) => {
    setEditingId(quotation._id);

    setForm({
      leadId: quotation.leadId,

      items: quotation.items.map((item) => ({
        product: item.product,
        quantity: String(item.quantity ?? ""),
        price: String(item.price ?? ""),
      })),

      gst: quotation.gst,

      validUntil:
        quotation.validUntil?.slice(0, 10) || "",

      notes: quotation.notes || "",
    });

    setError("");
    setSuccess("");
    setShowModal(true);
  };

  // ========================================
  // SAVE QUOTATION
  // ========================================

  const saveQuotation = async (e) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (!form.leadId) {
      setError("Please select a lead");
      return;
    }

    for (const item of form.items) {
      if (!item.product.trim()) {
        setError("Please enter product name");
        return;
      }

      if (
        String(item.quantity).trim() === "" ||
        !Number.isFinite(Number(item.quantity)) ||
        !Number.isInteger(Number(item.quantity)) ||
        Number(item.quantity) < 1
      ) {
        setError(
          "Quantity must be a positive whole number"
        );
        return;
      }

      if (
        String(item.price).trim() === "" ||
        !Number.isFinite(Number(item.price)) ||
        Number(item.price) < 0
      ) {
        setError(
          "Please enter a valid unit price"
        );
        return;
      }
    }

    if (!form.validUntil) {
      setError(
        "Please select quotation validity date"
      );
      return;
    }

    setSaving(true);

    try {
      const payload = {
        ...form,

        quotationType: "Sales",

        gst: Number(form.gst),

        items: form.items.map((item) => ({
          product: item.product.trim(),
          quantity: Number(item.quantity),
          price: Number(item.price),
        })),
      };

      if (editingId) {
        await axios.put(
          `${API}/${editingId}`,
          payload,
          getAuthConfig()
        );
      } else {
        await axios.post(
          API,
          payload,
          getAuthConfig()
        );
      }

      setSuccess(
        editingId
          ? "Quotation updated successfully"
          : "Quotation created successfully"
      );

      setShowModal(false);
      setForm(emptyForm());
      setEditingId(null);

      await fetchData();

    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to save quotation"
      );
    } finally {
      setSaving(false);
    }
  };

  // ========================================
  // UPDATE QUOTATION STATUS
  // ========================================

  const updateStatus = async (id, status) => {

    // Admin only approval and rejection

    if (
      ["Approved", "Rejected"].includes(status) &&
      !isAdmin
    ) {
      setSuccess("");

      setError(
        "Only administrators can approve or reject quotations."
      );

      return;
    }

    if (
      !window.confirm(
        `Mark quotation as ${status}?`
      )
    ) {
      return;
    }

    try {
      setError("");
      setSuccess("");
      setSaving(true);

      await axios.patch(
        `${API}/${id}/status`,
        { status },
        getAuthConfig()
      );

      setSuccess(
        `Quotation marked as ${status}`
      );

      await fetchData();

    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to update status"
      );
    } finally {
      setSaving(false);
    }
  };

  // ========================================
  // DELETE QUOTATION
  // ========================================

  const deleteQuotation = async (id) => {
    if (
      !window.confirm("Delete this quotation?")
    ) {
      return;
    }

    try {
      setError("");
      setSuccess("");
      setSaving(true);

      await axios.delete(
        `${API}/${id}`,
        getAuthConfig()
      );

      setSuccess(
        "Quotation deleted successfully"
      );

      await fetchData();

    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to delete quotation"
      );
    } finally {
      setSaving(false);
    }
  };

  // ========================================
  // SEARCH AND FILTER
  // ========================================

  const filteredQuotations = quotations.filter((q) => {
    const query = search.toLowerCase();

    const matchesSearch = [
      q.customer,
      q.company,
      `QT-${q._id.slice(-6)}`,
    ].some((value) =>
      String(value || "")
        .toLowerCase()
        .includes(query)
    );

    const matchesStatus =
      filter === "All" ||
      q.status === filter;

    return matchesSearch && matchesStatus;
  });

  // ========================================
  // SUMMARY CARDS
  // ========================================

  const stats = [
    {
      title: "Total Quotations",
      value: quotations.length,
      icon: FileText,
      color: "text-purple-700 bg-purple-100",
    },
    {
      title: "Sent",
      value: quotations.filter(
        (q) => q.status === "Sent"
      ).length,
      icon: Send,
      color: "text-blue-700 bg-blue-100",
    },
    {
      title: "Approved",
      value: quotations.filter(
        (q) => q.status === "Approved"
      ).length,
      icon: CheckCircle,
      color: "text-green-700 bg-green-100",
    },
    {
      title: "Rejected",
      value: quotations.filter(
        (q) => q.status === "Rejected"
      ).length,
      icon: XCircle,
      color: "text-red-700 bg-red-100",
    },
  ];

  return (
    <div className="flex min-h-screen bg-gray-50">

      <Sidebar />

      <div className="flex-1 min-w-0">

        <Navbar />

        <main className="p-6">

          {/* Page Heading */}

          <div className="flex flex-wrap justify-between items-center gap-4 mb-6">

            <div>

              <h1 className="text-2xl font-bold text-gray-800">
                Sales Quotations
              </h1>

              <p className="text-gray-500 mt-1">
                Create and manage customer quotations
              </p>

            </div>

            <button
              onClick={openAddModal}
              disabled={saving}
              className="flex items-center gap-2 bg-purple-800 hover:bg-purple-900 text-white px-4 py-3 rounded-lg"
            >
              <Plus size={18} />
              Create Quotation
            </button>

          </div>

          {/* Messages */}

          {error && !showModal && (
            <div className="bg-red-100 text-red-700 p-3 rounded-lg mb-4">
              {error}
            </div>
          )}

          {success && (
            <div className="bg-green-100 text-green-700 p-3 rounded-lg mb-4">
              {success}
            </div>
          )}

          {/* Summary Cards */}

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">

            {stats.map((stat) => (

              <div
                key={stat.title}
                className="bg-white rounded-xl border border-gray-200 p-5 flex items-center gap-4"
              >

                <div
                  className={`p-3 rounded-xl ${stat.color}`}
                >
                  <stat.icon size={24} />
                </div>

                <div>

                  <p className="text-sm text-gray-500">
                    {stat.title}
                  </p>

                  <h2 className="text-2xl font-bold text-gray-800">
                    {stat.value}
                  </h2>

                </div>

              </div>

            ))}

          </div>

          {/* Search and Filter */}

          <div className="bg-white rounded-xl border border-gray-200">

            <div className="p-4 flex flex-wrap gap-4 justify-between border-b border-gray-200">

              <div className="relative">

                <Search
                  size={18}
                  className="absolute left-3 top-3 text-gray-400"
                />

                <input
                  type="text"
                  placeholder="Search quotations..."
                  value={search}
                  onChange={(e) =>
                    setSearch(e.target.value)
                  }
                  className="border border-gray-300 rounded-lg pl-10 pr-4 py-2.5 outline-none focus:border-purple-600"
                />

              </div>

              <select
                value={filter}
                onChange={(e) =>
                  setFilter(e.target.value)
                }
                className="border border-gray-300 rounded-lg px-4 py-2"
              >

                {[
                  "All",
                  "Draft",
                  "Sent",
                  "Approved",
                  "Rejected",
                  "Converted",
                ].map((status) => (

                  <option key={status}>
                    {status}
                  </option>

                ))}

              </select>

            </div>

            {/* Quotation Table */}

            <div className="overflow-x-auto">

              <table className="w-full text-sm text-left">

                <thead className="bg-gray-50 text-gray-600">

                  <tr>

                    {[
                      "Quotation ID",
                      "Customer",
                      "Company",
                      "Products",
                      "Total Amount",
                      "Valid Until",
                      "Status",
                      "Actions",
                    ].map((heading) => (

                      <th
                        key={heading}
                        className="px-4 py-4 whitespace-nowrap"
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
                        className="text-center p-10"
                      >
                        Loading quotations...
                      </td>

                    </tr>

                  ) : filteredQuotations.length === 0 ? (

                    <tr>

                      <td
                        colSpan={8}
                        className="text-center p-10 text-gray-500"
                      >
                        No quotations found
                      </td>

                    </tr>

                  ) : (

                    filteredQuotations.map((q) => (

                      <tr
                        key={q._id}
                        className="border-t border-gray-100 hover:bg-gray-50"
                      >

                        {/* Clickable Quotation ID */}

                        <td className="px-4 py-4">

                          <button
                            type="button"
                            onClick={() =>
                              viewQuotation(q._id)
                            }
                            className="font-semibold text-purple-700 hover:text-purple-900 hover:underline cursor-pointer whitespace-nowrap"
                            title="View Quotation Details"
                          >
                            QT-
                            {q._id
                              .slice(-6)
                              .toUpperCase()}
                          </button>

                        </td>

                        <td className="px-4 py-4">
                          {q.customer}
                        </td>

                        <td className="px-4 py-4">
                          {q.company || "-"}
                        </td>

                        <td className="px-4 py-4">
                          {q.items
                            ?.map(
                              (item) =>
                                `${item.product} (${item.quantity})`
                            )
                            .join(", ")}
                        </td>

                        <td className="px-4 py-4 font-semibold whitespace-nowrap">
                          {money(q.totalAmount)}
                        </td>

                        <td className="px-4 py-4 whitespace-nowrap">
                          {q.validUntil?.slice(0, 10)}
                        </td>

                        <td className="px-4 py-4">

                          <span
                            className={`px-3 py-1 rounded-full text-xs font-medium ${
                              statusColors[q.status] || ""
                            }`}
                          >
                            {q.status}
                          </span>

                        </td>

                        {/* Actions */}

                        <td className="px-4 py-4">

                          <div className="flex items-center gap-3">

                            {/* View Quotation */}

                            <button
                              type="button"
                              onClick={() =>
                                viewQuotation(q._id)
                              }
                              title="View Quotation"
                              aria-label="View Quotation"
                              className="text-purple-700 hover:text-purple-900 cursor-pointer"
                            >
                              <Eye size={19} />
                            </button>

                            {/* Edit and Delete */}

                            {["Draft", "Rejected"].includes(
                              q.status
                            ) && (

                              <>

                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={() =>
                                    openEditModal(q)
                                  }
                                  title="Edit"
                                  className="text-blue-600 cursor-pointer"
                                >
                                  <Pencil size={17} />
                                </button>

                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={() =>
                                    deleteQuotation(q._id)
                                  }
                                  title="Delete"
                                  className="text-red-600 cursor-pointer"
                                >
                                  <Trash2 size={17} />
                                </button>

                              </>

                            )}

                            {/* Mark as Sent */}

                            {q.status === "Draft" && (

                              <button
                                type="button"
                                disabled={saving}
                                onClick={() =>
                                  updateStatus(
                                    q._id,
                                    "Sent"
                                  )
                                }
                                title="Mark as Sent"
                                className="text-purple-700 cursor-pointer"
                              >
                                <Send size={17} />
                              </button>

                            )}

                            {/* Admin Only Approve and Reject */}

                            {q.status === "Sent" &&
                              isAdmin && (

                              <>

                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={() =>
                                    updateStatus(
                                      q._id,
                                      "Approved"
                                    )
                                  }
                                  title="Approve"
                                  className="text-green-600 cursor-pointer"
                                >
                                  <CheckCircle size={19} />
                                </button>

                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={() =>
                                    updateStatus(
                                      q._id,
                                      "Rejected"
                                    )
                                  }
                                  title="Reject"
                                  className="text-red-600 cursor-pointer"
                                >
                                  <XCircle size={19} />
                                </button>

                              </>

                            )}

                            {/* Employee Approval Status */}

                            {q.status === "Sent" &&
                              !isAdmin && (

                              <span className="text-xs text-amber-600 whitespace-nowrap">
                                Awaiting Approval
                              </span>

                            )}

                            {/* Locked Status */}

                            {["Approved", "Converted"].includes(
                              q.status
                            ) && (

                              <span className="text-xs text-gray-400">
                                Locked
                              </span>

                            )}

                          </div>

                        </td>

                      </tr>

                    ))

                  )}

                </tbody>

              </table>

            </div>

          </div>

        </main>

      </div>

      {/* Create / Edit Quotation Modal */}

      {showModal && (

        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">

          <div className="bg-white w-full max-w-3xl rounded-xl max-h-[90vh] overflow-y-auto">

            <div className="flex justify-between items-center p-5 border-b border-gray-200">

              <h2 className="text-xl font-bold">
                {editingId
                  ? "Edit Quotation"
                  : "Create Quotation"}
              </h2>

              <button
                type="button"
                disabled={saving}
                onClick={() =>
                  setShowModal(false)
                }
              >
                <X size={22} />
              </button>

            </div>

            <form
              onSubmit={saveQuotation}
              className="p-6 space-y-5"
            >

              {error && (
                <div className="bg-red-100 text-red-700 p-3 rounded-lg">
                  {error}
                </div>
              )}

              {/* Select Lead */}

              <div>

                <label className="block text-sm font-medium mb-2">
                  Select Lead
                </label>

                <select
                  required
                  disabled={Boolean(editingId)}
                  value={form.leadId}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      leadId: e.target.value,
                    }))
                  }
                  className={inputClass}
                >

                  <option value="">
                    Select a lead
                  </option>

                  {leads
                    .filter(
                      (lead) =>
                        lead.status !== "Lost" ||
                        lead._id === form.leadId
                    )
                    .map((lead) => (

                      <option
                        key={lead._id}
                        value={lead._id}
                      >
                        {lead.name} - {lead.company}
                      </option>

                    ))}

                </select>

              </div>

              {/* Quotation Products */}

              <div>

                <div className="flex justify-between items-center mb-3">

                  <h3 className="font-semibold">
                    Quotation Products
                  </h3>

                  <button
                    type="button"
                    onClick={addItem}
                    className="text-purple-700 flex items-center gap-1 text-sm font-semibold"
                  >
                    <Plus size={16} />
                    Add Product
                  </button>

                </div>

                {form.items.map((item, index) => (

                  <div
                    key={index}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-3 mb-3 items-end"
                  >

                    {/* Product Name */}

                    <div className="sm:col-span-5">

                      <label className="text-xs text-gray-500">
                        Product
                      </label>

                      <input
                        type="text"
                        required
                        placeholder="Product name"
                        value={item.product}
                        onChange={(e) =>
                          updateItem(
                            index,
                            "product",
                            e.target.value
                          )
                        }
                        className={inputClass}
                      />

                    </div>

                    {/* Quantity Input */}

                    <div className="sm:col-span-2">

                      <label className="text-xs text-gray-500">
                        Quantity
                      </label>

                      <input
                        type="number"
                        required
                        min="1"
                        step="1"
                        placeholder="Qty"
                        value={item.quantity}
                        onFocus={(e) =>
                          e.target.select()
                        }
                        onChange={(e) =>
                          updateItem(
                            index,
                            "quantity",
                            e.target.value
                          )
                        }
                        className={inputClass}
                      />

                    </div>

                    {/* Unit Price Input */}

                    <div className="sm:col-span-3">

                      <label className="text-xs text-gray-500">
                        Unit Price
                      </label>

                      <input
                        type="number"
                        required
                        min="0"
                        step="0.01"
                        placeholder="Price"
                        value={item.price}
                        onFocus={(e) =>
                          e.target.select()
                        }
                        onChange={(e) =>
                          updateItem(
                            index,
                            "price",
                            e.target.value
                          )
                        }
                        className={inputClass}
                      />

                    </div>

                    {/* Product Total */}

                    <div className="sm:col-span-2 flex items-center justify-between gap-2">

                      <span className="text-sm font-medium">
                        {money(
                          (Number(item.quantity) || 0) *
                            (Number(item.price) || 0)
                        )}
                      </span>

                      {form.items.length > 1 && (

                        <button
                          type="button"
                          onClick={() =>
                            removeItem(index)
                          }
                          className="text-red-600"
                        >
                          <Trash2 size={17} />
                        </button>

                      )}

                    </div>

                  </div>

                ))}

              </div>

              {/* GST and Validity Date */}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

                <div>

                  <label className="block text-sm font-medium mb-2">
                    GST Rate
                  </label>

                  <select
                    value={form.gst}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        gst: Number(e.target.value),
                      }))
                    }
                    className={inputClass}
                  >

                    {[0, 5, 12, 18, 28, 40].map(
                      (rate) => (

                        <option
                          key={rate}
                          value={rate}
                        >
                          {rate}%
                        </option>

                      )
                    )}

                  </select>

                </div>

                <div>

                  <label className="block text-sm font-medium mb-2">
                    Valid Until
                  </label>

                  <input
                    type="date"
                    required
                    value={form.validUntil}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        validUntil: e.target.value,
                      }))
                    }
                    className={inputClass}
                  />

                </div>

              </div>

              {/* Notes */}

              <div>

                <label className="block text-sm font-medium mb-2">
                  Notes / Terms and Conditions
                </label>

                <textarea
                  rows={3}
                  value={form.notes}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      notes: e.target.value,
                    }))
                  }
                  className={inputClass}
                  placeholder="Enter quotation notes..."
                />

              </div>

              {/* Automatic Amount Calculation */}

              <div className="bg-purple-50 p-5 rounded-xl space-y-3">

                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>{money(subtotal)}</span>
                </div>

                <div className="flex justify-between">
                  <span>GST ({form.gst}%)</span>
                  <span>{money(gstAmount)}</span>
                </div>

                <div className="border-t border-purple-200 pt-3 flex justify-between text-lg font-bold text-purple-800">
                  <span>Total Amount</span>
                  <span>{money(total)}</span>
                </div>

              </div>

              {/* Form Buttons */}

              <div className="flex justify-end gap-3">

                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    setShowModal(false)
                  }
                  className="px-5 py-2 border border-gray-300 rounded-lg"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="bg-purple-800 text-white px-5 py-2 rounded-lg hover:bg-purple-900 disabled:opacity-50"
                >
                  {saving
                    ? "Saving..."
                    : editingId
                    ? "Update Quotation"
                    : "Save Quotation"}
                </button>

              </div>

            </form>

          </div>

        </div>

      )}

    </div>
  );
}