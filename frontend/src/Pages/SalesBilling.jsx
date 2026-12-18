import { PageFooter } from "../components/WorkspaceUI";
import ModalFrame from "../components/ModalFrame";
import "../workspace.css";
import { useState, useEffect, useEffectEvent } from "react";
import axios from "axios";
import { useOutletContext } from "react-router-dom";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";

import {
  Plus,
  Search,
  Pencil,
  Trash2,
  X,
  Receipt,
  Wallet,
  Clock,
  IndianRupee,
  Printer,
  Lock,
  ShieldCheck,
  AlertCircle,
  RotateCcw,
  Eye,
} from "lucide-react";

const BASE_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:5000"
)
  .replace(/\/+$/, "")
  .replace(/\/api$/, "");

const API_URL = `${BASE_URL}/api/sales-billing`;
const ORDERS_URL = `${BASE_URL}/api/sales-orders`;

const getAuthConfig = () => ({
  headers: {
    Authorization: `Bearer ${
      sessionStorage.getItem("token") ||
      localStorage.getItem("token")
    }`,
  },
});

const emptyForm = {
  orderId: "",
  quotationId: null,
  customer: "",
  company: "",
  product: "",
  quantity: 1,
  price: "",
  gst: 18,
  gstLocked: true,
  date: "",
  dueDate: "",
  status: "Unpaid",
  paymentLocked: false,
  deleteLocked: false,
  hasReturns: false,
};

const currency = (amount) =>
  Number(amount || 0).toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
  });

const getId = (value) =>
  String(value?._id || value || "");

const invoiceNumber = (id) =>
  `INV-${getId(id).slice(-6).toUpperCase()}`;

const orderNumber = (id) =>
  `SO-${getId(id).slice(-6).toUpperCase()}`;

const quotationNumber = (id) =>
  `QT-${getId(id).slice(-6).toUpperCase()}`;

function subtotal(invoice) {
  if (invoice.installments?.length) return invoice.subtotal;
  return Number(
    (
      Number(invoice.quantity || 0) *
      Number(invoice.price || 0)
    ).toFixed(2)
  );
}

function taxAmount(invoice) {
  if (invoice.installments?.length) return invoice.gstAmount;
  return Number(
    (
      (subtotal(invoice) *
        Number(invoice.gst || 0)) /
      100
    ).toFixed(2)
  );
}

function totalAmount(invoice) {
  return Number(
    (
      subtotal(invoice) +
      taxAmount(invoice)
    ).toFixed(2)
  );
}

const statusColors = {
  Paid: "bg-green-100 text-green-700",
  Unpaid: "bg-red-100 text-red-700",
  Cancelled: "bg-gray-100 text-gray-700",

  "No Return": "bg-gray-100 text-gray-600",
  "Return Pending": "bg-yellow-100 text-yellow-700",
  "Return Rejected": "bg-red-100 text-red-700",
  "Partially Returned": "bg-orange-100 text-orange-700",
  "Fully Returned": "bg-purple-100 text-purple-700",

  "No Refund": "bg-gray-100 text-gray-600",
  "Refund Pending": "bg-yellow-100 text-yellow-700",
  "Partially Refunded": "bg-blue-100 text-blue-700",
  "Fully Refunded": "bg-green-100 text-green-700",
};

const inputClass =
  "w-full border border-gray-300 rounded-lg p-3 outline-none focus:border-purple-600";

const lockedInputClass =
  `${inputClass} bg-gray-100 cursor-not-allowed`;

function StatusBadge({ status }) {
  return (
    <span
      className={`inline-block px-3 py-1 rounded-full text-xs font-semibold ${
        statusColors[status] ||
        "bg-gray-100 text-gray-600"
      }`}
    >
      {status}
    </span>
  );
}

function MoneyRow({ label, value, color = "" }) {
  return (
    <div className="flex justify-between items-center gap-4 text-sm">
      <span className="text-gray-600">
        {label}
      </span>

      <span className={`font-semibold ${color}`}>
        {currency(value)}
      </span>
    </div>
  );
}

function RefundSummary({ invoice }) {
  return (
    <div className="bg-purple-50 border border-purple-200 rounded-xl p-4 space-y-3">

      <div className="flex items-center gap-2 text-purple-800 font-semibold mb-3">

        <RotateCcw size={18} />

        Return & Refund Summary

      </div>

      <div className="flex flex-wrap gap-2 mb-3">

        <StatusBadge
          status={invoice.returnStatus || "No Return"}
        />

        <StatusBadge
          status={invoice.refundStatus || "No Refund"}
        />

      </div>

      <div className="grid grid-cols-2 gap-3 text-sm">

        <div>
          <p className="text-gray-500">
            Original Quantity
          </p>

          <p className="font-semibold">
            {invoice.quantity}
          </p>
        </div>

        <div>
          <p className="text-gray-500">
            Returned Quantity
          </p>

          <p className="font-semibold">
            {invoice.returnedQuantity || 0}
          </p>
        </div>

        <div>
          <p className="text-gray-500">
            Pending Return Quantity
          </p>

          <p className="font-semibold">
            {invoice.pendingReturnQuantity || 0}
          </p>
        </div>

        <div>
          <p className="text-gray-500">
            Remaining Return Quantity
          </p>

          <p className="font-semibold">
            {invoice.availableReturnQuantity ??
              invoice.quantity}
          </p>
        </div>

      </div>

      <div className="border-t border-purple-200 pt-3 space-y-3">

        <MoneyRow
          label="Original Invoice Amount"
          value={totalAmount(invoice)}
        />

        <MoneyRow
          label="Received Amount"
          value={invoice.receivedAmount}
          color="text-green-700"
        />

        <MoneyRow
          label="Refunded Amount"
          value={invoice.refundedAmount}
          color="text-red-600"
        />

        <MoneyRow
          label="Pending Refund"
          value={invoice.pendingRefundAmount}
          color="text-orange-600"
        />

      </div>

      <div className="border-t border-purple-200 pt-3 flex justify-between items-center">

        <span className="font-semibold text-purple-900">
          Net Received Amount
        </span>

        <span className="text-xl font-bold text-purple-900">
          {currency(invoice.netReceivedAmount)}
        </span>

      </div>

    </div>
  );
}

export default function SalesBilling() {
  const { user } = useOutletContext() || {};
  const organizationName = user?.organizationName || "Organization";
  const [invoices, setInvoices] = useState([]);
  const [orders, setOrders] = useState([]);
  const [eligibleOrders, setEligibleOrders] = useState([]);
  const [summary, setSummary] = useState(null);

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");
  const [returnFilter, setReturnFilter] = useState("All");

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);

  const [form, setForm] = useState({
    ...emptyForm,
  });

  const [printInvoice, setPrintInvoice] = useState(null);
  const [viewInvoice, setViewInvoice] = useState(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [orderLoading, setOrderLoading] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // ========================================
  // FETCH BILLING DATA
  // ========================================

  async function fetchData() {
    setLoading(true);
    setError("");

    try {
      // Normalize legacy Sales Order approval status

      const orderResponse = await axios.get(
        ORDERS_URL,
        getAuthConfig()
      );

      const [
        invoiceResponse,
        eligibleResponse,
      ] = await Promise.all([
        axios.get(
          API_URL,
          getAuthConfig()
        ),

        axios.get(
          `${API_URL}/eligible-orders`,
          getAuthConfig()
        ),
      ]);

      setOrders(
        orderResponse.data.orders || []
      );

      setInvoices(
        invoiceResponse.data.invoices || []
      );

      setSummary(
        invoiceResponse.data.summary || null
      );

      setEligibleOrders(
        eligibleResponse.data.orders || []
      );

    } catch (err) {
      setInvoices([]);
      setOrders([]);
      setEligibleOrders([]);
      setSummary(null);
      setViewInvoice(null);
      setPrintInvoice(null);
      setError(
        err.response?.data?.message ||
          "Failed to load billing data."
      );
    } finally {
      setLoading(false);
    }
  }

  const loadInitial = useEffectEvent(fetchData);
  useEffect(() => {
    const timer = setTimeout(() => loadInitial(),0);
    return () => clearTimeout(timer);
  }, []);

  // ========================================
  // AVAILABLE APPROVED ORDERS
  // ========================================

  const availableOrders = eligibleOrders.filter(
    (order) =>
      !order.items?.length && order.approvalStatus === "Approved" &&
      order.status !== "Cancelled" &&
      !invoices.some(
        (invoice) =>
          getId(invoice.orderId) ===
          getId(order._id)
      )
  );

  const selectedOrder = orders.find(
    (order) =>
      getId(order._id) === getId(form.orderId)
  );

  const isGSTLocked = Boolean(
    form.orderId || editingId
  );

  const isQuotationOrder = Boolean(
    form.quotationId ||
      selectedOrder?.quotationId
  );

  const isPaymentLocked = Boolean(
    editingId && form.paymentLocked
  );

  const isInvoiceDateLocked = Boolean(editingId && form.hasReturns);

  function getQuotationId(invoice) {
    return (
      invoice.quotationId ||
      orders.find(
        (order) =>
          getId(order._id) ===
          getId(invoice.orderId)
      )?.quotationId ||
      null
    );
  }

  // ========================================
  // SELECT APPROVED SALES ORDER
  // ========================================

  async function selectOrder(id) {
    setError("");
    setSuccess("");

    setForm((old) => ({
      ...emptyForm,
      date: old.date,
      dueDate: old.dueDate,
    }));

    if (!id) return;

    const order = availableOrders.find(
      (item) =>
        getId(item._id) === getId(id)
    );

    if (!order) {
      setError(
        "Please select an approved sales order."
      );
      return;
    }

    setOrderLoading(true);

    try {
      const response = await axios.get(
        `${API_URL}/order/${id}`,
        getAuthConfig()
      );

      const details =
        response.data.billingDetails;

      if (
        !details ||
        details.approvalStatus !== "Approved"
      ) {
        throw new Error(
          "Sales order is not approved."
        );
      }

      setForm((old) => ({
        ...old,

        orderId: getId(details.orderId),

        quotationId:
          details.quotationId || null,

        customer: details.customer || "",
        company: details.company || "",
        product: details.product || "",

        quantity: details.quantity || 1,
        price: details.price ?? "",
        gst: Number(details.gst ?? 18),

        gstLocked: true,

        status:
          order.payment === "Paid"
            ? "Paid"
            : "Unpaid",
      }));

    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to load billing details."
      );
    } finally {
      setOrderLoading(false);
    }
  }

  // ========================================
  // SEARCH AND FILTER
  // ========================================

  const filteredInvoices = invoices.filter(
    (invoice) => {
      const quoteId = getQuotationId(invoice);

      const matchesSearch = [
        invoiceNumber(invoice._id),
        orderNumber(invoice.orderId),

        quoteId
          ? quotationNumber(quoteId)
          : "",

        invoice.customer,
        invoice.company,
        invoice.product,
        invoice.returnStatus,
        invoice.refundStatus,
      ].some((value) =>
        String(value || "")
          .toLowerCase()
          .includes(search.toLowerCase())
      );

      const matchesPayment =
        filter === "All" ||
        invoice.status === filter;

      const matchesReturn =
        returnFilter === "All" ||
        invoice.returnStatus === returnFilter ||
        invoice.refundStatus === returnFilter;

      return (
        matchesSearch &&
        matchesPayment &&
        matchesReturn
      );
    }
  );

  // ========================================
  // BILLING SUMMARY
  // ========================================

  const totalBilling =
    summary?.totalInvoiceAmount ??
    invoices
      .filter(
        (item) => item.status !== "Cancelled"
      )
      .reduce(
        (sum, item) =>
          sum + totalAmount(item),
        0
      );

  const paidAmount =
    summary?.totalReceivedAmount ??
    invoices
      .filter(
        (item) => item.status === "Paid"
      )
      .reduce(
        (sum, item) =>
          sum + totalAmount(item),
        0
      );

  const pendingAmount = invoices
    .filter(
      (item) => item.status === "Unpaid"
    )
    .reduce(
      (sum, item) =>
        sum + totalAmount(item) - (item.receivedAmount || 0),
      0
    );

  const refundedAmount =
    summary?.totalRefundedAmount ??
    invoices.reduce(
      (sum, item) =>
        sum + Number(item.refundedAmount || 0),
      0
    );

  const pendingRefundAmount =
    summary?.totalPendingRefundAmount ??
    invoices.reduce(
      (sum, item) =>
        sum +
        Number(item.pendingRefundAmount || 0),
      0
    );

  const netReceivedAmount =
    summary?.totalNetReceivedAmount ??
    Number(
      (paidAmount - refundedAmount).toFixed(2)
    );

  // ========================================
  // CREATE INVOICE
  // ========================================

  function addInvoice() {
    setForm({ ...emptyForm });
    setEditingId(null);
    setError("");
    setSuccess("");
    setShowModal(true);
  }

  // ========================================
  // EDIT INVOICE
  // ========================================

  function editInvoice(invoice) {
    if (invoice.status === "Cancelled") {
      setError(
        "Cancelled legacy invoices are read-only."
      );
      return;
    }

    const orderId = getId(invoice.orderId);

    const order = orders.find(
      (item) =>
        getId(item._id) === orderId
    );

    setForm({
      ...emptyForm,
      ...invoice,

      orderId,

      quotationId:
        invoice.quotationId ||
        order?.quotationId ||
        null,

      gst: Number(invoice.gst ?? 18),

      gstLocked: true,

      date:
        invoice.date?.slice(0, 10) || "",

      dueDate:
        invoice.dueDate?.slice(0, 10) || "",
    });

    setEditingId(invoice._id);
    setError("");
    setSuccess("");
    setShowModal(true);
  }

  function closeModal() {
    if (saving || orderLoading) return;

    setShowModal(false);
    setEditingId(null);
    setForm({ ...emptyForm });
    setError("");
  }

  // ========================================
  // DELETE INVOICE
  // ========================================

  async function deleteInvoice(invoice) {
    if (
      invoice.hasReturns ||
      invoice.deleteLocked ||
      invoice.status === "Paid"
    ) {
      setError(
        invoice.hasReturns
          ? "Invoices with linked sales returns cannot be deleted."
          : "Paid or protected invoices cannot be deleted."
      );
      return;
    }

    if (
      !window.confirm(
        "Are you sure you want to delete this invoice?"
      )
    ) {
      return;
    }

    setDeletingId(invoice._id);
    setError("");
    setSuccess("");

    try {
      await axios.delete(
        `${API_URL}/${invoice._id}`,
        getAuthConfig()
      );

      setSuccess(
        "Invoice deleted successfully."
      );

      await fetchData();

    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Failed to delete invoice."
      );
    } finally {
      setDeletingId(null);
    }
  }

  // ========================================
  // SAVE INVOICE
  // ========================================

  async function saveInvoice(e) {
    e.preventDefault();

    if (saving || orderLoading) return;

    setError("");
    setSuccess("");

    if (!form.orderId) {
      setError(
        "Please select a sales order."
      );
      return;
    }

    if (!editingId) {
      const approvedOrder =
        availableOrders.find(
          (order) =>
            getId(order._id) ===
            getId(form.orderId)
        );

      if (!approvedOrder) {
        setError(
          "Only approved sales orders without an existing invoice can be billed."
        );
        return;
      }
    }

    if (!form.date || !form.dueDate) {
      setError(
        "Please enter invoice and due dates."
      );
      return;
    }

    if (form.dueDate < form.date) {
      setError(
        "Due date cannot be before invoice date."
      );
      return;
    }

    if (
      !["Paid", "Unpaid"].includes(form.status)
    ) {
      setError(
        "Invalid invoice payment status."
      );
      return;
    }

    const originalInvoice = invoices.find(
      (item) =>
        getId(item._id) === getId(editingId)
    );

    if (
      originalInvoice?.paymentLocked &&
      form.status !== originalInvoice.status
    ) {
      setError(
        "Payment status is locked because this invoice has an active sales return."
      );
      return;
    }

    if (editingId && (!originalInvoice || (originalInvoice.hasReturns && form.date !== originalInvoice.date?.slice(0, 10)))) {
      setError("Invoice date is locked or invoice data is unavailable. Please refresh.");
      return;
    }

    setSaving(true);

    const payload = {
      orderId: form.orderId,
      gst: Number(form.gst),
      date: form.date,
      dueDate: form.dueDate,
      status: form.status,
    };

    try {
      if (editingId) {
        await axios.put(
          `${API_URL}/${editingId}`,
          payload,
          getAuthConfig()
        );

        setSuccess(
          "Invoice updated successfully."
        );

      } else {
        await axios.post(
          API_URL,
          payload,
          getAuthConfig()
        );

        setSuccess(
          "Invoice created successfully."
        );
      }

      setShowModal(false);
      setForm({ ...emptyForm });
      setEditingId(null);

      await fetchData();

    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Failed to save invoice."
      );
    } finally {
      setSaving(false);
    }
  }

  // ========================================
  // DASHBOARD CARDS
  // ========================================

  const stats = [
    {
      title: "Total Invoices",
      value: invoices.length,
      icon: Receipt,
      color: "bg-purple-100 text-purple-700",
    },
    {
      title: "Total Billing",
      value: currency(totalBilling),
      icon: IndianRupee,
      color: "bg-blue-100 text-blue-700",
    },
    {
      title: "Total Received",
      value: currency(paidAmount),
      icon: Wallet,
      color: "bg-green-100 text-green-700",
    },
    {
      title: "Pending Payments",
      value: currency(pendingAmount),
      icon: Clock,
      color: "bg-orange-100 text-orange-700",
    },
    {
      title: "Total Refunded",
      value: currency(refundedAmount),
      icon: RotateCcw,
      color: "bg-red-100 text-red-700",
    },
    {
      title: "Pending Refunds",
      value: currency(pendingRefundAmount),
      icon: Clock,
      color: "bg-yellow-100 text-yellow-700",
    },
    {
      title: "Net Received",
      value: currency(netReceivedAmount),
      icon: Wallet,
      color: "bg-emerald-100 text-emerald-700",
    },
  ];

  return (
    <>
      <style>{`
        @media print {
          @page {
            size: A4;
            margin: 12mm;
          }

          body {
            background: white !important;
          }

          * {
            print-color-adjust: exact;
            -webkit-print-color-adjust: exact;
          }
        }
      `}</style>

      <div className="flex min-h-screen bg-[#f4f5f9] print:hidden">

        <Sidebar />

        <div className="crm-surface flex-1 min-w-0">

          <Navbar />

          <main className="crm-page transaction-list p-6">

            {/* Page Header */}

            <div className="flex flex-wrap justify-between items-center gap-4 mb-6">

              <div>

                <h1 className="text-2xl font-semibold text-gray-800">
                  Sales Billing
                </h1>

                <p className="text-sm text-gray-500 mt-2">
                  Manage sales invoices, payments, returns and refunds.
                </p>

              </div>

              <button
                onClick={addInvoice}
                disabled={loading}
                className="flex items-center gap-2 bg-[#700ba8] hover:bg-purple-900 text-white px-5 py-3 rounded-lg cursor-pointer disabled:opacity-50"
              >
                <Plus size={20} />

                Create Invoice

              </button>

            </div>

            {/* Error Message */}

            {error && !showModal && (
              <div className="flex justify-between items-center bg-red-50 border border-red-200 text-red-700 p-4 rounded-lg mb-5">

                <span>{error}</span>

                <button
                  onClick={() => setError("")}
                >
                  <X size={18} />
                </button>

              </div>
            )}

            {/* Success Message */}

            {success && (
              <div className="flex justify-between items-center bg-green-50 border border-green-200 text-green-700 p-4 rounded-lg mb-5">

                <span>{success}</span>

                <button
                  onClick={() => setSuccess("")}
                >
                  <X size={18} />
                </button>

              </div>
            )}

            {/* Dashboard Cards */}


            {/* Approval Information */}

            <div className="flex flex-wrap justify-between items-center gap-4 bg-purple-50 border border-purple-200 rounded-xl p-4 mb-4">

              <div className="flex items-center gap-3">

                <ShieldCheck
                  size={25}
                  className="text-purple-700 shrink-0"
                />

                <div>

                  <p className="font-semibold text-purple-800">
                    Sales Order Approval Required
                  </p>

                  <p className="text-sm text-purple-700 mt-1">
                    Only approved and unbilled sales orders are eligible for invoice generation.
                  </p>

                </div>

              </div>

              <span className="bg-white text-purple-800 border border-purple-200 px-4 py-2 rounded-lg text-sm font-semibold">

                {availableOrders.length} Eligible Orders

              </span>

            </div>

            {/* Return Protection Information */}

            <div className="flex items-center gap-3 bg-blue-50 border border-blue-200 rounded-xl p-4 mb-6">

              <Lock
                size={23}
                className="text-blue-700 shrink-0"
              />

              <div>

                <p className="font-semibold text-blue-800">
                  Sales Return Protection Enabled
                </p>

                <p className="text-sm text-blue-700 mt-1">
                  Invoices with pending or approved returns have locked payment status. Invoices linked to return records cannot be deleted.
                </p>

              </div>

            </div>

            {/* Invoice Table */}

            <div className="bg-white border border-purple-200 rounded-xl">

              {/* Search and Filters */}

              <div className="flex flex-wrap justify-between items-center gap-4 p-5 border-b border-gray-200">

                <div className="relative w-full sm:w-80">

                  <Search
                    size={18}
                    className="absolute left-3 top-3.5 text-gray-400"
                  />

                  <input
                    type="text"
                    placeholder="Search invoices..."
                    value={search}
                    onChange={(e) =>
                      setSearch(e.target.value)
                    }
                    className="w-full border border-gray-300 rounded-lg pl-10 pr-4 py-3 outline-none focus:border-purple-600"
                  />

                </div>

                <div className="flex flex-wrap gap-3">

                  <select
                    value={filter}
                    onChange={(e) =>
                      setFilter(e.target.value)
                    }
                    className="border border-gray-300 rounded-lg px-4 py-3 outline-none"
                  >

                    <option value="All">
                      All Payment Status
                    </option>

                    <option value="Paid">
                      Paid
                    </option>

                    <option value="Unpaid">
                      Unpaid
                    </option>

                    <option value="Cancelled">
                      Cancelled
                    </option>

                  </select>

                  <select
                    value={returnFilter}
                    onChange={(e) =>
                      setReturnFilter(e.target.value)
                    }
                    className="border border-gray-300 rounded-lg px-4 py-3 outline-none"
                  >

                    <option value="All">
                      All Return Status
                    </option>

                    <option value="No Return">
                      No Return
                    </option>

                    <option value="Return Pending">
                      Return Pending
                    </option>

                    <option value="Return Rejected">
                      Return Rejected
                    </option>

                    <option value="Partially Returned">
                      Partially Returned
                    </option>

                    <option value="Fully Returned">
                      Fully Returned
                    </option>

                    <option value="Refund Pending">
                      Refund Pending
                    </option>

                    <option value="Partially Refunded">
                      Partially Refunded
                    </option>

                    <option value="Fully Refunded">
                      Fully Refunded
                    </option>

                  </select>

                </div>

              </div>

              {/* Loading State */}

              {loading ? (
                <div className="p-12 text-center text-gray-500">
                  Loading invoices...
                </div>
              ) : (
                <div className="crm-table directory-table" tabIndex={0} aria-label="Sales invoices" role="region">

                  <table className="w-full text-sm whitespace-nowrap">

                    <thead className="bg-gray-50 text-gray-600">

                      <tr>

                        {[
                          "Invoice ID",
                          "Order ID",
                          "Quotation",
                          "Customer",
                          "Company",
                          "Product",
                          "Quantity",
                          "Unit Price",
                          "GST",
                          "Total Amount",
                          "Refunded",
                          "Net Received",
                          "Invoice Date",
                          "Due Date",
                          "Payment Status",
                          "Return Status",
                          "Refund Status",
                          "Actions",
                        ].map((heading) => (
                          <th
                            key={heading}
                            className="px-4 py-4 text-left font-semibold"
                          >
                            {heading}
                          </th>
                        ))}

                      </tr>

                    </thead>

                    <tbody>

                      {filteredInvoices.length === 0 ? (
                        <tr>

                          <td
                            colSpan={18}
                            className="text-center py-14 text-gray-400"
                          >

                            <Receipt
                              size={40}
                              className="mx-auto mb-3"
                            />

                            No invoices found.

                          </td>

                        </tr>
                      ) : (
                        filteredInvoices.map((invoice) => {

                          const quotationId =
                            getQuotationId(invoice);

                          const isCancelled =
                            invoice.status === "Cancelled";

                          const deleteLocked =
                            invoice.deleteLocked ||
                            invoice.hasReturns ||
                            invoice.status === "Paid";

                          return (
                            <tr
                              key={invoice._id}
                              className="border-t border-gray-100 hover:bg-gray-50"
                            >

                              <td className="px-4 py-4 font-semibold text-purple-800">
                                {invoiceNumber(invoice._id)}
                              </td>

                              <td className="px-4 py-4 text-purple-700">
                                {orderNumber(invoice.orderId)}
                              </td>

                              <td className="px-4 py-4">
                                {quotationId
                                  ? quotationNumber(quotationId)
                                  : "-"}
                              </td>

                              <td className="px-4 py-4 font-medium">
                                {invoice.customer}
                              </td>

                              <td className="px-4 py-4">
                                {invoice.company}
                              </td>

                              <td className="px-4 py-4">
                                {invoice.product}
                              </td>

                              <td className="px-4 py-4">
                                {invoice.quantity}
                              </td>

                              <td className="px-4 py-4">
                                {invoice.installments?.length ? "Per line" : currency(invoice.price)}
                              </td>

                              <td className="px-4 py-4">

                                <div className="flex items-center gap-2">

                                  {invoice.gst}%

                                  <Lock
                                    size={13}
                                    className="text-purple-700"
                                  />

                                </div>

                              </td>

                              <td className="px-4 py-4 font-semibold text-purple-800">
                                {currency(totalAmount(invoice))}
                              </td>

                              <td className="px-4 py-4 font-semibold text-red-600">
                                {currency(invoice.refundedAmount)}
                              </td>

                              <td className="px-4 py-4 font-semibold text-green-700">
                                {currency(invoice.netReceivedAmount)}
                              </td>

                              <td className="px-4 py-4">
                                {invoice.date?.slice(0, 10)}
                              </td>

                              <td className="px-4 py-4">
                                {invoice.dueDate?.slice(0, 10)}
                              </td>

                              <td className="px-4 py-4">

                                <div className="flex items-center gap-2">

                                  <StatusBadge
                                    status={invoice.status}
                                  />

                                  {invoice.paymentLocked && (
                                    <span title="Payment status locked due to sales return">

                                      <Lock
                                        size={15}
                                        className="text-purple-700"
                                      />

                                    </span>
                                  )}

                                </div>

                              </td>

                              <td className="px-4 py-4">

                                <StatusBadge
                                  status={
                                    invoice.returnStatus ||
                                    "No Return"
                                  }
                                />

                              </td>

                              <td className="px-4 py-4">

                                <StatusBadge
                                  status={
                                    invoice.refundStatus ||
                                    "No Refund"
                                  }
                                />

                              </td>

                              <td className="px-4 py-4">

                                <div className="flex items-center gap-3">

                                  {invoice.installments?.length ? <a className="text-purple-700" href={"/sales-orders/"+getId(invoice.orderId)+"?billing"}>Invoice lines</a> : <>
                                  {/* View Invoice */}

                                  <button
                                    onClick={() =>
                                      setViewInvoice(invoice)
                                    }
                                    title="View Invoice Details"
                                    className="text-blue-600 hover:text-blue-800 cursor-pointer"
                                  >
                                    <Eye size={18} />
                                  </button>

                                  {/* Print Invoice */}

                                  <button
                                    onClick={() =>
                                      setPrintInvoice(invoice)
                                    }
                                    title="Preview Invoice"
                                    className="text-green-600 hover:text-green-800 cursor-pointer"
                                  >
                                    <Printer size={18} />
                                  </button>

                                  {/* Edit Invoice */}

                                  {isCancelled ? (
                                    <span
                                      title="Cancelled invoice is read-only"
                                      className="text-gray-400"
                                    >
                                      <Lock size={18} />
                                    </span>
                                  ) : (
                                    <button
                                      onClick={() =>
                                        editInvoice(invoice)
                                      }
                                      title="Edit Invoice"
                                      className="text-purple-700 hover:text-purple-900 cursor-pointer"
                                    >
                                      <Pencil size={18} />
                                    </button>
                                  )}

                                  {/* Delete Protection */}

                                  {deleteLocked ? (
                                    <span
                                      title={
                                        invoice.hasReturns
                                          ? "Invoice has linked sales returns"
                                          : "Paid or protected invoice cannot be deleted"
                                      }
                                      className="text-gray-400"
                                    >
                                      <Lock size={18} />
                                    </span>
                                  ) : (
                                    <button
                                      onClick={() =>
                                        deleteInvoice(invoice)
                                      }
                                      disabled={
                                        deletingId === invoice._id
                                      }
                                      title="Delete Invoice"
                                      className="text-red-600 hover:text-red-800 cursor-pointer disabled:opacity-50"
                                    >
                                      <Trash2 size={18} />
                                    </button>
                                  )}
                                  </>}
                                </div>

                              </td>

                            </tr>
                          );
                        })
                      )}

                    </tbody>

                  </table>

                </div>
              )}

              <div className="border-t border-gray-200 p-4 text-sm text-gray-500">

                Showing {filteredInvoices.length} of{" "}
                {invoices.length} invoices

              </div>

            </div>

          <div className="order-totals grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-4">

              {stats.map((item) => {
                const Icon = item.icon;

                return (
                  <div
                    key={item.title}
                    className="bg-white border border-gray-200 rounded-xl p-4"
                  >

                    <div className="flex justify-between items-center">

                      <p className="text-sm text-gray-500">
                        {item.title}
                      </p>

                      <div
                        className={`p-3 rounded-lg ${item.color}`}
                      >
                        <Icon size={21} />
                      </div>

                    </div>

                    <h2 className="text-2xl font-bold text-gray-800 mt-4 break-words">
                      {loading ? "..." : item.value}
                    </h2>

                  </div>
                );
              })}

            </div>
          </main>
        <PageFooter />

        </div>

        {/* ======================================== */}
        {/* CREATE / EDIT INVOICE MODAL */}
        {/* ======================================== */}

        {showModal && (
          <ModalFrame label="Sales invoice" onDismiss={closeModal} busy={saving || orderLoading} wide>

            <div className="bg-white rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">

              <div className="sticky top-0 bg-white border-b border-gray-200 p-6 flex justify-between items-center z-10">

                <div>

                  <h2 className="text-xl font-semibold text-gray-800">
                    {editingId
                      ? "Edit Invoice"
                      : "Create Invoice"}
                  </h2>

                  <p className="text-sm text-gray-500 mt-1">
                    {editingId
                      ? "Update permitted invoice details."
                      : "Generate invoice from an approved sales order."}
                  </p>

                </div>

                <button aria-label="Close"
                  onClick={closeModal}
                  disabled={saving || orderLoading}
                  className="text-gray-500 hover:text-gray-800 cursor-pointer"
                >
                  <X size={24} />
                </button>

              </div>

              <form
                onSubmit={saveInvoice}
                className="p-6 space-y-5"
              >

                {/* Form Error */}

                {error && (
                  <div className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-700 p-3 rounded-lg text-sm">

                    <AlertCircle
                      size={18}
                      className="shrink-0"
                    />

                    {error}

                  </div>
                )}

                {/* Return Protection Notice */}

                {isPaymentLocked && (
                  <div className="flex items-start gap-3 bg-orange-50 border border-orange-200 text-orange-800 rounded-lg p-4">

                    <Lock
                      size={20}
                      className="shrink-0"
                    />

                    <div>

                      <p className="font-semibold">
                        Payment Status Locked
                      </p>

                      <p className="text-sm mt-1">
                        This invoice has a pending or approved sales return. Payment status cannot be changed.
                      </p>

                    </div>

                  </div>
                )}

                {/* Select Sales Order */}

                <div>

                  <label className="block text-sm font-medium mb-2">
                    Select Sales Order *
                  </label>

                  {editingId ? (
                    <div className="flex justify-between items-center bg-gray-100 border border-gray-300 rounded-lg p-3">

                      <span>
                        {orderNumber(form.orderId)}
                        {" - "}
                        {form.customer}
                      </span>

                      <Lock
                        size={17}
                        className="text-gray-500"
                      />

                    </div>
                  ) : (
                    <select
                      required
                      value={form.orderId}
                      disabled={orderLoading || saving}
                      onChange={(e) =>
                        selectOrder(e.target.value)
                      }
                      className={inputClass}
                    >

                      <option value="">
                        {orderLoading
                          ? "Loading order details..."
                          : "Select approved sales order"}
                      </option>

                      {availableOrders.map((order) => (
                        <option
                          key={order._id}
                          value={order._id}
                        >
                          {orderNumber(order._id)}
                          {" - "}
                          {order.customer}
                          {" - "}
                          {order.product}
                        </option>
                      ))}

                    </select>
                  )}

                  {!editingId &&
                    availableOrders.length === 0 && (
                      <div className="bg-yellow-50 border border-yellow-200 text-yellow-800 p-3 rounded-lg mt-3 text-sm">

                        No approved and unbilled sales orders available for billing.

                      </div>
                    )}

                </div>

                {/* Approved Order Information */}

                {form.orderId && !editingId && (
                  <div className="flex items-center gap-3 bg-green-50 border border-green-200 text-green-700 rounded-lg p-3">

                    <ShieldCheck size={22} />

                    <div>

                      <p className="font-semibold text-sm">
                        Approved Sales Order
                      </p>

                      <p className="text-xs mt-1">
                        This order is eligible for invoice generation.
                      </p>

                    </div>

                  </div>
                )}

                {/* Quotation Information */}

                {isQuotationOrder && (
                  <div className="bg-purple-50 border border-purple-200 rounded-lg p-3 text-purple-700 text-sm">

                    Linked Quotation:{" "}

                    <strong>
                      {quotationNumber(
                        form.quotationId ||
                          selectedOrder?.quotationId
                      )}
                    </strong>

                  </div>
                )}

                {/* Customer Details */}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

                  <div>

                    <label className="block text-sm font-medium mb-2">
                      Customer Name
                    </label>

                    <input
                      type="text"
                      value={form.customer}
                      readOnly
                      className={lockedInputClass}
                    />

                  </div>

                  <div>

                    <label className="block text-sm font-medium mb-2">
                      Company Name
                    </label>

                    <input
                      type="text"
                      value={form.company}
                      readOnly
                      className={lockedInputClass}
                    />

                  </div>

                </div>

                {/* Product Details */}

                <div>

                  <label className="block text-sm font-medium mb-2">
                    Product Name
                  </label>

                  <input
                    type="text"
                    value={form.product}
                    readOnly
                    className={lockedInputClass}
                  />

                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

                  <div>

                    <label className="block text-sm font-medium mb-2">
                      Quantity
                    </label>

                    <input
                      type="number"
                      value={form.quantity}
                      readOnly
                      className={lockedInputClass}
                    />

                  </div>

                  <div>

                    <label className="block text-sm font-medium mb-2">
                      Unit Price (₹)
                    </label>

                    <input
                      type="number"
                      value={form.price}
                      readOnly
                      className={lockedInputClass}
                    />

                  </div>

                </div>

                {/* Invoice Dates */}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

                  <div>

                    <label className="block text-sm font-medium mb-2">
                      Invoice Date *
                    </label>

                    <input
                      type="date"
                      required
                      value={form.date}
                      disabled={saving || isInvoiceDateLocked}
                      onChange={(e) =>
                        setForm((old) => ({
                          ...old,
                          date: e.target.value,
                        }))
                      }
                      className={inputClass}
                    />

                  </div>

                  <div>

                    <label className="block text-sm font-medium mb-2">
                      Due Date *
                    </label>

                    <input
                      type="date"
                      required
                      min={form.date || undefined}
                      value={form.dueDate}
                      onChange={(e) =>
                        setForm((old) => ({
                          ...old,
                          dueDate: e.target.value,
                        }))
                      }
                      className={inputClass}
                    />

                  </div>

                </div>

                {/* GST and Payment Status */}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

                  <div>

                    <label className="flex items-center gap-2 text-sm font-medium mb-2">

                      GST Rate

                      {isGSTLocked && (
                        <Lock
                          size={14}
                          className="text-purple-700"
                        />
                      )}

                    </label>

                    <input
                      type="text"
                      value={
                        form.orderId
                          ? `${form.gst}%`
                          : ""
                      }
                      placeholder="Select sales order"
                      readOnly
                      className={lockedInputClass}
                    />

                    {isGSTLocked && (
                      <p className="text-xs text-purple-700 mt-2">

                        {editingId
                          ? "GST locked from existing invoice."
                          : "GST locked from approved sales order."}

                      </p>
                    )}

                  </div>

                  <div>

                    <label className="flex items-center gap-2 text-sm font-medium mb-2">

                      Payment Status

                      {isPaymentLocked && (
                        <Lock
                          size={14}
                          className="text-purple-700"
                        />
                      )}

                    </label>

                    <select
                      value={form.status}
                      disabled={
                        !form.orderId ||
                        isPaymentLocked ||
                        saving
                      }
                      onChange={(e) =>
                        setForm((old) => ({
                          ...old,
                          status: e.target.value,
                        }))
                      }
                      className={
                        isPaymentLocked
                          ? lockedInputClass
                          : inputClass
                      }
                    >

                      <option value="Unpaid">
                        Unpaid
                      </option>

                      <option value="Paid">
                        Paid
                      </option>

                    </select>

                    {isPaymentLocked && (
                      <p className="text-xs text-orange-700 mt-2">
                        Payment status locked due to sales return.
                      </p>
                    )}

                  </div>

                </div>

                {/* Protected Fields Notice */}

                {form.orderId && (
                  <div className="flex items-start gap-2 bg-gray-50 border border-gray-200 rounded-lg p-3 text-gray-600 text-xs">

                    <Lock
                      size={16}
                      className="shrink-0"
                    />

                    Customer, company, product, quantity,
                    unit price and GST are protected
                    and cannot be modified from billing.

                  </div>
                )}

                {/* Billing Calculation */}

                <div className="bg-purple-50 rounded-lg p-4 space-y-3">

                  <MoneyRow
                    label="Subtotal"
                    value={subtotal(form)}
                  />

                  <MoneyRow
                    label={`GST (${form.gst}%)`}
                    value={taxAmount(form)}
                  />

                  <div className="border-t border-purple-200 pt-3 flex justify-between items-center">

                    <span className="font-semibold">
                      Grand Total
                    </span>

                    <span className="text-xl font-bold text-purple-800">
                      {currency(totalAmount(form))}
                    </span>

                  </div>

                </div>

                {/* Refund Summary */}

                {editingId && form.hasReturns && (
                  <RefundSummary invoice={form} />
                )}

                {/* Form Buttons */}

                <div className="flex justify-end gap-3 pt-4">

                  <button
                    type="button"
                    disabled={saving || orderLoading}
                    onClick={closeModal}
                    className="border border-gray-300 px-5 py-2 rounded-lg cursor-pointer"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={
                      saving ||
                      orderLoading ||
                      !form.orderId
                    }
                    className="bg-[#700ba8] hover:bg-purple-900 text-white px-5 py-2 rounded-lg cursor-pointer disabled:opacity-50"
                  >

                    {saving
                      ? "Saving..."
                      : editingId
                        ? "Update Invoice"
                        : "Save Invoice"}

                  </button>

                </div>

              </form>

            </div>

          </ModalFrame>
        )}

        {/* ======================================== */}
        {/* VIEW INVOICE DETAILS */}
        {/* ======================================== */}

        {viewInvoice && (
          <ModalFrame label="Invoice details" onDismiss={() => setViewInvoice(null)} wide>

            <div className="bg-white rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">

              <div className="sticky top-0 bg-white border-b p-6 flex justify-between items-center z-10">

                <div>

                  <h2 className="text-xl font-semibold text-gray-800">
                    Invoice Details
                  </h2>

                  <p className="text-purple-700 text-sm mt-1">
                    {invoiceNumber(viewInvoice._id)}
                  </p>

                </div>

                <button aria-label="Close"
                  onClick={() =>
                    setViewInvoice(null)
                  }
                  className="text-gray-500 cursor-pointer"
                >
                  <X size={24} />
                </button>

              </div>

              <div className="p-6 space-y-5">

                <div className="flex flex-wrap gap-2">

                  <StatusBadge
                    status={viewInvoice.status}
                  />

                  <StatusBadge
                    status={
                      viewInvoice.returnStatus ||
                      "No Return"
                    }
                  />

                  <StatusBadge
                    status={
                      viewInvoice.refundStatus ||
                      "No Refund"
                    }
                  />

                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-gray-50 border rounded-xl p-4">

                  {[
                    [
                      "Invoice ID",
                      invoiceNumber(viewInvoice._id),
                    ],
                    [
                      "Sales Order",
                      orderNumber(viewInvoice.orderId),
                    ],
                    [
                      "Customer",
                      viewInvoice.customer,
                    ],
                    [
                      "Company",
                      viewInvoice.company,
                    ],
                    [
                      "Product",
                      viewInvoice.product,
                    ],
                    [
                      "Quantity",
                      viewInvoice.quantity,
                    ],
                    [
                      "Unit Price",
                      currency(viewInvoice.price),
                    ],
                    [
                      "GST",
                      `${viewInvoice.gst}%`,
                    ],
                    [
                      "Invoice Date",
                      viewInvoice.date?.slice(0, 10),
                    ],
                    [
                      "Due Date",
                      viewInvoice.dueDate?.slice(0, 10),
                    ],
                  ].map(([label, value]) => (
                    <div key={label}>

                      <p className="text-sm text-gray-500">
                        {label}
                      </p>

                      <p className="font-semibold text-gray-800 mt-1 break-words">
                        {value}
                      </p>

                    </div>
                  ))}

                </div>

                <div className="border rounded-xl p-4 space-y-3">

                  <MoneyRow
                    label="Subtotal"
                    value={subtotal(viewInvoice)}
                  />

                  <MoneyRow
                    label={`GST (${viewInvoice.gst}%)`}
                    value={taxAmount(viewInvoice)}
                  />

                  <MoneyRow
                    label="Grand Total"
                    value={totalAmount(viewInvoice)}
                    color="text-purple-800"
                  />

                </div>

                <RefundSummary
                  invoice={viewInvoice}
                />

                {viewInvoice.paymentLocked && (
                  <div className="flex items-center gap-2 text-sm bg-orange-50 text-orange-800 border border-orange-200 rounded-lg p-3">

                    <Lock size={17} />

                    Payment status is locked due to sales return.

                  </div>
                )}

                {viewInvoice.deleteLocked && (
                  <div className="flex items-center gap-2 text-sm bg-gray-50 text-gray-700 border rounded-lg p-3">

                    <Lock size={17} />

                    Invoice deletion is protected.

                  </div>
                )}

                <div className="flex justify-end gap-3">

                  <button
                    onClick={() =>
                      setViewInvoice(null)
                    }
                    className="border px-5 py-2 rounded-lg cursor-pointer"
                  >
                    Close
                  </button>

                  <button
                    onClick={() => {
                      setPrintInvoice(viewInvoice);
                      setViewInvoice(null);
                    }}
                    className="flex items-center gap-2 bg-[#700ba8] text-white px-5 py-2 rounded-lg cursor-pointer"
                  >

                    <Printer size={18} />

                    Print Invoice

                  </button>

                </div>

              </div>

            </div>

          </ModalFrame>
        )}

      </div>

      {/* ======================================== */}
      {/* INVOICE PREVIEW AND PRINT */}
      {/* ======================================== */}

      {printInvoice && (
        <div className="crm-popup fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4 print:static print:bg-white print:p-0">

          <div className="crm-wide bg-white rounded-xl w-full max-w-3xl p-8 max-h-[90vh] overflow-y-auto print:max-h-none print:overflow-visible print:max-w-none print:rounded-none print:p-0">

            {/* Preview Header */}

            <div className="flex justify-between items-center mb-8 print:hidden">

              <h2 className="text-xl font-semibold">
                Invoice Preview
              </h2>

              <button
                onClick={() =>
                  setPrintInvoice(null)
                }
                aria-label="Close"
              >
                <X size={24} />
              </button>

            </div>

            {/* Invoice Header */}

            <div className="bg-[#650ba3] text-white rounded-lg p-6 flex flex-wrap justify-between items-center gap-4">

              <div>

                <h1 className="text-3xl font-bold">
                  {organizationName}
                </h1>

                <p className="text-sm text-purple-200 mt-2">
                  Business Management System
                </p>

              </div>

              <div className="text-right">

                <h2 className="text-2xl font-bold">
                  INVOICE
                </h2>

                <p className="mt-2 text-purple-200">
                  {invoiceNumber(printInvoice._id)}
                </p>

              </div>

            </div>

            {/* Customer and Invoice Information */}

            <div className="grid grid-cols-2 gap-6 py-6">

              <div>

                <p className="text-purple-800 font-semibold mb-3">
                  Bill To
                </p>

                <p className="font-semibold text-gray-800">
                  {printInvoice.customer}
                </p>

                <p className="text-gray-600 mt-2">
                  {printInvoice.company}
                </p>

              </div>

              <div className="text-right text-sm space-y-2">

                <p>
                  Order ID:{" "}

                  <strong>
                    {orderNumber(printInvoice.orderId)}
                  </strong>
                </p>

                {getQuotationId(printInvoice) && (
                  <p>
                    Quotation ID:{" "}

                    {quotationNumber(
                      getQuotationId(printInvoice)
                    )}
                  </p>
                )}

                <p>
                  Invoice Date:{" "}
                  {printInvoice.date?.slice(0, 10)}
                </p>

                <p>
                  Due Date:{" "}
                  {printInvoice.dueDate?.slice(0, 10)}
                </p>

                <p>

                  Payment Status:{" "}

                  <StatusBadge
                    status={printInvoice.status}
                  />

                </p>

              </div>

            </div>

            {/* Product Table */}

            <div className="border border-gray-200 rounded-lg overflow-hidden">

              <table className="w-full text-sm border-collapse">

                <thead className="bg-purple-800 text-white">

                  <tr>

                    <th className="p-3 text-left">
                      Product
                    </th>

                    <th className="p-3 text-right">
                      Qty
                    </th>

                    <th className="p-3 text-right">
                      Price
                    </th>

                    <th className="p-3 text-right">
                      Amount
                    </th>

                  </tr>

                </thead>

                <tbody>

                  <tr className="border-b">

                    <td className="p-4">
                      {printInvoice.product}
                    </td>

                    <td className="p-4 text-right">
                      {printInvoice.quantity}
                    </td>

                    <td className="p-4 text-right">
                      {currency(printInvoice.price)}
                    </td>

                    <td className="p-4 text-right">
                      {currency(subtotal(printInvoice))}
                    </td>

                  </tr>

                </tbody>

              </table>

            </div>

            {/* Invoice Total */}

            <div className="ml-auto max-w-xs mt-6 space-y-3">

              <MoneyRow
                label="Subtotal"
                value={subtotal(printInvoice)}
              />

              <MoneyRow
                label={`GST (${printInvoice.gst}%)`}
                value={taxAmount(printInvoice)}
              />

              <div className="flex justify-between items-center bg-purple-800 text-white rounded-lg p-4">

                <span className="font-semibold">
                  Grand Total
                </span>

                <span className="font-bold text-lg">
                  {currency(totalAmount(printInvoice))}
                </span>

              </div>

            </div>

            {/* Return and Refund Summary */}

            {printInvoice.hasReturns && (
              <div className="mt-6 print:break-inside-avoid">

                <RefundSummary
                  invoice={printInvoice}
                />

                <p className="text-xs text-gray-500 mt-3">
                  The original invoice amount remains unchanged.
                  Return and refund details are shown separately
                  for transaction history.
                </p>

              </div>
            )}

            {/* Invoice Footer */}

            <div className="text-center border-t mt-6 pt-5">

              <p className="text-sm text-gray-500">
                Thank you for your business!
              </p>

              <p className="text-xs text-gray-400 mt-2">
                Computer-generated invoice by {organizationName}.
              </p>

            </div>

            {/* Print Buttons */}

            <div className="flex justify-end gap-3 mt-6 print:hidden">

              <button
                onClick={() =>
                  setPrintInvoice(null)
                }
                className="border px-5 py-2 rounded-lg cursor-pointer"
              >
                Close
              </button>

              <button
                onClick={() => window.print()}
                className="flex items-center gap-2 bg-[#700ba8] text-white px-5 py-2 rounded-lg cursor-pointer"
              >

                <Printer size={18} />

                Print Invoice

              </button>

            </div>

          </div>

        </div>
      )}

    </>
  );
}
