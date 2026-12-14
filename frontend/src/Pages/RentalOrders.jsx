import { useState, useEffect } from "react";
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
  Lock,
  ShieldCheck,
  Link2,
  RefreshCw,
  AlertCircle,
} from "lucide-react";

// API Configuration

const BASE_URL = (
  import.meta.env.VITE_API_URL ||
  "http://localhost:5000"
)
  .replace(/\/+$/, "")
  .replace(/\/api$/, "");

const API_URL = `${BASE_URL}/api/rental-orders`;

const getAuthConfig = () => ({
  headers: {
    Authorization: `Bearer ${
      sessionStorage.getItem("token") ||
      localStorage.getItem("token")
    }`,
  },
});

// Default Form

const emptyForm = {
  customer: "",
  company: "",
  product: "",
  startDate: "",
  endDate: "",
  rate: "",
  quantity: 1,
  status: "Pending",
  payment: "Unpaid",
};

// Protected Fields

const protectedFields = [
  "customer",
  "product",
  "quantity",
  "startDate",
  "endDate",
  "status",
];

const inputClass =
  "w-full border border-gray-300 rounded-lg p-3 outline-none focus:border-purple-700";

const lockedInputClass =
  "w-full border border-gray-200 bg-gray-100 text-gray-500 rounded-lg p-3 cursor-not-allowed";

const currency = (amount) =>
  `₹${Number(amount || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;

const formatDate = (date) =>
  date ? String(date).slice(0, 10) : "";

// Calculate Rental Duration

function calculateDays(start, end) {
  start = formatDate(start);
  end = formatDate(end);

  if (!start || !end || end < start) {
    return 0;
  }

  const days =
    Math.round(
      (new Date(end) - new Date(start)) /
        86400000
    ) + 1;

  return Number.isFinite(days) && days > 0
    ? days
    : 0;
}

// Calculate Rental Amount

function calculateAmount(order) {
  const amount =
    calculateDays(
      order.startDate,
      order.endDate
    ) *
    Number(order.rate) *
    Number(order.quantity);

  return Number.isFinite(amount)
    ? Math.round(amount * 100) / 100
    : 0;
}

export default function RentalOrders() {
  const { user } = useOutletContext() || {};

  const isAdmin = user?.role === "Admin";

  const [orders, setOrders] = useState([]);

  const [search, setSearch] = useState("");

  const [filter, setFilter] = useState("All");

  const [showModal, setShowModal] =
    useState(false);

  const [editingId, setEditingId] =
    useState(null);

  const [editingOrder, setEditingOrder] =
    useState(null);

  const [form, setForm] =
    useState({ ...emptyForm });

  const [loading, setLoading] =
    useState(true);

  const [saving, setSaving] =
    useState(false);

  const [deletingId, setDeletingId] =
    useState(null);

  const [error, setError] = useState("");

  const [message, setMessage] =
    useState("");

  // Check Movement Protection

  const isMovementLocked = Boolean(
    editingId &&
      (
        editingOrder?.hasMovement ||
        editingOrder?.protectedFieldsLocked
      )
  );

  const lockedFields =
    Array.isArray(editingOrder?.lockedFields) &&
    editingOrder.lockedFields.length > 0
      ? editingOrder.lockedFields
      : protectedFields;

  function isFieldLocked(field) {
    return (
      isMovementLocked &&
      lockedFields.includes(field)
    );
  }

  // Fetch Rental Orders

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
      setOrders([]);

      setError(
        err.response?.data?.message ||
        "Failed to fetch rental orders."
      );

    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchOrders();
  }, []);

  // Search and Filter

  const filteredOrders = orders.filter(
    (order) => {
      const rentalId =
        `RO-${order._id.slice(-6).toUpperCase()}`;

      const matchesSearch = [
        order._id,
        rentalId,
        order.customer,
        order.company,
        order.product,
      ].some((value) =>
        String(value || "")
          .toLowerCase()
          .includes(search.trim().toLowerCase())
      );

      return (
        matchesSearch &&
        (
          filter === "All" ||
          order.status === filter
        )
      );
    }
  );

  // Summary Calculations

  const totalValue = orders
    .filter(
      (order) => order.status !== "Cancelled"
    )
    .reduce(
      (total, order) =>
        total + calculateAmount(order),
      0
    );

  const activeRentals = orders.filter(
    (order) => order.status === "Active"
  ).length;

  const returnedRentals = orders.filter(
    (order) => order.status === "Returned"
  ).length;

  const linkedRentals = orders.filter(
    (order) => order.hasMovement
  ).length;

  // Open Create Modal

  function addOrder() {
    setForm({ ...emptyForm });
    setEditingId(null);
    setEditingOrder(null);
    setError("");
    setMessage("");
    setShowModal(true);
  }

  // Open Edit Modal

  function editOrder(order) {
    setForm({
      customer: order.customer || "",
      company: order.company || "",
      product: order.product || "",
      startDate: formatDate(order.startDate),
      endDate: formatDate(order.endDate),
      rate: order.rate,
      quantity: order.quantity,
      status: order.status,
      payment: order.payment,
    });

    setEditingId(order._id);
    setEditingOrder(order);
    setError("");
    setMessage("");
    setShowModal(true);
  }

  // Close Modal

  function closeModal() {
    if (saving) return;

    setShowModal(false);
    setEditingId(null);
    setEditingOrder(null);
    setForm({ ...emptyForm });
    setError("");
  }

  // Handle Form Changes

  function handleChange(field, value) {
    if (saving || isFieldLocked(field)) {
      return;
    }

    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  }

  // Delete Rental Order

  async function deleteOrder(order) {
    if (deletingId) return;

    setError("");
    setMessage("");

    if (
      order.hasMovement ||
      order.deleteLocked
    ) {
      setError(
        "This rental order cannot be deleted because a rental movement is linked to it."
      );

      return;
    }

    if (
      !window.confirm(
        "Delete this rental order?"
      )
    ) {
      return;
    }

    setDeletingId(order._id);

    try {
      const response = await axios.delete(
        `${API_URL}/${order._id}`,
        getAuthConfig()
      );

      setOrders((old) =>
        old.filter(
          (item) => item._id !== order._id
        )
      );

      setMessage(
        response.data.message ||
        "Rental order deleted successfully."
      );

    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Failed to delete rental order."
      );

    } finally {
      setDeletingId(null);
    }
  }

  // Create or Update Rental Order

  async function saveOrder(e) {
    e.preventDefault();

    if (saving) return;

    setError("");
    setMessage("");

    if (
      !form.customer.trim() ||
      !form.company.trim() ||
      !form.product.trim()
    ) {
      setError(
        "Customer, company and product are required."
      );

      return;
    }

    if (!form.startDate || !form.endDate) {
      setError(
        "Start date and end date are required."
      );

      return;
    }

    if (form.endDate < form.startDate) {
      setError(
        "End date cannot be before start date."
      );

      return;
    }

    const quantity = Number(form.quantity);
    const rate = Number(form.rate);

    if (
      !Number.isInteger(quantity) ||
      quantity < 1
    ) {
      setError(
        "Quantity must be a positive whole number."
      );

      return;
    }

    if (
      form.rate === "" ||
      !Number.isFinite(rate) ||
      rate < 0
    ) {
      setError(
        "Please enter a valid rental rate."
      );

      return;
    }

    setSaving(true);

    // Allowed Fields Only

    const newOrder = {
      customer: form.customer.trim(),
      company: form.company.trim(),
      product: form.product.trim(),
      startDate: form.startDate,
      endDate: form.endDate,
      rate,
      quantity,
      status: form.status,
      payment: form.payment,
    };

    // Do Not Send Locked Fields

    if (isMovementLocked) {
      lockedFields.forEach((field) => {
        delete newOrder[field];
      });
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

        setMessage(
          response.data.message ||
          "Rental order updated successfully."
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

        setMessage(
          response.data.message ||
          "Rental order created successfully."
        );
      }

      setShowModal(false);
      setForm({ ...emptyForm });
      setEditingId(null);
      setEditingOrder(null);

    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Failed to save rental order."
      );

    } finally {
      setSaving(false);
    }
  }

  // Status Colors

  const statusColors = {
    Pending: "bg-yellow-100 text-yellow-700",
    Active: "bg-blue-100 text-blue-700",
    Returned: "bg-green-100 text-green-700",
    Overdue: "bg-orange-100 text-orange-700",
    Cancelled: "bg-red-100 text-red-700",
    Paid: "bg-green-100 text-green-700",
    Unpaid: "bg-red-100 text-red-700",
    Partial: "bg-orange-100 text-orange-700",
  };

  return (
    <div className="flex min-h-screen bg-[#f4f5f9]">

      <Sidebar />

      <div className="flex-1 min-w-0">

        <Navbar />

        <main className="p-4 md:p-6">

          {/* Page Heading */}

          <div className="flex flex-wrap justify-between items-center gap-4 mb-6">

            <div>

              <h1 className="text-2xl font-semibold">
                Rental Orders
              </h1>

              <p className="text-sm text-gray-500 mt-2">
                Manage rental bookings, equipment and returns.
              </p>

              <p className="text-xs text-purple-700 mt-2 flex items-center gap-1">

                <ShieldCheck size={15} />

                {isAdmin
                  ? "Organization Rental Orders"
                  : "Your Rental Orders"}

              </p>

            </div>

            <button
              type="button"
              onClick={addOrder}
              disabled={loading}
              className="flex items-center gap-2 bg-[#700ba8] hover:bg-purple-800 text-white px-4 py-3 rounded-lg cursor-pointer disabled:opacity-50"
            >

              <Plus size={18} />

              Create Rental Order

            </button>

          </div>

          {/* Error Message */}

          {error && !showModal && (

            <div className="bg-red-50 border border-red-200 text-red-600 p-3 rounded-lg mb-5 flex items-center gap-2">

              <AlertCircle size={19} />

              {error}

            </div>

          )}

          {/* Success Message */}

          {message && !showModal && (

            <div className="bg-green-50 border border-green-200 text-green-700 p-3 rounded-lg mb-5">

              {message}

            </div>

          )}

          {/* Summary Cards */}

          <div className="grid grid-cols-2 xl:grid-cols-5 gap-4 mb-6">

            {[
              ["Total Rentals", orders.length],
              ["Active Rentals", activeRentals],
              ["Returned Rentals", returnedRentals],
              ["Linked Movements", linkedRentals],
              ["Total Rental Value", currency(totalValue)],
            ].map(([title, value]) => (

              <div
                key={title}
                className="bg-white border border-gray-200 rounded-xl p-5"
              >

                <p className="text-sm text-gray-500">
                  {title}
                </p>

                <h2 className="text-2xl font-semibold text-purple-800 mt-3">

                  {loading ? "..." : value}

                </h2>

              </div>

            ))}

          </div>

          {/* Protection Information */}

          {linkedRentals > 0 && (

            <div className="flex items-start gap-3 bg-purple-50 border border-purple-200 rounded-xl p-4 mb-6">

              <ShieldCheck
                size={23}
                className="text-purple-700 shrink-0"
              />

              <div>

                <h3 className="text-sm font-semibold text-purple-800">
                  Rental Movement Protection
                </h3>

                <p className="text-sm text-purple-700 mt-1">

                  Rental orders with linked movements
                  have protected booking details.
                  Company, rental rate and payment
                  status can still be updated.

                </p>

              </div>

            </div>

          )}

          {/* Rental Orders Table */}

          <div className="bg-white rounded-xl border border-gray-200">

            <div className="flex flex-wrap justify-between items-center gap-4 p-5">

              <h2 className="font-semibold">

                {isAdmin
                  ? "All Rental Orders"
                  : "My Rental Orders"}

              </h2>

              <div className="flex flex-wrap gap-3">

                {/* Search */}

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
                    placeholder="Search rentals..."
                    className="outline-none text-sm"
                  />

                </div>

                {/* Status Filter */}

                <select
                  value={filter}
                  onChange={(e) =>
                    setFilter(e.target.value)
                  }
                  className="border border-gray-300 rounded-lg px-3 py-2 text-sm"
                >

                  <option value="All">
                    All Status
                  </option>

                  <option>Pending</option>
                  <option>Active</option>
                  <option>Returned</option>
                  <option>Overdue</option>
                  <option>Cancelled</option>

                </select>

                {/* Refresh */}

                <button
                  type="button"
                  onClick={fetchOrders}
                  disabled={loading || Boolean(deletingId)}
                  title="Refresh Rental Orders"
                  className="border border-gray-300 rounded-lg px-3 py-2 text-purple-700 hover:bg-purple-50 cursor-pointer disabled:opacity-50"
                >

                  <RefreshCw
                    size={18}
                    className={
                      loading
                        ? "animate-spin"
                        : ""
                    }
                  />

                </button>

              </div>

            </div>

            <div className="overflow-x-auto">

              <table className="w-full text-sm text-left whitespace-nowrap">

                <thead className="bg-purple-50 text-gray-600">

                  <tr>

                    {[
                      "Rental ID",
                      "Customer",
                      "Product",
                      "Quantity",
                      "Start Date",
                      "End Date",
                      "Days",
                      "Total Amount",
                      "Status",
                      "Payment",
                      "Movement",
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
                        colSpan={12}
                        className="text-center p-10 text-purple-700"
                      >

                        Loading rental orders...

                      </td>

                    </tr>

                  ) : (

                    filteredOrders.map((order) => (

                      <tr
                        key={order._id}
                        className="border-b border-gray-100 hover:bg-gray-50"
                      >

                        {/* Rental ID */}

                        <td
                          className="px-4 py-4 text-purple-700 font-medium"
                          title={order._id}
                        >

                          RO-{order._id.slice(-6).toUpperCase()}

                        </td>

                        {/* Customer */}

                        <td className="px-4 py-4 font-medium">

                          {order.customer}

                          <p className="text-xs text-gray-400 mt-1">

                            {order.company}

                          </p>

                        </td>

                        {/* Product */}

                        <td className="px-4 py-4">

                          {order.product}

                        </td>

                        {/* Quantity */}

                        <td className="px-4 py-4">

                          {order.quantity}

                        </td>

                        {/* Start Date */}

                        <td className="px-4 py-4">

                          {formatDate(order.startDate)}

                        </td>

                        {/* End Date */}

                        <td className="px-4 py-4">

                          {formatDate(order.endDate)}

                        </td>

                        {/* Rental Duration */}

                        <td className="px-4 py-4">

                          {calculateDays(
                            order.startDate,
                            order.endDate
                          )}

                        </td>

                        {/* Rental Amount */}

                        <td className="px-4 py-4 font-medium">

                          {currency(
                            calculateAmount(order)
                          )}

                        </td>

                        {/* Rental Status */}

                        <td className="px-4 py-4">

                          <span
                            className={`px-3 py-1 rounded-full text-xs ${
                              statusColors[order.status] ||
                              "bg-gray-100 text-gray-600"
                            }`}
                          >

                            {order.status}

                          </span>

                        </td>

                        {/* Payment Status */}

                        <td className="px-4 py-4">

                          <span
                            className={`px-3 py-1 rounded-full text-xs ${
                              statusColors[order.payment] ||
                              "bg-gray-100 text-gray-600"
                            }`}
                          >

                            {order.payment}

                          </span>

                        </td>

                        {/* Linked Movement */}

                        <td className="px-4 py-4">

                          {order.hasMovement ? (

                            <div>

                              <span className="inline-flex items-center gap-1 bg-purple-100 text-purple-700 px-2.5 py-1 rounded-full text-xs font-medium">

                                <Link2 size={13} />

                                Linked

                              </span>

                              {order.movementStatus && (

                                <p className="text-xs text-gray-500 mt-1">

                                  {order.movementStatus}

                                </p>

                              )}

                            </div>

                          ) : (

                            <span className="text-xs text-gray-400">

                              Not Linked

                            </span>

                          )}

                        </td>

                        {/* Actions */}

                        <td className="px-4 py-4">

                          <div className="flex items-center gap-3">

                            {/* Edit */}

                            <button
                              type="button"
                              onClick={() =>
                                editOrder(order)
                              }
                              disabled={Boolean(deletingId)}
                              className="text-purple-700 hover:text-purple-900 cursor-pointer disabled:opacity-50"
                              title={
                                order.hasMovement
                                  ? "Edit Allowed Fields"
                                  : "Edit Rental"
                              }
                            >

                              <Pencil size={17} />

                            </button>

                            {/* Delete Protection */}

                            {order.hasMovement ||
                            order.deleteLocked ? (

                              <button
                                type="button"
                                disabled
                                className="text-gray-400 cursor-not-allowed"
                                title="Delete locked: Rental movement is linked"
                              >

                                <Lock size={17} />

                              </button>

                            ) : (

                              <button
                                type="button"
                                onClick={() =>
                                  deleteOrder(order)
                                }
                                disabled={Boolean(deletingId)}
                                className="text-red-500 hover:text-red-700 cursor-pointer disabled:opacity-50"
                                title="Delete Rental"
                              >

                                {deletingId === order._id ? (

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

                  {!loading &&
                    filteredOrders.length === 0 && (

                    <tr>

                      <td
                        colSpan={12}
                        className="text-center p-10 text-gray-400"
                      >

                        {error
                          ? "Unable to display rental orders."
                          : "No rental orders found."}

                      </td>

                    </tr>

                  )}

                </tbody>

              </table>

            </div>

            <div className="p-4 text-sm text-gray-500">

              Showing {filteredOrders.length} of{" "}
              {orders.length} rentals

            </div>

          </div>

        </main>

      </div>

      {/* Add / Edit Rental Modal */}

      {showModal && (

        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">

          <div className="bg-white rounded-xl w-full max-w-2xl p-6 max-h-[90vh] overflow-y-auto">

            {/* Modal Heading */}

            <div className="flex justify-between items-center mb-6">

              <div>

                <h2 className="text-xl font-semibold">

                  {editingId
                    ? "Edit Rental Order"
                    : "Create Rental Order"}

                </h2>

                {editingId && (

                  <p className="text-sm text-gray-500 mt-1">

                    RO-{editingId.slice(-6).toUpperCase()}

                  </p>

                )}

              </div>

              <button
                type="button"
                onClick={closeModal}
                disabled={saving}
                aria-label="Close"
                className="text-gray-500 hover:text-gray-800 cursor-pointer disabled:opacity-50"
              >

                <X size={22} />

              </button>

            </div>

            {/* Error Message */}

            {error && (

              <div className="bg-red-50 border border-red-200 text-red-600 p-3 rounded-lg mb-4 text-sm">

                {error}

              </div>

            )}

            {/* Linked Movement Warning */}

            {isMovementLocked && (

              <div className="bg-orange-50 border border-orange-200 rounded-xl p-4 mb-5">

                <div className="flex items-center gap-2 text-orange-800 font-semibold text-sm">

                  <Lock size={18} />

                  Rental Movement Linked

                </div>

                <p className="text-sm text-orange-700 mt-2">

                  Customer, product, quantity,
                  rental dates and rental status
                  are locked because a rental
                  movement is linked to this order.

                </p>

                <p className="text-sm text-orange-700 mt-2">

                  You can still update company,
                  rental rate and payment status.

                </p>

                {editingOrder?.movementStatus && (

                  <p className="text-xs font-medium text-orange-800 mt-3">

                    Movement Status:{" "}
                    {editingOrder.movementStatus}

                  </p>

                )}

              </div>

            )}

            {/* Rental Form */}

            <form
              onSubmit={saveOrder}
              className="space-y-4"
            >

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

                {[
                  ["customer", "Customer Name", "text"],
                  ["company", "Company Name", "text"],
                  ["product", "Product Name", "text"],
                  ["quantity", "Quantity", "number"],
                  ["startDate", "Start Date", "date"],
                  ["endDate", "End Date", "date"],
                  ["rate", "Daily Rental Rate (₹)", "number"],
                ].map(([key, label, type]) => {

                  const locked = isFieldLocked(key);

                  return (

                    <div key={key}>

                      <label className="flex items-center gap-2 text-sm font-medium mb-2">

                        {label}

                        {locked && (

                          <Lock
                            size={13}
                            className="text-gray-400"
                          />

                        )}

                      </label>

                      <input
                        type={type}
                        required={!locked}
                        disabled={saving || locked}
                        min={
                          key === "quantity"
                            ? 1
                            : key === "rate"
                            ? 0
                            : key === "endDate"
                            ? form.startDate
                            : undefined
                        }
                        step={
                          key === "rate"
                            ? "0.01"
                            : key === "quantity"
                            ? "1"
                            : undefined
                        }
                        value={form[key]}
                        onChange={(e) =>
                          handleChange(
                            key,
                            e.target.value
                          )
                        }
                        className={
                          locked
                            ? lockedInputClass
                            : inputClass
                        }
                      />

                    </div>

                  );
                })}

              </div>

              {/* Automatic Calculation */}

              <div className="bg-purple-50 rounded-lg p-4 space-y-3">

                <div className="flex justify-between">

                  <span className="text-sm text-gray-600">

                    Rental Duration

                  </span>

                  <span className="font-semibold">

                    {calculateDays(
                      form.startDate,
                      form.endDate
                    )} Days

                  </span>

                </div>

                <div className="flex justify-between">

                  <span className="text-sm text-gray-600">

                    Daily Rental Rate

                  </span>

                  <span className="font-medium">

                    {currency(form.rate)}

                  </span>

                </div>

                <div className="flex justify-between">

                  <span className="text-sm text-gray-600">

                    Quantity

                  </span>

                  <span className="font-medium">

                    {form.quantity || 0}

                  </span>

                </div>

                <div className="flex justify-between border-t border-purple-200 pt-3">

                  <span className="font-medium">

                    Total Rental Amount

                  </span>

                  <span className="text-xl font-bold text-purple-800">

                    {currency(
                      calculateAmount(form)
                    )}

                  </span>

                </div>

              </div>

              {/* Status and Payment */}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

                {/* Rental Status */}

                <div>

                  <label className="flex items-center gap-2 text-sm font-medium mb-2">

                    Rental Status

                    {isFieldLocked("status") && (

                      <Lock
                        size={13}
                        className="text-gray-400"
                      />

                    )}

                  </label>

                  <select
                    value={form.status}
                    disabled={
                      saving ||
                      isFieldLocked("status")
                    }
                    onChange={(e) =>
                      handleChange(
                        "status",
                        e.target.value
                      )
                    }
                    className={
                      isFieldLocked("status")
                        ? lockedInputClass
                        : inputClass
                    }
                  >

                    <option>Pending</option>
                    <option>Active</option>
                    <option>Returned</option>
                    <option>Overdue</option>
                    <option>Cancelled</option>

                  </select>

                  {isFieldLocked("status") && (

                    <p className="text-xs text-purple-700 mt-2">

                      Status is managed through
                      Rental Movement.

                    </p>

                  )}

                </div>

                {/* Payment Status */}

                <div>

                  <label className="block text-sm font-medium mb-2">

                    Payment Status

                  </label>

                  <select
                    value={form.payment}
                    disabled={saving}
                    onChange={(e) =>
                      handleChange(
                        "payment",
                        e.target.value
                      )
                    }
                    className={inputClass}
                  >

                    <option>Unpaid</option>
                    <option>Partial</option>
                    <option>Paid</option>

                  </select>

                </div>

              </div>

              {/* Modal Footer */}

              <div className="flex justify-end gap-3 pt-4">

                <button
                  type="button"
                  disabled={saving}
                  onClick={closeModal}
                  className="border border-gray-300 px-5 py-2.5 rounded-lg cursor-pointer disabled:opacity-50"
                >

                  Cancel

                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="bg-[#700ba8] hover:bg-purple-800 text-white px-5 py-2.5 rounded-lg cursor-pointer disabled:opacity-50"
                >

                  {saving
                    ? "Saving..."
                    : editingId
                    ? "Update Rental"
                    : "Save Rental"}

                </button>

              </div>

            </form>

          </div>

        </div>

      )}

    </div>
  );
}