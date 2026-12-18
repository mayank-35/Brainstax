import { PageFooter } from "../components/WorkspaceUI";
import ModalFrame from "../components/ModalFrame";
import "../workspace.css";
import { useEffectEvent, useState, useEffect } from "react";
import axios from "axios";
import { useOutletContext } from "react-router-dom";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";

import {
  Plus,
  Search,
  RotateCcw,
  CheckCircle,
  Clock,
  XCircle,
  IndianRupee,
  Eye,
  Pencil,
  Trash2,
  X,
  Printer,
  RefreshCw,
} from "lucide-react";

const BASE_URL = (
  import.meta.env.VITE_API_URL ||
  "http://localhost:5000"
)
  .replace(/\/+$/, "")
  .replace(/\/api$/, "");

const API = `${BASE_URL}/api/sales-returns`;

const getHeaders = () => ({
  Authorization: `Bearer ${
    sessionStorage.getItem("token") ||
    localStorage.getItem("token")
  }`,
});

const today = () => {
  const date = new Date();

  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
};

const money = (value) =>
  Number(value || 0).toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
  });

const shortId = (prefix, id) =>
  `${prefix}-${String(id || "")
    .slice(-6)
    .toUpperCase()}`;

const formatUser = (user) => {
  if (!user) return "Unknown User";
  if (typeof user === "string") {
    return `User (${user.slice(-6).toUpperCase()})`;
  }
  const name = user.name || "Unknown User";
  return user.role ? `${name} (${user.role})` : name;
};

const emptyForm = () => ({
  invoiceId: "",
  returnQuantity: 1,
  returnDate: today(),
  reason: "",
  remarks: "",
});

const inputClass =
  "w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-purple-500";

const disabledClass =
  "w-full border border-gray-200 bg-gray-100 rounded-lg px-3 py-2 text-gray-600";

function SalesReturn() {
  const { user } = useOutletContext() || {};
  const isAdmin = user?.role === "Admin";
  const [returns, setReturns] = useState([]);
  const [invoices, setInvoices] = useState([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");

  const [showModal, setShowModal] = useState(false);
  const [showDetails, setShowDetails] = useState(false);

  const [editing, setEditing] = useState(null);
  const [selectedReturn, setSelectedReturn] =
    useState(null);

  const [invoiceDetails, setInvoiceDetails] =
    useState(null);

  const [form, setForm] = useState(emptyForm);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // Load sales returns and eligible invoices

  function fetchData() {
    setLoading(true);
    setError("");
    return requestData();
  }

  async function requestData() {
    try {


      const [returnRes, invoiceRes] =
        await Promise.all([
          axios.get(API, {
            headers: getHeaders(),
          }),

          axios.get(`${API}/eligible-invoices`, {
            headers: getHeaders(),
          }),
        ]);

      setReturns(returnRes.data.returns || []);
      setInvoices(invoiceRes.data.invoices || []);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Failed to load sales returns."
      );
    } finally {
      setLoading(false);
    }
  };

  const loadInitial = useEffectEvent(requestData);
  useEffect(() => {
    loadInitial();
  }, []);

  // Summary calculations

  const totalReturns = returns.length;

  const pendingReturns = returns.filter(
    (item) =>
      item.approvalStatus === "Pending Approval"
  ).length;

  const approvedReturns = returns.filter(
    (item) => item.approvalStatus === "Approved"
  ).length;

  const rejectedReturns = returns.filter(
    (item) => item.approvalStatus === "Rejected"
  ).length;

  const totalRefunded = returns
    .filter(
      (item) => item.refundStatus === "Refunded"
    )
    .reduce(
      (sum, item) =>
        sum + Number(item.refundAmount || 0),
      0
    );

  // Search and filter

  const filteredReturns = returns.filter((item) => {
    const text = [
      item.customer,
      item.company,
      item.product,
      item.reason,
      shortId("SR", item._id),
      shortId("INV", item.invoiceId),
    ]
      .join(" ")
      .toLowerCase();

    const matchesSearch = text.includes(
      search.toLowerCase()
    );

    const matchesFilter =
      filter === "All" ||
      item.approvalStatus === filter ||
      item.refundStatus === filter;

    return matchesSearch && matchesFilter;
  });

  // Refund calculations

  const round = (value) =>
    Math.round(value * 100) / 100;

  const subtotal = round(
    Number(form.returnQuantity || 0) *
      Number(invoiceDetails?.price || 0)
  );

  const gstAmount = round(
    (subtotal * Number(invoiceDetails?.gst || 0)) /
      100
  );

  const refundAmount = round(
    subtotal + gstAmount
  );

  // Open create return modal

  const openCreateModal = () => {
    setEditing(null);
    setInvoiceDetails(null);
    setForm(emptyForm());
    setError("");
    setMessage("");
    setShowModal(true);
  };

  // Select invoice

  const handleInvoiceChange = async (invoiceId) => {
    setForm((prev) => ({
      ...prev,
      invoiceId,
      returnQuantity: 1,
    }));

    setInvoiceDetails(null);
    setError("");

    if (!invoiceId) return;

    try {
      setSaving(true);

      const response = await axios.get(
        `${API}/invoice/${invoiceId}`,
        {
          headers: getHeaders(),
        }
      );

      setInvoiceDetails(
        response.data.returnDetails
      );
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Failed to load invoice details."
      );
    } finally {
      setSaving(false);
    }
  };

  // Form input handler

  const handleChange = (event) => {
    const { name, value } = event.target;

    setForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  // Create or update return

  const handleSubmit = async (event) => {
    event.preventDefault();

    setError("");
    setMessage("");

    const quantity = Number(form.returnQuantity);

    if (!form.invoiceId || !invoiceDetails) {
      setError("Please select an invoice.");
      return;
    }

    if (
      !Number.isInteger(quantity) ||
      quantity < 1
    ) {
      setError("Please enter a valid return quantity.");
      return;
    }

    if (
      quantity >
      Number(invoiceDetails.availableQuantity)
    ) {
      setError("Return quantity exceeds available quantity.");
      return;
    }

    if (!form.reason.trim()) {
      setError("Return reason is required.");
      return;
    }

    try {
      setSaving(true);

      const payload = {
        ...form,
        returnQuantity: quantity,
      };

      let response;

      if (editing) {
        response = await axios.put(
          `${API}/${editing._id}`,
          payload,
          {
            headers: getHeaders(),
          }
        );
      } else {
        response = await axios.post(
          API,
          payload,
          {
            headers: getHeaders(),
          }
        );
      }

      setShowModal(false);
      setEditing(null);
      setInvoiceDetails(null);
      setForm(emptyForm());

      await fetchData();

      setMessage(response.data.message);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Failed to save sales return."
      );
    } finally {
      setSaving(false);
    }
  };

  // Edit sales return

  const handleEdit = (item) => {
    if (item.approvalStatus === "Approved") {
      return;
    }

    setError("");
    setMessage("");
    setEditing(item);

    const eligibleInvoice = invoices.find(
      (invoice) =>
        String(invoice._id) ===
        String(item.invoiceId)
    );

    const reservedByCurrent =
      item.approvalStatus === "Pending Approval"
        ? Number(item.returnQuantity)
        : 0;

    const availableQuantity =
      Number(
        eligibleInvoice?.availableQuantity || 0
      ) + reservedByCurrent;

    setInvoiceDetails({
      invoiceId: item.invoiceId,
      orderId: item.orderId,
      customer: item.customer,
      company: item.company,
      product: item.product,
      originalQuantity: item.originalQuantity,
      availableQuantity,
      price: item.price,
      gst: item.gst,
    });

    setForm({
      invoiceId: item.invoiceId,
      returnQuantity: item.returnQuantity,
      returnDate: item.returnDate,
      reason: item.reason,
      remarks: item.remarks || "",
    });

    setShowDetails(false);
    setShowModal(true);
  };

  // View sales return

  const handleView = async (item) => {
    try {
      setError("");

      const response = await axios.get(
        `${API}/${item._id}`,
        {
          headers: getHeaders(),
        }
      );

      setSelectedReturn(
        response.data.salesReturn
      );

      setShowDetails(true);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Failed to load return details."
      );
    }
  };

  // Approval management

  const handleApproval = async (item, status) => {
    if (saving) return;
    if (["Approved", "Rejected"].includes(status) && !isAdmin) {
      setMessage("");
      setError("Only administrators can approve or reject returns.");
      return;
    }
    let rejectionReason = "";

    if (status === "Rejected") {
      const reason = window.prompt(
        "Enter rejection reason:"
      );

      if (reason === null) return;

      if (!reason.trim()) {
        window.alert(
          "Rejection reason is required."
        );
        return;
      }

      rejectionReason = reason.trim();
    } else {
      const action =
        status === "Approved"
          ? "approve"
          : "resubmit";

      if (
        !window.confirm(
          `Are you sure you want to ${action} this return?`
        )
      ) {
        return;
      }
    }

    try {
      setSaving(true);
      setError("");
      setMessage("");

      const response = await axios.patch(
        `${API}/${item._id}/approval`,
        {
          approvalStatus: status,
          rejectionReason,
        },
        {
          headers: getHeaders(),
        }
      );

      setSelectedReturn(
        response.data.salesReturn
      );

      await fetchData();

      setMessage(response.data.message);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Failed to update approval status."
      );
    } finally {
      setSaving(false);
    }
  };

  // Refund management

  const handleRefund = async (item) => {
    if (saving) return;
    if (!isAdmin) {
      setMessage("");
      setError("Only administrators can mark returns as refunded.");
      return;
    }
    if (item.approvalStatus !== "Approved" || item.refundStatus !== "Pending") return;
    if (
      !window.confirm(
        `Confirm that ${money(
          item.refundAmount
        )} has already been refunded to the customer?`
      )
    ) {
      return;
    }

    try {
      setSaving(true);
      setError("");
      setMessage("");

      const response = await axios.patch(
        `${API}/${item._id}/refund`,
        {
          refundStatus: "Refunded",
        },
        {
          headers: getHeaders(),
        }
      );

      setSelectedReturn(
        response.data.salesReturn
      );

      await fetchData();

      setMessage(response.data.message);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Failed to update refund status."
      );
    } finally {
      setSaving(false);
    }
  };

  // Delete return

  const handleDelete = async (item) => {
    if (item.approvalStatus === "Approved") {
      return;
    }

    if (
      !window.confirm(
        "Are you sure you want to delete this return?"
      )
    ) {
      return;
    }

    try {
      setSaving(true);
      setError("");
      setMessage("");

      const response = await axios.delete(
        `${API}/${item._id}`,
        {
          headers: getHeaders(),
        }
      );

      setShowDetails(false);

      await fetchData();

      setMessage(response.data.message);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Failed to delete sales return."
      );
    } finally {
      setSaving(false);
    }
  };

  // Status badge styles

  const approvalClass = (status) => {
    if (status === "Approved") {
      return "bg-green-100 text-green-700";
    }

    if (status === "Rejected") {
      return "bg-red-100 text-red-700";
    }

    return "bg-yellow-100 text-yellow-700";
  };

  const refundClass = (status) => {
    if (status === "Refunded") {
      return "bg-green-100 text-green-700";
    }

    if (status === "Pending") {
      return "bg-orange-100 text-orange-700";
    }

    return "bg-gray-100 text-gray-600";
  };

  // Escape text before printing

  const escapeHtml = (value) =>
    String(value ?? "").replace(
      /[&<>"']/g,
      (character) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[character]
    );

  // Print return receipt

  const handlePrint = (item) => {
    if (item.approvalStatus !== "Approved") {
      window.alert(
        "Only approved returns can be printed."
      );

      return;
    }

    const printWindow = window.open(
      "",
      "_blank",
      "width=900,height=800"
    );

    if (!printWindow) {
      window.alert("Please allow browser pop-ups.");
      return;
    }

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Sales Return Receipt</title>

        <style>
          * {
            box-sizing: border-box;
          }

          body {
            font-family: Arial, sans-serif;
            padding: 35px;
            color: #222;
          }

          .header {
            border-bottom: 3px solid #7c3aed;
            padding-bottom: 20px;
            margin-bottom: 25px;
          }

          h1 {
            color: #7c3aed;
            margin: 0;
          }

          h2 {
            margin-bottom: 5px;
          }

          .details {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 15px;
            margin: 25px 0;
          }

          table {
            width: 100%;
            border-collapse: collapse;
            margin: 25px 0;
          }

          th, td {
            border: 1px solid #ddd;
            padding: 12px;
            text-align: left;
          }

          th {
            background: #7c3aed;
            color: white;
          }

          .total {
            width: 320px;
            margin-left: auto;
          }

          .total p {
            display: flex;
            justify-content: space-between;
          }

          .grand-total {
            background: #f3e8ff;
            padding: 15px;
            font-weight: bold;
            color: #6b21a8;
          }

          .footer {
            margin-top: 45px;
            border-top: 1px solid #ddd;
            padding-top: 15px;
            text-align: center;
            color: #777;
            font-size: 12px;
          }

          @media print {
            body {
              padding: 10px;
            }

            * {
              print-color-adjust: exact;
              -webkit-print-color-adjust: exact;
            }
          }
        </style>
      </head>

      <body>

        <div class="header">
          <h1>Brainstax CRM</h1>
          <h2>Sales Return Receipt</h2>
          <p>
            ${escapeHtml(shortId("SR", item._id))}
          </p>
        </div>

        <div class="details">

          <div>
            <strong>Customer:</strong>
            ${escapeHtml(item.customer)}
          </div>

          <div>
            <strong>Company:</strong>
            ${escapeHtml(item.company)}
          </div>

          <div>
            <strong>Invoice:</strong>
            ${escapeHtml(
              shortId("INV", item.invoiceId)
            )}
          </div>

          <div>
            <strong>Sales Order:</strong>
            ${escapeHtml(
              shortId("SO", item.orderId)
            )}
          </div>

          <div>
            <strong>Return Date:</strong>
            ${escapeHtml(item.returnDate)}
          </div>

          <div>
            <strong>Approval:</strong>
            ${escapeHtml(item.approvalStatus)}
          </div>

          <div>
            <strong>Refund Status:</strong>
            ${escapeHtml(item.refundStatus)}
          </div>

          <div>
            <strong>Approved Date:</strong>
            ${escapeHtml(
              item.approvedAt
                ? new Date(
                    item.approvedAt
                  ).toLocaleDateString("en-IN")
                : "-"
            )}
          </div>

        </div>

        <table>
          <thead>
            <tr>
              <th>Product</th>
              <th>Original Qty</th>
              <th>Return Qty</th>
              <th>Unit Price</th>
              <th>Amount</th>
            </tr>
          </thead>

          <tbody>
            <tr>
              <td>${escapeHtml(item.product)}</td>
              <td>${escapeHtml(
                item.originalQuantity
              )}</td>
              <td>${escapeHtml(
                item.returnQuantity
              )}</td>
              <td>${money(item.price)}</td>
              <td>${money(item.subtotal)}</td>
            </tr>
          </tbody>
        </table>

        <div class="total">
          <p>
            <span>Subtotal</span>
            <span>${money(item.subtotal)}</span>
          </p>

          <p>
            <span>GST (${escapeHtml(item.gst)}%)</span>
            <span>${money(item.gstAmount)}</span>
          </p>

          <p class="grand-total">
            <span>Total Refund</span>
            <span>${money(item.refundAmount)}</span>
          </p>
        </div>

        <h3>Return Reason</h3>
        <p>${escapeHtml(item.reason)}</p>

        <h3>Remarks</h3>
        <p>${escapeHtml(item.remarks || "-")}</p>

        <div class="footer">
          Computer-generated Sales Return Receipt
          <br />
          Brainstax CRM
        </div>

      </body>
      </html>
    `);

    printWindow.document.close();
    printWindow.focus();

    setTimeout(() => {
      printWindow.print();
    }, 500);
  };

  // Summary cards

  const cards = [
    {
      label: "Total Returns",
      value: totalReturns,
      icon: RotateCcw,
      color: "bg-purple-100 text-purple-700",
    },
    {
      label: "Pending Approval",
      value: pendingReturns,
      icon: Clock,
      color: "bg-yellow-100 text-yellow-700",
    },
    {
      label: "Approved",
      value: approvedReturns,
      icon: CheckCircle,
      color: "bg-green-100 text-green-700",
    },
    {
      label: "Rejected",
      value: rejectedReturns,
      icon: XCircle,
      color: "bg-red-100 text-red-700",
    },
    {
      label: "Total Refunded",
      value: money(totalRefunded),
      icon: IndianRupee,
      color: "bg-blue-100 text-blue-700",
    },
  ];

  return (
    <div className="flex min-h-screen bg-gray-50">

      <Sidebar />

      <div className="crm-surface flex-1 min-w-0">

        <Navbar />

        <main className="crm-page transaction-list p-4 md:p-6">

          {/* Page Header */}

          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">

            <div>
              <h1 className="text-2xl font-bold text-gray-800">
                Sales Return Management
              </h1>

              <p className="text-gray-500 text-sm mt-1">
                Manage product returns, approvals and refunds.
              </p>
            </div>

            <button
              onClick={openCreateModal}
              disabled={saving}
              className="flex items-center gap-2 bg-purple-700 hover:bg-purple-800 text-white px-4 py-2.5 rounded-lg"
            >
              <Plus size={19} />
              Create Return
            </button>

          </div>

          {/* Messages */}

          {error && (
            <div className="bg-red-100 text-red-700 p-3 rounded-lg mb-4">
              {error}
            </div>
          )}

          {message && (
            <div className="bg-green-100 text-green-700 p-3 rounded-lg mb-4">
              {message}
            </div>
          )}

          {/* Summary Cards */}


          {/* Search and Filters */}

          <div className="bg-white rounded-xl border border-gray-200 p-4 mb-5">

            <div className="flex flex-wrap gap-3 items-center">

              <div className="relative flex-1 min-w-[200px]">

                <Search
                  size={18}
                  className="absolute left-3 top-3 text-gray-400"
                />

                <input
                  type="text"
                  placeholder="Search sales returns..."
                  value={search}
                  onChange={(event) =>
                    setSearch(event.target.value)
                  }
                  className="w-full border rounded-lg pl-10 pr-3 py-2.5 outline-none focus:ring-2 focus:ring-purple-500"
                />

              </div>

              <select
                value={filter}
                onChange={(event) =>
                  setFilter(event.target.value)
                }
                className="border rounded-lg px-4 py-2.5"
              >
                <option value="All">
                  All Status
                </option>

                <option value="Pending Approval">
                  Pending Approval
                </option>

                <option value="Approved">
                  Approved
                </option>

                <option value="Rejected">
                  Rejected
                </option>

                <option value="Pending">
                  Refund Pending
                </option>

                <option value="Refunded">
                  Refunded
                </option>
              </select>

              <button
                onClick={fetchData}
                disabled={loading || saving}
                className="border rounded-lg p-3 hover:bg-gray-100"
                title="Refresh"
              >
                <RefreshCw size={18} />
              </button>

            </div>

          </div>

          {/* Sales Return Table */}

          <div className="bg-white rounded-xl border border-purple-200 overflow-hidden">

            <div className="p-4 border-b">
              <h2 className="font-semibold text-gray-800">
                Sales Returns ({filteredReturns.length})
              </h2>
            </div>

            <div className="crm-table directory-table" tabIndex={0} aria-label="Sales returns" role="region">

              <table className="w-full text-sm whitespace-nowrap">

                <thead className="bg-gray-50 text-gray-600">

                  <tr>
                    {[
                      "Return ID",
                      "Invoice",
                      "Customer",
                      "Product",
                      "Return Qty",
                      "Refund Amount",
                      "Return Date",
                      "Approval",
                      "Refund Status",
                      "Actions",
                    ].map((heading) => (
                      <th
                        key={heading}
                        className="text-left px-4 py-3 font-semibold"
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
                        className="text-center p-10 text-gray-500"
                      >
                        Loading sales returns...
                      </td>
                    </tr>
                  ) : filteredReturns.length === 0 ? (
                    <tr>
                      <td
                        colSpan={10}
                        className="text-center p-10 text-gray-500"
                      >
                        No sales returns found.
                      </td>
                    </tr>
                  ) : (
                    filteredReturns.map((item) => (

                      <tr
                        key={item._id}
                        className="border-t hover:bg-gray-50"
                      >

                        <td className="px-4 py-4 font-medium text-purple-700">
                          {shortId("SR", item._id)}
                        </td>

                        <td className="px-4 py-4">
                          {shortId(
                            "INV",
                            item.invoiceId
                          )}
                        </td>

                        <td className="px-4 py-4">
                          <p className="font-medium">
                            {item.customer}
                          </p>

                          <p className="text-xs text-gray-500">
                            {item.company}
                          </p>
                        </td>

                        <td className="px-4 py-4">
                          {item.product}
                        </td>

                        <td className="px-4 py-4">
                          {item.returnQuantity}/
                          {item.originalQuantity}
                        </td>

                        <td className="px-4 py-4 font-semibold">
                          {money(item.refundAmount)}
                        </td>

                        <td className="px-4 py-4">
                          {item.returnDate}
                        </td>

                        <td className="px-4 py-4">
                          <span
                            className={`px-2.5 py-1 rounded-full text-xs font-medium ${approvalClass(
                              item.approvalStatus
                            )}`}
                          >
                            {item.approvalStatus}
                          </span>
                        </td>

                        <td className="px-4 py-4">
                          <span
                            className={`px-2.5 py-1 rounded-full text-xs font-medium ${refundClass(
                              item.refundStatus
                            )}`}
                          >
                            {item.refundStatus}
                          </span>
                        </td>

                        <td className="px-4 py-4">

                          <div className="flex items-center gap-2">

                            <button
                              onClick={() =>
                                handleView(item)
                              }
                              className="p-2 rounded-lg bg-blue-50 text-blue-600"
                              title="View"
                            >
                              <Eye size={16} />
                            </button>

                            {item.approvalStatus !==
                              "Approved" && (
                              <>
                                <button
                                  disabled={saving}
                                  onClick={() =>
                                    handleEdit(item)
                                  }
                                  className="p-2 rounded-lg bg-yellow-50 text-yellow-600"
                                  title="Edit"
                                >
                                  <Pencil size={16} />
                                </button>

                                <button
                                  disabled={saving}
                                  onClick={() =>
                                    handleDelete(item)
                                  }
                                  className="p-2 rounded-lg bg-red-50 text-red-600"
                                  title="Delete"
                                >
                                  <Trash2 size={16} />
                                </button>
                              </>
                            )}

                            {item.approvalStatus ===
                              "Approved" && (
                              <button
                                onClick={() =>
                                  handlePrint(item)
                                }
                                className="p-2 rounded-lg bg-purple-50 text-purple-600"
                                title="Print Receipt"
                              >
                                <Printer size={16} />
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

          </div>

        <div className="order-totals grid grid-cols-2 xl:grid-cols-5 gap-3 mb-4">

            {cards.map((card) => {
              const Icon = card.icon;

              return (
                <div
                  key={card.label}
                  className="bg-white border border-gray-200 rounded-xl p-4"
                >
                  <div
                    className={`w-11 h-11 rounded-lg flex items-center justify-center mb-3 ${card.color}`}
                  >
                    <Icon size={22} />
                  </div>

                  <p className="text-sm text-gray-500">
                    {card.label}
                  </p>

                  <h2 className="text-xl font-bold text-gray-800 mt-1">
                    {card.value}
                  </h2>
                </div>
              );
            })}

          </div>
          </main>
        <PageFooter />

      </div>

      {/* Create and Edit Modal */}

      {showModal && (

        <ModalFrame label="Sales return" onDismiss={() => setShowModal(false)} busy={saving} wide>

          <div className="crm-wide bg-white rounded-xl shadow-xl w-full max-w-3xl max-h-[92vh] overflow-y-auto">

            <div className="flex justify-between items-center border-b p-5">

              <h2 className="text-xl font-bold text-gray-800">
                {editing
                  ? "Edit Sales Return"
                  : "Create Sales Return"}
              </h2>

              <button aria-label="Close"
                disabled={saving}
                onClick={() =>
                  setShowModal(false)
                }
              >
                <X size={23} />
              </button>

            </div>

            <form
              onSubmit={handleSubmit}
              className="p-5 space-y-5"
            >

              {error && (
                <div className="bg-red-100 text-red-700 p-3 rounded-lg">
                  {error}
                </div>
              )}

              {/* Invoice Selection */}

              <div>

                <label className="block text-sm font-medium mb-2">
                  Select Paid Invoice *
                </label>

                {editing ? (
                  <input
                    readOnly
                    value={shortId(
                      "INV",
                      form.invoiceId
                    )}
                    className={disabledClass}
                  />
                ) : (
                  <select
                    value={form.invoiceId}
                    onChange={(event) =>
                      handleInvoiceChange(
                        event.target.value
                      )
                    }
                    className={inputClass}
                    required
                    disabled={saving}
                  >

                    <option value="">
                      Select an invoice
                    </option>

                    {invoices.map((invoice) => (
                      <option
                        key={invoice._id}
                        value={invoice._id}
                      >
                        {shortId("INV", invoice._id)}
                        {" - "}
                        {invoice.customer}
                        {" - "}
                        {invoice.product}
                        {" - Available: "}
                        {invoice.availableQuantity}
                      </option>
                    ))}

                  </select>
                )}

                {!editing &&
                  invoices.length === 0 && (
                    <p className="text-sm text-orange-600 mt-2">
                      No eligible paid invoices available.
                    </p>
                  )}

              </div>

              {/* Invoice Details */}

              {invoiceDetails && (

                <>

                  <div className="bg-purple-50 border border-purple-100 rounded-xl p-4">

                    <h3 className="font-semibold text-purple-800 mb-4">
                      Invoice Details
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

                      {[
                        [
                          "Customer",
                          invoiceDetails.customer,
                        ],
                        [
                          "Company",
                          invoiceDetails.company,
                        ],
                        [
                          "Product",
                          invoiceDetails.product,
                        ],
                        [
                          "Original Quantity",
                          invoiceDetails.originalQuantity,
                        ],
                        [
                          "Available Quantity",
                          invoiceDetails.availableQuantity,
                        ],
                        [
                          "Unit Price",
                          money(invoiceDetails.price),
                        ],
                        [
                          "GST",
                          `${invoiceDetails.gst}%`,
                        ],
                        [
                          "Payment Status",
                          "Paid",
                        ],
                      ].map(([label, value]) => (

                        <div key={label}>

                          <label className="text-xs text-gray-500">
                            {label}
                          </label>

                          <p className="font-medium text-gray-800 mt-1">
                            {value}
                          </p>

                        </div>
                      ))}

                    </div>

                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

                    <div>

                      <label className="block text-sm font-medium mb-2">
                        Return Quantity *
                      </label>

                      <input
                        type="number"
                        name="returnQuantity"
                        value={form.returnQuantity}
                        onChange={handleChange}
                        min="1"
                        max={
                          invoiceDetails.availableQuantity
                        }
                        step="1"
                        required
                        className={inputClass}
                      />

                    </div>

                    <div>

                      <label className="block text-sm font-medium mb-2">
                        Return Date *
                      </label>

                      <input
                        type="date"
                        name="returnDate"
                        value={form.returnDate}
                        onChange={handleChange}
                        required
                        className={inputClass}
                      />

                    </div>

                  </div>

                  <div>

                    <label className="block text-sm font-medium mb-2">
                      Return Reason *
                    </label>

                    <textarea
                      name="reason"
                      value={form.reason}
                      onChange={handleChange}
                      rows="3"
                      maxLength={1000}
                      required
                      placeholder="Enter reason for product return..."
                      className={inputClass}
                    />

                  </div>

                  <div>

                    <label className="block text-sm font-medium mb-2">
                      Additional Remarks
                    </label>

                    <textarea
                      name="remarks"
                      value={form.remarks}
                      onChange={handleChange}
                      rows="2"
                      placeholder="Optional remarks..."
                      className={inputClass}
                    />

                  </div>

                  {/* Refund Summary */}

                  <div className="border border-purple-200 bg-purple-50 rounded-xl p-4">

                    <h3 className="font-semibold text-purple-800 mb-4">
                      Refund Summary
                    </h3>

                    <div className="flex justify-between mb-3">
                      <span>Subtotal</span>
                      <span>{money(subtotal)}</span>
                    </div>

                    <div className="flex justify-between mb-3">
                      <span>
                        GST ({invoiceDetails.gst}%)
                      </span>

                      <span>{money(gstAmount)}</span>
                    </div>

                    <div className="border-t border-purple-200 pt-3 flex justify-between font-bold text-lg text-purple-800">
                      <span>Total Refund</span>
                      <span>{money(refundAmount)}</span>
                    </div>

                  </div>

                  <p className="text-sm text-gray-500">
                    {editing
                      ? "Changes will be saved to the existing return request."
                      : "This return request will require approval before refund processing."}
                  </p>

                </>

              )}

              {/* Form Buttons */}

              <div className="flex justify-end gap-3 border-t pt-4">

                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    setShowModal(false)
                  }
                  className="border px-5 py-2.5 rounded-lg"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={
                    saving ||
                    !invoiceDetails ||
                    Number(
                      invoiceDetails.availableQuantity
                    ) < 1
                  }
                  className="bg-purple-700 hover:bg-purple-800 text-white px-5 py-2.5 rounded-lg disabled:opacity-50"
                >
                  {saving
                    ? "Saving..."
                    : editing
                    ? "Update Return"
                    : "Submit Return Request"}
                </button>

              </div>

            </form>

          </div>

        </ModalFrame>

      )}

      {/* Return Details Modal */}

      {showDetails && selectedReturn && (

        <ModalFrame label="Sales return details" onDismiss={() => setShowDetails(false)} wide>

          <div className="crm-wide bg-white rounded-xl shadow-xl w-full max-w-3xl max-h-[92vh] overflow-y-auto">

            <div className="flex justify-between items-center p-5 border-b">

              <div>

                <h2 className="text-xl font-bold">
                  Sales Return Details
                </h2>

                <p className="text-purple-700 text-sm mt-1">
                  {shortId(
                    "SR",
                    selectedReturn._id
                  )}
                </p>

              </div>

              <button aria-label="Close"
                onClick={() =>
                  setShowDetails(false)
                }
              >
                <X size={23} />
              </button>

            </div>

            <div className="p-5 space-y-5">

              {error && (
                <div className="bg-red-100 text-red-700 p-3 rounded-lg">
                  {error}
                </div>
              )}

              {message && (
                <div className="bg-green-100 text-green-700 p-3 rounded-lg">
                  {message}
                </div>
              )}

              {/* Status */}

              <div className="flex flex-wrap gap-3">

                <span
                  className={`px-3 py-1.5 rounded-full text-sm font-medium ${approvalClass(
                    selectedReturn.approvalStatus
                  )}`}
                >
                  {selectedReturn.approvalStatus}
                </span>

                <span
                  className={`px-3 py-1.5 rounded-full text-sm font-medium ${refundClass(
                    selectedReturn.refundStatus
                  )}`}
                >
                  Refund: {selectedReturn.refundStatus}
                </span>

              </div>

              {/* Basic Information */}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

                {[
                  [
                    "Invoice ID",
                    shortId(
                      "INV",
                      selectedReturn.invoiceId
                    ),
                  ],
                  [
                    "Sales Order",
                    shortId(
                      "SO",
                      selectedReturn.orderId
                    ),
                  ],
                  [
                    "Customer",
                    selectedReturn.customer,
                  ],
                  [
                    "Company",
                    selectedReturn.company,
                  ],
                  [
                    "Product",
                    selectedReturn.product,
                  ],
                  [
                    "Return Date",
                    selectedReturn.returnDate,
                  ],
                  [
                    "Original Quantity",
                    selectedReturn.originalQuantity,
                  ],
                  [
                    "Return Quantity",
                    selectedReturn.returnQuantity,
                  ],
                  [
                    "Unit Price",
                    money(selectedReturn.price),
                  ],
                  [
                    "GST",
                    `${selectedReturn.gst}%`,
                  ],
                ].map(([label, value]) => (

                  <div
                    key={label}
                    className="bg-gray-50 rounded-lg p-3"
                  >

                    <p className="text-xs text-gray-500 mb-1">
                      {label}
                    </p>

                    <p className="font-medium text-gray-800">
                      {value}
                    </p>

                  </div>
                ))}

              </div>

              {/* Reason */}

              <div className="border rounded-lg p-4">

                <h3 className="font-semibold mb-2">
                  Return Reason
                </h3>

                <p className="text-gray-600 whitespace-pre-wrap">
                  {selectedReturn.reason}
                </p>

                {selectedReturn.remarks && (

                  <>

                    <h3 className="font-semibold mt-4 mb-2">
                      Remarks
                    </h3>

                    <p className="text-gray-600 whitespace-pre-wrap">
                      {selectedReturn.remarks}
                    </p>

                  </>

                )}

              </div>

              {/* Rejection Reason */}

              {selectedReturn.approvalStatus ===
                "Rejected" && (

                <div className="bg-red-50 border border-red-200 rounded-lg p-4">

                  <h3 className="font-semibold text-red-700 mb-2">
                    Rejection Reason
                  </h3>

                  <p className="text-red-600">
                    {selectedReturn.rejectionReason}
                  </p>

                </div>

              )}

              {/* Refund Details */}

              <div className="bg-purple-50 border border-purple-200 rounded-xl p-4">

                <h3 className="font-semibold text-purple-800 mb-3">
                  Refund Details
                </h3>

                <div className="flex justify-between mb-3">

                  <span>Subtotal</span>

                  <span>
                    {money(selectedReturn.subtotal)}
                  </span>

                </div>

                <div className="flex justify-between mb-3">

                  <span>
                    GST ({selectedReturn.gst}%)
                  </span>

                  <span>
                    {money(selectedReturn.gstAmount)}
                  </span>

                </div>

                <div className="flex justify-between border-t border-purple-200 pt-3 font-bold text-lg text-purple-800">

                  <span>Total Refund</span>

                  <span>
                    {money(
                      selectedReturn.refundAmount
                    )}
                  </span>

                </div>

              </div>

              {/* Approval History */}

              <div className="border rounded-xl p-4">

                <h3 className="font-semibold mb-4">
                  Approval History
                </h3>

                {(
                  selectedReturn.approvalHistory ||
                  []
                ).length === 0 ? (

                  <p className="text-gray-500 text-sm">
                    No approval history available.
                  </p>

                ) : (

                  <div className="border-l-2 border-purple-200 ml-2 pl-5 space-y-5">

                    {selectedReturn.approvalHistory.map(
                      (history, index) => (

                        <div
                          key={history._id || index}
                          className="relative"
                        >

                          <div className="absolute -left-[27px] top-1 w-3 h-3 bg-purple-600 rounded-full" />

                          <h4 className="font-semibold text-gray-800">
                            {history.action}
                          </h4>

                          <p className="text-sm text-gray-600 mt-1">
                            {history.remarks}
                          </p>

                          <p className="text-sm font-medium text-purple-700 mt-1">
                            Performed By: {formatUser(history.performedBy)}
                          </p>

                          <p className="text-xs text-gray-400 mt-1">
                            {new Date(
                              history.date
                            ).toLocaleString("en-IN")}
                          </p>

                        </div>

                      )
                    )}

                  </div>

                )}

              </div>

              {/* Action Buttons */}

              <div className="flex flex-wrap gap-3 justify-end border-t pt-4">

                {selectedReturn.approvalStatus ===
                  "Pending Approval" && (

                  <>

                    <button
                      disabled={saving}
                      onClick={() =>
                        handleEdit(selectedReturn)
                      }
                      className="bg-yellow-500 text-white px-4 py-2 rounded-lg"
                    >
                      Edit
                    </button>

                    {isAdmin && (
                      <>
                    <button
                      disabled={saving}
                      onClick={() =>
                        handleApproval(
                          selectedReturn,
                          "Rejected"
                        )
                      }
                      className="bg-red-600 text-white px-4 py-2 rounded-lg"
                    >
                      Reject
                    </button>

                    <button
                      disabled={saving}
                      onClick={() =>
                        handleApproval(
                          selectedReturn,
                          "Approved"
                        )
                      }
                      className="bg-green-600 text-white px-4 py-2 rounded-lg"
                    >
                      Approve Return
                    </button>
                      </>
                    )}

                  </>

                )}

                {selectedReturn.approvalStatus ===
                  "Rejected" && (

                  <>

                    <button
                      disabled={saving}
                      onClick={() =>
                        handleEdit(selectedReturn)
                      }
                      className="bg-yellow-500 text-white px-4 py-2 rounded-lg"
                    >
                      Edit Return
                    </button>

                    <button
                      disabled={saving}
                      onClick={() =>
                        handleApproval(
                          selectedReturn,
                          "Pending Approval"
                        )
                      }
                      className="bg-purple-700 text-white px-4 py-2 rounded-lg"
                    >
                      Resubmit
                    </button>

                  </>

                )}

                {selectedReturn.approvalStatus ===
                  "Approved" && (

                  <>

                    {isAdmin && selectedReturn.refundStatus ===
                      "Pending" && (

                      <button
                        disabled={saving}
                        onClick={() =>
                          handleRefund(selectedReturn)
                        }
                        className="bg-green-600 text-white px-4 py-2 rounded-lg"
                      >
                        Mark as Refunded
                      </button>

                    )}

                    <button
                      onClick={() =>
                        handlePrint(selectedReturn)
                      }
                      className="flex items-center gap-2 bg-purple-700 text-white px-4 py-2 rounded-lg"
                    >
                      <Printer size={17} />
                      Print Receipt
                    </button>

                  </>

                )}

                <button
                  onClick={() =>
                    setShowDetails(false)
                  }
                  className="border px-4 py-2 rounded-lg"
                >
                  Close
                </button>

              </div>

            </div>

          </div>

        </ModalFrame>

      )}

    </div>
  );
}

export default SalesReturn;