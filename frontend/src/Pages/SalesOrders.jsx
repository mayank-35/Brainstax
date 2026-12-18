import { PageFooter, FilterBar } from "../components/WorkspaceUI";
import ModalFrame from "../components/ModalFrame";
import OrderInsights from "../components/OrderInsights";
import "../workspace.css";
import {CustomerPicker} from "./Companies";
import ProductCatalog from "../components/ProductCatalog";
import useSalesPricing from "../components/useSalesPricing";
import { useState, useEffect, useEffectEvent } from "react";
import axios from "axios";
import {
  useNavigate,
  useLocation,
  useOutletContext,
} from "react-router-dom";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";

import {
  Plus,
  Search,
  Pencil,
  Trash2,
  X,
  Link2,
  Eye,
  CheckCircle,
  XCircle,
  RotateCcw,
  History,
  Lock,
} from "lucide-react";

const BASE_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:5000"
)
  .replace(/\/+$/, "")
  .replace(/\/api$/, "");

const API_URL = `${BASE_URL}/api/sales-orders`;

const getAuthConfig = () => ({
  headers: {
    Authorization: `Bearer ${
      sessionStorage.getItem("token") ||
      localStorage.getItem("token")
    }`,
  },
});

const GST_RATES = [0, 5, 12, 18, 28, 40];

const emptyForm = {
  items: [{product:"",quantity:1,price:""}],freight:0,
  leadId: null,
  customer: "",
  company: "",
  product: "",
  quantity: 1,
  price: "",
  gst: 0,
  date: "",
  status: "Pending",
  payment: "Unpaid",
};

const currency = (amount) =>
  `₹${Number(amount || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;

const getToday = () => {
  const date = new Date();

  return `${date.getFullYear()}-${String(
    date.getMonth() + 1
  ).padStart(2, "0")}-${String(
    date.getDate()
  ).padStart(2, "0")}`;
};

const getApprovalStatus = (order) =>
  order.approvalStatus || "Pending Approval";

const getTotal = (order) => {
  if (order.items?.length) return order.totalAmount;
  const subtotal =
    Number(order.quantity || 0) *
    Number(order.price || 0);

  const gstAmount =
    (subtotal * Number(order.gst || 0)) / 100;

  return subtotal + gstAmount;
};

const formatDateTime = (date) => {
  if (!date) return "-";
  return new Date(date).toLocaleString("en-IN");
};

const statusColors = {
  Pending: "bg-yellow-100 text-yellow-700",
  Processing: "bg-blue-100 text-blue-700",
  Completed: "bg-green-100 text-green-700",
  Cancelled: "bg-red-100 text-red-700",
  Paid: "bg-green-100 text-green-700",
  Unpaid: "bg-red-100 text-red-700",
  Partial: "bg-orange-100 text-orange-700",
  "Pending Approval": "bg-yellow-100 text-yellow-700",
  Approved: "bg-green-100 text-green-700",
  Rejected: "bg-red-100 text-red-700",
};

export default function SalesOrders() {
  const navigate = useNavigate();
  const location = useLocation();

  // Role Based Access

  const { user } = useOutletContext() || {};

  const isAdmin = user?.role === "Admin";

  const [orders, setOrders] = useState([]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");

  const [approvalFilter, setApprovalFilter] =
    useState("All");

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editingOrder, setEditingOrder] = useState(null);

  const [form, setForm] = useState({ ...emptyForm });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [sourceLead, setSourceLead] = useState(null);

  // Approval States

  const [approvalLoading, setApprovalLoading] =
    useState(null);

  const [rejectOrder, setRejectOrder] = useState(null);

  const [rejectionReason, setRejectionReason] =
    useState("");

  const [rejectionError, setRejectionError] =
    useState("");

  const [historyOrder, setHistoryOrder] =
    useState(null);

  // Handle API Errors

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

  // Fetch Sales Orders

  async function fetchOrders() {
    setLoading(true);
    setError("");

    try {
      const response = await axios.get(
        API_URL,
        getAuthConfig()
      );

      setOrders(response.data.orders || []);
    } catch (err) {
      handleError(err, "Failed to fetch sales orders.");
    } finally {
      setLoading(false);
    }
  }

  const loadInitial = useEffectEvent(fetchOrders);
  useEffect(() => {
    const timer = setTimeout(() => loadInitial(),0);
    return () => clearTimeout(timer);
  }, []);

  // Receive Lead Data

  useEffect(() => {
    const lead = location.state?.convertLead;

    if (!lead?._id) return;

    const timer = setTimeout(() => {
    setSourceLead(lead);

    setForm({
      ...emptyForm,
      items:[{product:"",quantity:1,price:lead.value ?? ""}],
      leadId: lead._id,
      customer: lead.name,
      company: lead.company,
      quantity: 1,
      price: lead.value ?? "",
      date: getToday(),
    });

    setEditingId(null);
    setEditingOrder(null);

    setError("");
    setSuccess("");
    setShowModal(true);

    navigate(location.pathname, {
      replace: true,
      state: null,
    });
    },0);
    return () => clearTimeout(timer);
  }, [location.state, location.pathname, navigate]);

  // View Order Details

  function viewOrder(id) {
    navigate(`/sales-orders/${id}`);
  }

  // Search and Filters

  const filteredOrders = orders.filter((order) => {
    const leadId = order.leadId
      ? String(order.leadId._id || order.leadId)
      : "";

    const quotationId = order.quotationId
      ? String(
          order.quotationId._id || order.quotationId
        )
      : "";

    const matchesSearch = [
      order._id,
      `SO-${order._id.slice(-6)}`,
      leadId,
      leadId ? `LD-${leadId.slice(-6)}` : "",
      quotationId,
      quotationId
        ? `QT-${quotationId.slice(-6)}`
        : "",
      order.customer,
      order.company,
      order.product,
      getApprovalStatus(order),
    ].some((value) =>
      String(value || "")
        .toLowerCase()
        .includes(search.toLowerCase())
    );

    const matchesStatus =
      filter === "All" || order.status === filter;

    const matchesApproval =
      approvalFilter === "All" ||
      getApprovalStatus(order) === approvalFilter;

    return (
      matchesSearch &&
      matchesStatus &&
      matchesApproval
    );
  });

  // Summary Calculations

  const pendingApprovalCount = orders.filter(
    (order) =>
      getApprovalStatus(order) === "Pending Approval"
  ).length;

  const approvedCount = orders.filter(
    (order) => getApprovalStatus(order) === "Approved"
  ).length;

  const rejectedCount = orders.filter(
    (order) => getApprovalStatus(order) === "Rejected"
  ).length;

  const completedCount = orders.filter(
    (order) => order.status === "Completed"
  ).length;

  const totalRevenue = orders
    .filter((order) => order.status === "Completed")
    .reduce(
      (total, order) => total + getTotal(order),
      0
    );

  // Order Restrictions

  const isApproved =
    editingOrder &&
    getApprovalStatus(editingOrder) === "Approved";

  const protectedOrder = Boolean(
    editingOrder &&
      (
        isApproved ||
        editingOrder.quotationId ||
        editingOrder.invoiceId ||
        editingOrder.billingId
      )
  );

  const canChangeApproval = (order) =>
    order.status === "Pending" &&
    order.payment === "Unpaid" &&
    !order.invoiceId &&
    !order.billingId;

  const canDeleteOrder = (order) =>
    getApprovalStatus(order) !== "Approved" &&
    order.payment === "Unpaid" &&
    !["Processing", "Completed"].includes(
      order.status
    ) &&
    !order.quotationId &&
    !order.invoiceId &&
    !order.billingId;

  function isFieldLocked(key) {
    const protectedFields = [
      "customer",
      "company",
      "product",
      "quantity",
      "price",
      "gst",
    ];

    if (
      protectedOrder &&
      protectedFields.includes(key)
    ) {
      return true;
    }

    if (
      (sourceLead || form.customerId || editingOrder?.leadId) &&
      ["customer", "company"].includes(key)
    ) {
      return true;
    }

    return false;
  }

  // Add Order

  function addOrder() {
    setForm({
      ...emptyForm,
      date: getToday(),
    });

    setSourceLead(null);
    setEditingId(null);
    setEditingOrder(null);

    setError("");
    setSuccess("");
    setShowModal(true);
  }

  // Edit Order

  function editOrder(order) {
    setForm({
      items:order.items,freight:order.freight || 0,freightGST:order.freightGST,
      customerId:order.customerId,
      leadId: order.leadId?._id || order.leadId || null,
      customer: order.customer || "",
      company: order.company || "",
      product: order.product || "",
      quantity: order.quantity,
      price: order.price,
      gst: order.gst ?? 0,
      date: order.date
        ? String(order.date).slice(0, 10)
        : getToday(),
      status: order.status,
      payment: order.payment,
    });

    setSourceLead(null);
    setEditingId(order._id);
    setEditingOrder(order);

    setError("");
    setSuccess("");
    setShowModal(true);
  }

  // Close Modal

  function closeModal() {
    if (saving) return;

    setShowModal(false);
    setSourceLead(null);
    setEditingId(null);
    setEditingOrder(null);
    setForm({ ...emptyForm });
    setError("");
  }

  // Update Approval Status

  async function updateApproval(
    order,
    approvalStatus,
    reason = ""
  ) {
    if (!order || approvalLoading) return false;

    // Only Admin can approve or reject

    if (
      ["Approved", "Rejected"].includes(
        approvalStatus
      ) &&
      !isAdmin
    ) {
      setSuccess("");

      setError(
        "Only administrators can approve or reject sales orders."
      );

      return false;
    }

    setApprovalLoading(order._id);

    setError("");
    setSuccess("");
    setRejectionError("");

    try {
      const response = await axios.patch(
        `${API_URL}/${order._id}/approval`,
        {
          approvalStatus,
          reason,
        },
        getAuthConfig()
      );

      setOrders((old) =>
        old.map((item) =>
          item._id === order._id
            ? response.data.order
            : item
        )
      );

      setHistoryOrder((old) =>
        old?._id === order._id
          ? response.data.order
          : old
      );

      setSuccess(
        response.data.message ||
          "Approval status updated successfully."
      );

      return true;
    } catch (err) {
      if (
        approvalStatus === "Rejected" &&
        err.response?.status !== 401
      ) {
        setRejectionError(
          err.response?.data?.message ||
            "Failed to reject sales order."
        );
      } else {
        handleError(
          err,
          "Failed to update approval status."
        );
      }

      return false;
    } finally {
      setApprovalLoading(null);
    }
  }

  // Approve Order - Admin Only

  async function approveOrder(order) {
    if (!isAdmin) {
      setError(
        "Only administrators can approve sales orders."
      );
      return;
    }

    if (
      !window.confirm(
        "Approve this sales order? Customer, product, quantity, price and GST will be locked after approval."
      )
    ) {
      return;
    }

    await updateApproval(order, "Approved");
  }

  // Open Rejection Modal - Admin Only

  function openRejectModal(order) {
    if (!isAdmin) {
      setError(
        "Only administrators can reject sales orders."
      );
      return;
    }

    setRejectOrder(order);

    setRejectionReason("");
    setRejectionError("");

    setError("");
    setSuccess("");
  }

  // Reject Order - Admin Only

  async function submitRejection(e) {
    e.preventDefault();

    if (!isAdmin || !rejectOrder) return;

    if (!rejectionReason.trim()) {
      setRejectionError(
        "Please enter a rejection reason."
      );
      return;
    }

    const updated = await updateApproval(
      rejectOrder,
      "Rejected",
      rejectionReason.trim()
    );

    if (updated) {
      setRejectOrder(null);
      setRejectionReason("");
      setRejectionError("");
    }
  }

  // Resubmit Order - Admin and Employee

  async function resubmitOrder(order) {
    if (
      !window.confirm(
        "Resubmit this sales order for approval?"
      )
    ) {
      return;
    }

    await updateApproval(
      order,
      "Pending Approval"
    );
  }

  // Delete Order

  async function deleteOrder(order) {
    if (!canDeleteOrder(order)) {
      setError("This sales order cannot be deleted.");
      return;
    }

    if (
      !window.confirm("Delete this sales order?")
    ) {
      return;
    }

    setError("");
    setSuccess("");

    try {
      await axios.delete(
        `${API_URL}/${order._id}`,
        getAuthConfig()
      );

      setOrders((old) =>
        old.filter(
          (item) => item._id !== order._id
        )
      );

      setSuccess(
        "Sales order deleted successfully."
      );
    } catch (err) {
      handleError(
        err,
        "Failed to delete sales order."
      );
    }
  }

  // Create or Update Order

  async function saveOrder(e) {
    e.preventDefault();

    if (saving) return;

    if (!isFieldLocked("gst") && !GST_RATES.includes(Number(form.gst))) {
      setSuccess("");
      setError("Please select a valid GST rate.");
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    const newOrder = {
      ...form,
      quantity: Number(form.quantity),
      price: Number(form.price),
      gst: Number(form.gst || 0),
    };

    if (protectedOrder) {
      delete newOrder.items;
      delete newOrder.freight;
      delete newOrder.freightGST;
    } else if (newOrder.items && !pricing?.lines) {
      setError(pricing?.error || "Wait for pricing to finish");
      setSaving(false);
      return;
    }
    // Prevent Protected Field Updates

    if (editingId) {
      [
        "customer",
        "company",
        "product",
        "quantity",
        "price",
        "gst",
      ].forEach((key) => {
        if (isFieldLocked(key)) {
          delete newOrder[key];
        }
      });

      delete newOrder.leadId;
    }

    // New Orders Always Require Approval

    if (!editingId) {
      newOrder.status = "Pending";
      newOrder.payment = "Unpaid";
    }

    try {
      if (editingId) {
        const response = await axios.put(
          `${API_URL}/${editingId}`,
          newOrder,
          getAuthConfig()
        );

        setOrders((old) =>
          old.map((order) =>
            order._id === editingId
              ? response.data.order
              : order
          )
        );

        setSuccess(
          "Sales order updated successfully."
        );
      } else {
        const response = await axios.post(
          API_URL,
          newOrder,
          getAuthConfig()
        );

        setOrders((old) => [
          response.data.order,
          ...old,
        ]);

        setSuccess(
          response.data.message ||
            "Sales order created and submitted for approval."
        );
      }

      setShowModal(false);
      setEditingId(null);
      setEditingOrder(null);
      setSourceLead(null);

      setForm({ ...emptyForm });
    } catch (err) {
      handleError(
        err,
        "Failed to save sales order."
      );
    } finally {
      setSaving(false);
    }
  }

  // Form Calculations

  // A blank unit price is an unfinished row. Zero is a valid price.
  const readyForPreview = form.items?.length > 0 &&
    form.items.every(item => item.price != null && item.price !== "" && Number(item.quantity) > 0);
  const pricing = useSalesPricing(form, showModal && readyForPreview && !protectedOrder, BASE_URL, getAuthConfig);
  const changeLine = (index,change) => setForm(prev=>({...prev,items:prev.items.map((p,i)=>i===index?{...p,...change}:p)}));
  const subtotal =
    Number(form.quantity || 0) *
    Number(form.price || 0);

  const gstAmount =
    (subtotal * Number(form.gst || 0)) / 100;

  const grandTotal = subtotal + gstAmount;

  return (
    <div className="flex min-h-screen bg-[#f4f5f9]">
      <Sidebar />

      <div className="crm-surface flex-1 min-w-0">
        <Navbar />

        <main className="crm-page p-6">

          {/* Page Heading */}

          <div className="flex flex-wrap justify-between items-center gap-4 mb-6">
            <div>
              <h1 className="text-2xl font-semibold">
                Sales Orders
              </h1>

              <p className="sr-only">{isAdmin ? "Organization sales orders" : "My sales orders"}</p>
            </div>

            <button
              onClick={addOrder}
              disabled={loading}
              className="flex items-center gap-2 bg-[#700ba8] text-white px-4 py-2 rounded-lg cursor-pointer disabled:opacity-50"
            >
              <Plus size={18} />
              Create Order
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

          {/* Success Message */}

          {success && (
            <div className="flex justify-between items-center bg-green-50 border border-green-200 text-green-700 p-3 rounded-lg mb-5">
              {success}

              <button onClick={() => setSuccess("")}>
                <X size={18} />
              </button>
            </div>
          )}

          {/* Sales Orders Table */}

          <div>
            <FilterBar count={[search.trim(), filter !== "All", approvalFilter !== "All"].filter(Boolean).length}
              reset={() => { setSearch(""); setFilter("All"); setApprovalFilter("All"); }}>
              <label className="flex items-center gap-2">
                <Search size={15} />
                <input aria-label="Search sales orders" value={search} onChange={e => setSearch(e.target.value)}
                  placeholder="Search orders..." className="w-44 bg-transparent px-1" />
              </label>
                {/* Order Status Filter */}

                <select
                  aria-label="Order status" value={filter}
                  onChange={(e) =>
                    setFilter(e.target.value)
                  }
                  className="border border-gray-300 rounded-lg px-3 py-2 text-sm"
                >
                  <option value="All">
                    All Order Status
                  </option>

                  <option>Pending</option>
                  <option>Processing</option>
                  <option>Completed</option>
                  <option>Cancelled</option>
                </select>

                {/* Approval Filter */}

                <select
                  aria-label="Approval status" value={approvalFilter}
                  onChange={(e) =>
                    setApprovalFilter(e.target.value)
                  }
                  className="extra-filter border border-gray-300 rounded-lg px-3 py-2 text-sm"
                >
                  <option value="All">
                    All Approval Status
                  </option>

                  <option>Pending Approval</option>
                  <option>Approved</option>
                  <option>Rejected</option>
                </select>
            </FilterBar>

            <div className="crm-table directory-table">
              <table className="w-full text-sm text-left whitespace-nowrap">
                <thead className="bg-purple-50 text-gray-600">
                  <tr>
                    {[
                      "Order ID",
                      "Source Lead",
                      "Quotation",
                      "Customer",
                      "Company",
                      "Product",
                      "Quantity",
                      "GST",
                      "Total Amount",
                      "Order Date",
                      "Approval Status",
                      "Order Status",
                      "Payment",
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
                        colSpan={14}
                        className="text-center p-10 text-purple-700"
                      >
                        Loading sales orders...
                      </td>
                    </tr>
                  ) : (
                    filteredOrders.map((order) => {
                      const approval =
                        getApprovalStatus(order);

                      const isUpdating =
                        approvalLoading === order._id;

                      return (
                        <tr
                          key={order._id}
                          className="border-b border-gray-100 hover:bg-gray-50"
                        >

                          {/* Order ID */}

                          <td className="px-4 py-4">
                            <button
                              onClick={() =>
                                viewOrder(order._id)
                              }
                              className="text-purple-700 font-medium hover:underline cursor-pointer"
                            >
                              SO-{order._id
                                .slice(-6)
                                .toUpperCase()}
                            </button>
                          </td>

                          {/* Source Lead */}

                          <td className="px-4 py-4">
                            {order.leadId ? (
                              <span className="inline-flex items-center gap-1 bg-purple-100 text-purple-700 px-2 py-1 rounded-md text-xs">
                                <Link2 size={13} />

                                LD-{String(
                                  order.leadId._id ||
                                    order.leadId
                                )
                                  .slice(-6)
                                  .toUpperCase()}
                              </span>
                            ) : (
                              <span className="text-xs text-gray-400">
                                Manual Order
                              </span>
                            )}
                          </td>

                          {/* Linked Quotation */}

                          <td className="px-4 py-4">
                            {order.quotationId ? (
                              <button
                                onClick={() =>
                                  navigate(
                                    `/quotations/${
                                      order.quotationId._id ||
                                      order.quotationId
                                    }`
                                  )
                                }
                                className="inline-flex items-center gap-1 bg-purple-100 text-purple-700 px-2 py-1 rounded-md text-xs hover:bg-purple-200 cursor-pointer"
                              >
                                <Link2 size={13} />

                                QT-{String(
                                  order.quotationId._id ||
                                    order.quotationId
                                )
                                  .slice(-6)
                                  .toUpperCase()}
                              </button>
                            ) : (
                              <span className="text-xs text-gray-400">
                                No Quotation
                              </span>
                            )}
                          </td>

                          <td className="px-4 py-4 font-medium">
                            {order.customer}
                          </td>

                          <td className="px-4 py-4">
                            {order.company}
                          </td>

                          <td className="px-4 py-4">
                            {order.product}
                          </td>

                          <td className="px-4 py-4">
                            {order.quantity}
                          </td>

                          <td className="px-4 py-4">
                            {order.gst ?? 0}%
                          </td>

                          <td className="px-4 py-4 font-medium">
                            {currency(getTotal(order))}
                          </td>

                          <td className="px-4 py-4">
                            {String(
                              order.date || "-"
                            ).slice(0, 10)}
                          </td>

                          {/* Approval Status */}

                          <td className="px-4 py-4">
                            <span
                              className={`px-3 py-1 rounded-full text-xs font-medium ${
                                statusColors[approval] || ""
                              }`}
                            >
                              {approval}
                            </span>

                            {approval === "Rejected" &&
                              order.rejectionReason && (
                                <p
                                  title={order.rejectionReason}
                                  className="text-xs text-red-500 mt-2 max-w-[160px] truncate"
                                >
                                  {order.rejectionReason}
                                </p>
                              )}
                          </td>

                          {/* Order Status */}

                          <td className="px-4 py-4">
                            <span
                              className={`px-3 py-1 rounded-full text-xs ${
                                statusColors[order.status] || ""
                              }`}
                            >
                              {order.status}
                            </span>
                          </td>

                          {/* Payment Status */}

                          <td className="px-4 py-4">
                            <span
                              className={`px-3 py-1 rounded-full text-xs ${
                                statusColors[order.payment] || ""
                              }`}
                            >
                              {order.payment}
                            </span>
                          </td>

                          {/* Action Buttons */}

                          <td className="px-4 py-4">
                            <div className="flex items-center gap-3">

                              {/* View Details */}

                              <button
                                onClick={() =>
                                  viewOrder(order._id)
                                }
                                className="text-purple-700 hover:text-purple-900 cursor-pointer"
                                title="View Details"
                                aria-label="View Details"
                              >
                                <Eye size={18} />
                              </button>

                              {/* Edit Order */}

                              <button
                                onClick={() =>
                                  editOrder(order)
                                }
                                className="text-purple-700 cursor-pointer"
                                title="Edit Order"
                                aria-label="Edit Order"
                              >
                                <Pencil size={17} />
                              </button>

                              {/* Approve - Admin Only */}

                              {isAdmin &&
                                approval === "Pending Approval" &&
                                canChangeApproval(order) && (
                                  <button
                                    disabled={Boolean(
                                      approvalLoading
                                    )}
                                    onClick={() =>
                                      approveOrder(order)
                                    }
                                    className="text-green-600 hover:text-green-800 cursor-pointer disabled:opacity-40"
                                    title="Approve Order"
                                    aria-label="Approve Order"
                                  >
                                    <CheckCircle size={19} />
                                  </button>
                                )}

                              {/* Reject - Admin Only */}

                              {isAdmin &&
                                approval === "Pending Approval" &&
                                canChangeApproval(order) && (
                                  <button
                                    disabled={Boolean(
                                      approvalLoading
                                    )}
                                    onClick={() =>
                                      openRejectModal(order)
                                    }
                                    className="text-red-600 hover:text-red-800 cursor-pointer disabled:opacity-40"
                                    title="Reject Order"
                                    aria-label="Reject Order"
                                  >
                                    <XCircle size={19} />
                                  </button>
                                )}

                              {/* Employee Pending Approval */}

                              {!isAdmin &&
                                approval === "Pending Approval" && (
                                  <span className="text-xs text-amber-600">
                                    Awaiting Approval
                                  </span>
                                )}

                              {/* Resubmit - Admin and Employee */}

                              {approval === "Rejected" &&
                                canChangeApproval(order) && (
                                  <button
                                    disabled={Boolean(
                                      approvalLoading
                                    )}
                                    onClick={() =>
                                      resubmitOrder(order)
                                    }
                                    className="text-blue-600 hover:text-blue-800 cursor-pointer disabled:opacity-40"
                                    title="Resubmit for Approval"
                                    aria-label="Resubmit for Approval"
                                  >
                                    <RotateCcw size={18} />
                                  </button>
                                )}

                              {/* Approval History */}

                              <button
                                onClick={() =>
                                  setHistoryOrder(order)
                                }
                                className="text-gray-600 hover:text-purple-700 cursor-pointer"
                                title="Approval History"
                                aria-label="Approval History"
                              >
                                <History size={18} />
                              </button>

                              {/* Delete Order */}

                              {canDeleteOrder(order) ? (
                                <button
                                  disabled={isUpdating}
                                  onClick={() =>
                                    deleteOrder(order)
                                  }
                                  className="text-red-500 cursor-pointer disabled:opacity-40"
                                  title="Delete Order"
                                  aria-label="Delete Order"
                                >
                                  <Trash2 size={17} />
                                </button>
                              ) : (
                                <span
                                  className="text-gray-400"
                                  title="Protected order cannot be deleted"
                                >
                                  <Lock size={16} />
                                </span>
                              )}
                            </div>

                            {isUpdating && (
                              <p className="text-xs text-purple-600 mt-2">
                                Updating...
                              </p>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}

                  {!loading &&
                    filteredOrders.length === 0 && (
                      <tr>
                        <td
                          colSpan={14}
                          className="text-center p-10 text-gray-400"
                        >
                          No orders found.
                        </td>
                      </tr>
                    )}
                </tbody>
              </table>
            </div>

            <div className="pt-1 text-right text-xs text-gray-500">
              Showing {filteredOrders.length} of{" "}
              {orders.length} orders
            </div>
          </div>
          {/* Summary Cards */}

          <div className="order-totals grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3 mt-3">
            {[
              [
                "Total Orders",
                orders.length,
                "text-purple-800",
              ],
              [
                "Pending Approval",
                pendingApprovalCount,
                "text-yellow-600",
              ],
              [
                "Approved Orders",
                approvedCount,
                "text-green-600",
              ],
              [
                "Rejected Orders",
                rejectedCount,
                "text-red-600",
              ],
              [
                "Completed Orders",
                completedCount,
                "text-blue-600",
              ],
              [
                "Completed Order Value",
                currency(totalRevenue),
                "text-purple-800",
              ],
            ].map(([title, value, color]) => (
              <div
                key={title}
                className="bg-white border border-gray-200 rounded-xl p-4"
              >
                <p className="text-sm text-gray-500">
                  {title}
                </p>

                <h2
                  className={`text-lg font-semibold mt-2 ${color}`}
                >
                  {loading ? "..." : value}
                </h2>
              </div>
            ))}
          </div>
          <OrderInsights orders={filteredOrders} />
        </main>
        <PageFooter />
      </div>

      {/* Create / Edit Order Modal */}

      {showModal && (
        <ModalFrame label="Sales order" onDismiss={closeModal} busy={saving} wide>
          <div className="bg-white rounded-xl w-full max-w-2xl p-5 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-semibold">
                {editingId
                  ? "Edit Sales Order"
                  : sourceLead
                    ? "Convert Lead to Sales Order"
                    : "Create Sales Order"}
              </h2>

              <button
                disabled={saving}
                onClick={closeModal}
                aria-label="Close"
              >
                <X size={22} />
              </button>
            </div>

            {/* Approval Information */}

            {editingOrder ? (
              <div className="flex justify-between items-center bg-gray-50 border border-gray-200 rounded-lg p-4 mb-5">
                <span className="text-sm font-medium">
                  Approval Status
                </span>

                <span
                  className={`px-3 py-1 rounded-full text-xs font-medium ${
                    statusColors[
                      getApprovalStatus(editingOrder)
                    ]
                  }`}
                >
                  {getApprovalStatus(editingOrder)}
                </span>
              </div>
            ) : (
              <div className="bg-yellow-50 border border-yellow-200 text-yellow-700 text-sm rounded-lg p-4 mb-5">
                New sales orders will automatically be
                submitted for approval.
              </div>
            )}

            {/* Protected Order Notice */}

            {protectedOrder && (
              <div className="flex items-start gap-2 bg-blue-50 border border-blue-200 text-blue-700 text-sm rounded-lg p-4 mb-5">
                <Lock
                  size={18}
                  className="shrink-0"
                />

                <p>
                  This order is protected. Customer,
                  company, product, quantity, price and
                  GST cannot be modified.
                </p>
              </div>
            )}

            {/* Rejection Reason */}

            {editingOrder?.approvalStatus ===
              "Rejected" && (
                <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg p-4 mb-5">
                  <p className="font-semibold">
                    Rejection Reason
                  </p>

                  <p className="mt-1">
                    {editingOrder.rejectionReason || "-"}
                  </p>

                  <p className="mt-2 text-xs">
                    Make the required corrections and
                    resubmit the order for approval.
                  </p>
                </div>
              )}

            {/* Linked Lead Information */}

            {sourceLead && (
              <div className="bg-purple-50 border border-purple-200 rounded-lg p-4 mb-5">
                <div className="flex items-center gap-2 text-purple-700 font-semibold text-sm">
                  <Link2 size={18} />
                  Converting Won Lead
                </div>

                <div className="grid grid-cols-2 gap-3 mt-3 text-sm">
                  <div>
                    <p className="text-gray-500 text-xs">
                      Lead ID
                    </p>

                    <p className="font-medium mt-1">
                      LD-{sourceLead._id
                        .slice(-6)
                        .toUpperCase()}
                    </p>
                  </div>

                  <div>
                    <p className="text-gray-500 text-xs">
                      Original Lead Value
                    </p>

                    <p className="font-medium mt-1">
                      {currency(sourceLead.value)}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Error */}

            {error && (
              <div className="bg-red-50 border border-red-200 text-red-600 p-3 rounded-lg mb-4 text-sm">
                {error}
              </div>
            )}

            <form
              onSubmit={saveOrder}
              className="space-y-4"
            >
              {!editingId && !form.leadId && <CustomerPicker value={form.customerId}
                onSelect={c=>setForm({...form,customerId:c?._id,customer:c?.name||"",company:c?.company||""})}/>}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[
                  ["customer", "Customer Name", "text"],
                  ["company", "Company Name", "text"],
                  ["product", "Product Name", "text"],
                  ["quantity", "Quantity", "number"],
                  ["price", "Unit Price (₹)", "number"],
                  ["gst", "GST (%)", "select"],
                  ["date", "Order Date", "date"],
                  ].filter(([key])=>!form.items || !["product","quantity","price"].includes(key)).map(([key, label, type]) => (
                  <div key={key}>
                    <label className="flex items-center gap-2 text-sm font-medium mb-2">
                      {label}

                      {isFieldLocked(key) && (
                        <Lock
                          size={13}
                          className="text-gray-400"
                        />
                      )}
                    </label>

                    {key === "gst" ? (
                      <select
                        required
                        disabled={isFieldLocked(key) || saving}
                        value={form.gst}
                        onChange={(e) =>
                          setForm((old) => ({ ...old, gst: Number(e.target.value) }))
                        }
                        className={`w-full border border-gray-300 rounded-lg p-3 outline-none focus:border-purple-700 ${
                          isFieldLocked(key) ? "bg-gray-100 text-gray-500 cursor-not-allowed" : ""
                        }`}
                      >
                        {!GST_RATES.includes(Number(form.gst)) && (
                          <option value={form.gst} disabled>{form.gst}% (Existing rate)</option>
                        )}
                        {GST_RATES.map((rate) => (
                          <option key={rate} value={rate}>{rate}%</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type={type}
                        min={
                          key === "quantity"
                            ? 1
                            : ["price", "gst"].includes(key)
                              ? 0
                              : undefined
                        }
                        max={
                          key === "gst"
                            ? 100
                            : undefined
                        }
                        step={
                          ["price", "gst"].includes(key)
                            ? "0.01"
                            : key === "quantity"
                              ? "1"
                              : undefined
                        }
                        required
                        readOnly={isFieldLocked(key)}
                        value={form[key]}
                        onChange={(e) =>
                          setForm((old) => ({
                            ...old,
                            [key]: e.target.value,
                          }))
                        }
                        className={`w-full border border-gray-300 rounded-lg p-3 outline-none focus:border-purple-700 ${
                          isFieldLocked(key)
                            ? "bg-gray-100 text-gray-500 cursor-not-allowed"
                            : ""
                        }`}
                      />
                    )}
                  </div>
                ))}
              </div>

                {form.items && <section className="space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold text-purple-700">Order products</h3>
                    {!protectedOrder && form.items.length<100 && <ProductCatalog auth={getAuthConfig} api={BASE_URL+"/api/products"} pick={p=>{
                      const line = {product:p.name,sku:p.sku,productId:p._id,price:p.sellingPrice,quantity:1,taxRate:p.gst};
                      const index=form.items.findIndex(i=>!i.product);
                      if(index<0)setForm({...form,items:[...form.items,line]}); else changeLine(index,line);
                    }}/>}
                  </div>
                  <fieldset disabled={protectedOrder || saving} className="space-y-3">
                    {form.items.map((line,i)=><div key={i} className="grid grid-cols-2 items-end gap-2 border-b border-gray-200 pb-3 sm:grid-cols-5 [&_input]:w-full [&_input]:rounded [&_input]:border [&_input]:border-gray-200 [&_input]:p-2">
                      <label className="col-span-2">Product {line.sku} {line.taxRate!=null && " · GST "+line.taxRate+"%"}
                        <input required value={line.product} readOnly={!!line.productId} onChange={e=>changeLine(i,{product:e.target.value})}/></label>
                      <label>Quantity<input required min="1" type="number" value={line.quantity} onChange={e=>changeLine(i,{quantity:e.target.value})}/></label>
                      <label>Unit price<input required min="0" step="0.01" type="number" value={line.price} onChange={e=>changeLine(i,{price:e.target.value})}/></label>
                      <label>Discount <select value={line.discountType || "percent"} onChange={e=>changeLine(i,{discountType:e.target.value})}><option value="percent">%</option><option value="fixed">₹</option></select>
                        <input type="number" step="0.01" min="0" required value={line.discount??0} onChange={e=>changeLine(i,{discount:e.target.value})}/></label>
                      {!protectedOrder && <button type="button" className="text-red-600" onClick={()=>setForm({...form,items:form.items.length===1?[{product:"",price:"",quantity:1}]:form.items.filter((_,k)=>i!==k)})}>Remove</button>}
                    </div>)}
                    {!protectedOrder && <button type="button" className="text-purple-700" disabled={form.items.length>=100} onClick={()=>setForm({...form,items:[...form.items,{product:"",quantity:1,price:""}]})}>+ Add Product</button>}
                    <label className="block">Freight <input type="number" className="rounded border border-gray-200 p-2" min="0" step="0.01" required value={form.freight} onChange={e=>setForm({...form,freight:e.target.value})}/></label>
                  </fieldset>
                  {pricing?.error && !protectedOrder && <p className="text-red-600">{pricing.error}</p>}
                </section>}
              {/* Amount Calculation */}

              <div className="bg-purple-50 rounded-lg p-4 space-y-3">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600">
                    Subtotal
                  </span>

                  <span className="font-medium">
                      {currency(form.items ? protectedOrder ? editingOrder.subtotal : pricing?.subtotal : subtotal)}
                  </span>
                </div>

                <div className="flex justify-between text-sm">
                  <span className="text-gray-600">
                      GST
                  </span>

                  <span className="font-medium">
                      {currency(form.items ? protectedOrder ? editingOrder.gstAmount : pricing?.gstAmount : gstAmount)}
                  </span>
                </div>

                <div className="border-t border-purple-200 pt-3 flex justify-between items-center">
                  <span className="text-purple-700 font-medium">
                    Grand Total
                  </span>

                  <span className="text-xl font-bold text-purple-800">
                      {currency(form.items ? protectedOrder ? editingOrder.totalAmount : pricing?.totalAmount : grandTotal)}
                  </span>
                </div>
              </div>

              {/* Order and Payment Status */}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-2">
                    Order Status
                  </label>

                  <select
                    value={form.status}
                    disabled={!editingId}
                    onChange={(e) =>
                      setForm((old) => ({
                        ...old,
                        status: e.target.value,
                      }))
                    }
                    className="w-full border border-gray-300 rounded-lg p-3 disabled:bg-gray-100"
                  >
                    <option>Pending</option>

                    <option disabled={!isApproved}>
                      Processing
                    </option>

                    <option disabled={!isApproved}>
                      Completed
                    </option>

                      {form.status==="Cancelled" && <option disabled>Cancelled</option>}
                  </select>

                  {!isApproved && (
                    <p className="text-xs text-gray-500 mt-2">
                      Approval required before processing.
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium mb-2">
                    Payment Status
                  </label>

                  <select
                    value={form.payment}
                    disabled={
                        !isApproved || Boolean(form.items) ||
                      Boolean(
                        editingOrder?.invoiceId ||
                        editingOrder?.billingId
                      )
                    }
                    onChange={(e) =>
                      setForm((old) => ({
                        ...old,
                        payment: e.target.value,
                      }))
                    }
                    className="w-full border border-gray-300 rounded-lg p-3 disabled:bg-gray-100"
                  >
                    <option>Unpaid</option>
                    <option>Partial</option>
                    <option>Paid</option>
                  </select>

                  {!isApproved && (
                    <p className="text-xs text-gray-500 mt-2">
                      Approval required before payment.
                    </p>
                  )}
                </div>
              </div>

              {/* Modal Buttons */}

              <div className="flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  disabled={saving}
                  onClick={closeModal}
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
                      ? "Update Order"
                      : "Submit for Approval"}
                </button>
              </div>
            </form>
          </div>
        </ModalFrame>
      )}

      {/* Reject Order Modal - Admin Only */}

      {isAdmin && rejectOrder && (
        <ModalFrame label="Reject sales order" onDismiss={() => { setRejectOrder(null); setRejectionReason(""); setRejectionError(""); }} busy={Boolean(approvalLoading)}>
          <div className="bg-white rounded-xl w-full max-w-md p-6">
            <div className="flex justify-between items-center mb-5">
              <h2 className="text-xl font-semibold text-red-600">
                Reject Sales Order
              </h2>

              <button
                disabled={Boolean(approvalLoading)}
                onClick={() => {
                  setRejectOrder(null);
                  setRejectionReason("");
                  setRejectionError("");
                }}
                aria-label="Close"
              >
                <X size={22} />
              </button>
            </div>

            <div className="bg-gray-50 rounded-lg p-4 mb-5 text-sm">
              <p>
                <strong>Order ID:</strong>{" "}
                SO-{rejectOrder._id
                  .slice(-6)
                  .toUpperCase()}
              </p>

              <p className="mt-2">
                <strong>Customer:</strong>{" "}
                {rejectOrder.customer}
              </p>

              <p className="mt-2">
                <strong>Amount:</strong>{" "}
                {currency(getTotal(rejectOrder))}
              </p>
            </div>

            {rejectionError && (
              <div className="bg-red-50 border border-red-200 text-red-600 p-3 rounded-lg mb-4 text-sm">
                {rejectionError}
              </div>
            )}

            <form onSubmit={submitRejection}>
              <label className="block text-sm font-medium mb-2">
                Rejection Reason *
              </label>

              <textarea
                required
                rows={4}
                value={rejectionReason}
                onChange={(e) =>
                  setRejectionReason(e.target.value)
                }
                placeholder="Enter the reason for rejecting this order..."
                className="w-full border border-gray-300 rounded-lg p-3 outline-none focus:border-red-500 resize-none"
              />

              <div className="flex justify-end gap-3 mt-5">
                <button
                  type="button"
                  disabled={Boolean(approvalLoading)}
                  onClick={() => {
                    setRejectOrder(null);
                    setRejectionReason("");
                    setRejectionError("");
                  }}
                  className="border border-gray-300 px-4 py-2 rounded-lg"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={Boolean(approvalLoading)}
                  className="bg-red-600 text-white px-4 py-2 rounded-lg disabled:opacity-50"
                >
                  {approvalLoading
                    ? "Rejecting..."
                    : "Reject Order"}
                </button>
              </div>
            </form>
          </div>
        </ModalFrame>
      )}

      {/* Approval History Modal */}

      {historyOrder && (
        <ModalFrame label="Order history" onDismiss={() => setHistoryOrder(null)}>
          <div className="bg-white rounded-xl w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-5">
              <div>
                <h2 className="text-xl font-semibold">
                  Approval History
                </h2>

                <p className="text-sm text-gray-500 mt-1">
                  SO-{historyOrder._id
                    .slice(-6)
                    .toUpperCase()}
                </p>
              </div>

              <button
                onClick={() =>
                  setHistoryOrder(null)
                }
                aria-label="Close"
              >
                <X size={22} />
              </button>
            </div>

            <div className="bg-gray-50 rounded-lg p-4 mb-5">
              <div className="flex justify-between items-center">
                <span className="text-sm font-medium">
                  Current Approval Status
                </span>

                <span
                  className={`px-3 py-1 rounded-full text-xs ${
                    statusColors[
                      getApprovalStatus(historyOrder)
                    ]
                  }`}
                >
                  {getApprovalStatus(historyOrder)}
                </span>
              </div>
            </div>

            {historyOrder.approvalHistory?.length ? (
              <div className="space-y-4">
                {[...historyOrder.approvalHistory]
                  .reverse()
                  .map((item, index) => (
                    <div
                      key={item._id || index}
                      className="relative border-l-2 border-purple-200 pl-5 pb-3"
                    >
                      <div className="absolute -left-[7px] top-2 w-3 h-3 bg-purple-600 rounded-full" />

                      <div className="border border-gray-200 rounded-lg p-4">
                        <div className="flex flex-wrap justify-between items-center gap-2">
                          <span
                            className={`px-3 py-1 rounded-full text-xs font-medium ${
                              statusColors[item.action] || ""
                            }`}
                          >
                            {item.action}
                          </span>

                          <span className="text-xs text-gray-500">
                            {formatDateTime(item.date)}
                          </span>
                        </div>

                        <p className="text-sm text-gray-700 mt-3">
                          {item.reason ||
                            "No reason provided"}
                        </p>

                        {item.performedBy && (
                          <p className="text-xs text-gray-400 mt-2 break-all">
                            Performed By:{" "}
                            {item.performedBy.name ||
                              item.performedBy.email ||
                              String(
                                item.performedBy._id ||
                                  item.performedBy
                              )}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
              </div>
            ) : (
              <div className="text-center py-8 text-gray-400 text-sm">
                No approval history available.
              </div>
            )}

            <div className="flex justify-end mt-5">
              <button
                onClick={() =>
                  setHistoryOrder(null)
                }
                className="bg-[#700ba8] text-white px-5 py-2 rounded-lg"
              >
                Close
              </button>
            </div>
          </div>
        </ModalFrame>
      )}
    </div>
  );
}
