
import { useState, useEffect } from "react";
import axios from "axios";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";
import { Plus, Search, Pencil, Trash2, X } from "lucide-react";

const API_URL = `${import.meta.env.VITE_API_URL}/api/rental-orders`;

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
  product: "",
  startDate: "",
  endDate: "",
  rate: "",
  quantity: 1,
  status: "Pending",
  payment: "Unpaid",
};

const currency = (amount) =>
  `₹${Number(amount).toLocaleString("en-IN")}`;

const formatDate = (date) =>
  date ? String(date).slice(0, 10) : "";

function calculateDays(start, end) {
  start = formatDate(start);
  end = formatDate(end);

  if (!start || !end || end < start) return 0;

  return (
    Math.round(
      (new Date(end) - new Date(start)) / 86400000
    ) + 1
  );
}

function calculateAmount(order) {
  return (
    calculateDays(order.startDate, order.endDate) *
    Number(order.rate) *
    Number(order.quantity)
  );
}

export default function RentalOrders() {
  const [orders, setOrders] = useState([]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Fetch rental orders from MongoDB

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

  const filteredOrders = orders.filter((order) => {
    const matchesSearch = [
      order._id,
      order.customer,
      order.company,
      order.product,
    ].some((value) =>
      String(value || "")
        .toLowerCase()
        .includes(search.toLowerCase())
    );

    return (
      matchesSearch &&
      (filter === "All" || order.status === filter)
    );
  });

  const totalValue = orders
    .filter((order) => order.status !== "Cancelled")
    .reduce(
      (total, order) => total + calculateAmount(order),
      0
    );

  function addOrder() {
    setForm({ ...emptyForm });
    setEditingId(null);
    setError("");
    setShowModal(true);
  }

  function editOrder(order) {
    setForm({
      customer: order.customer,
      company: order.company,
      product: order.product,
      startDate: formatDate(order.startDate),
      endDate: formatDate(order.endDate),
      rate: order.rate,
      quantity: order.quantity,
      status: order.status,
      payment: order.payment,
    });

    setEditingId(order._id);
    setError("");
    setShowModal(true);
  }

  // Delete rental order

  async function deleteOrder(id) {
    if (!window.confirm("Delete this rental order?")) {
      return;
    }

    setError("");

    try {
      await axios.delete(
        `${API_URL}/${id}`,
        getAuthConfig()
      );

      setOrders((old) =>
        old.filter((order) => order._id !== id)
      );
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Failed to delete rental order."
      );
    }
  }

  // Create or update rental order

  async function saveOrder(e) {
    e.preventDefault();

    if (form.endDate < form.startDate) {
      setError("End date cannot be before start date.");
      return;
    }

    setSaving(true);
    setError("");

    const newOrder = {
      ...form,
      rate: Number(form.rate),
      quantity: Number(form.quantity),
    };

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
      }

      setShowModal(false);
      setForm({ ...emptyForm });
      setEditingId(null);
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Failed to save rental order."
      );
    } finally {
      setSaving(false);
    }
  }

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

        <main className="p-6">

          {/* Page Heading */}

          <div className="flex flex-wrap justify-between items-center gap-4 mb-6">

            <div>
              <h1 className="text-2xl font-semibold">
                Rental Orders
              </h1>

              <p className="text-sm text-gray-500 mt-2">
                Manage rental bookings, equipment and returns.
              </p>
            </div>

            <button
              onClick={addOrder}
              className="flex items-center gap-2 bg-[#700ba8] text-white px-4 py-3 rounded-lg cursor-pointer"
            >
              <Plus size={18} />
              Create Rental Order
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

            {[
              ["Total Rentals", orders.length],
              [
                "Active Rentals",
                orders.filter(o => o.status === "Active").length,
              ],
              [
                "Returned Rentals",
                orders.filter(o => o.status === "Returned").length,
              ],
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

          {/* Rental Orders Table */}

          <div className="bg-white rounded-xl border border-gray-200">

            <div className="flex flex-wrap justify-between items-center gap-4 p-5">

              <h2 className="font-semibold">
                All Rental Orders
              </h2>

              <div className="flex flex-wrap gap-3">

                <div className="flex items-center gap-2 border border-gray-300 rounded-lg px-3 py-2">

                  <Search size={18} className="text-gray-400" />

                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search rentals..."
                    className="outline-none text-sm"
                  />

                </div>

                <select
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  className="border border-gray-300 rounded-lg px-3 py-2 text-sm"
                >
                  <option value="All">All Status</option>
                  <option>Pending</option>
                  <option>Active</option>
                  <option>Returned</option>
                  <option>Overdue</option>
                  <option>Cancelled</option>
                </select>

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
                        colSpan={11}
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

                        <td
                          className="px-4 py-4 text-purple-700"
                          title={order._id}
                        >
                          RO-{order._id.slice(-6).toUpperCase()}
                        </td>

                        <td className="px-4 py-4 font-medium">
                          {order.customer}

                          <p className="text-xs text-gray-400 mt-1">
                            {order.company}
                          </p>
                        </td>

                        <td className="px-4 py-4">
                          {order.product}
                        </td>

                        <td className="px-4 py-4">
                          {order.quantity}
                        </td>

                        <td className="px-4 py-4">
                          {formatDate(order.startDate)}
                        </td>

                        <td className="px-4 py-4">
                          {formatDate(order.endDate)}
                        </td>

                        <td className="px-4 py-4">
                          {calculateDays(
                            order.startDate,
                            order.endDate
                          )}
                        </td>

                        <td className="px-4 py-4 font-medium">
                          {currency(calculateAmount(order))}
                        </td>

                        <td className="px-4 py-4">
                          <span className={`px-3 py-1 rounded-full text-xs ${statusColors[order.status]}`}>
                            {order.status}
                          </span>
                        </td>

                        <td className="px-4 py-4">
                          <span className={`px-3 py-1 rounded-full text-xs ${statusColors[order.payment]}`}>
                            {order.payment}
                          </span>
                        </td>

                        <td className="px-4 py-4">

                          <div className="flex gap-3">

                            <button
                              onClick={() => editOrder(order)}
                              className="text-purple-700 cursor-pointer"
                              title="Edit Rental"
                            >
                              <Pencil size={17} />
                            </button>

                            <button
                              onClick={() => deleteOrder(order._id)}
                              className="text-red-500 cursor-pointer"
                              title="Delete Rental"
                            >
                              <Trash2 size={17} />
                            </button>

                          </div>

                        </td>

                      </tr>

                    ))

                  )}

                  {!loading && !error && filteredOrders.length === 0 && (
                    <tr>
                      <td
                        colSpan={11}
                        className="text-center p-10 text-gray-400"
                      >
                        No rental orders found.
                      </td>
                    </tr>
                  )}

                </tbody>

              </table>

            </div>

            <div className="p-4 text-sm text-gray-500">
              Showing {filteredOrders.length} of {orders.length} rentals
            </div>

          </div>

        </main>

      </div>

      {/* Add / Edit Rental Modal */}

      {showModal && (

        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">

          <div className="bg-white rounded-xl w-full max-w-xl p-6 max-h-[90vh] overflow-y-auto">

            <div className="flex justify-between items-center mb-6">

              <h2 className="text-xl font-semibold">
                {editingId
                  ? "Edit Rental Order"
                  : "Create Rental Order"}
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
              <div className="bg-red-50 border border-red-200 text-red-600 p-3 rounded-lg mb-4">
                {error}
              </div>
            )}

            <form onSubmit={saveOrder} className="space-y-4">

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

                {[
                  ["customer", "Customer Name", "text"],
                  ["company", "Company Name", "text"],
                  ["product", "Product Name", "text"],
                  ["quantity", "Quantity", "number"],
                  ["startDate", "Start Date", "date"],
                  ["endDate", "End Date", "date"],
                  ["rate", "Daily Rental Rate (₹)", "number"],
                ].map(([key, label, type]) => (

                  <div key={key}>

                    <label className="block text-sm font-medium mb-2">
                      {label}
                    </label>

                    <input
                      type={type}
                      required
                      min={
                        key === "quantity"
                          ? 1
                          : key === "rate"
                          ? 0
                          : key === "endDate"
                          ? form.startDate
                          : undefined
                      }
                      step={key === "rate" ? "0.01" : undefined}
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

              {/* Automatic Calculation */}

              <div className="bg-purple-50 rounded-lg p-4 space-y-3">

                <div className="flex justify-between">

                  <span>Rental Duration</span>

                  <span className="font-semibold">
                    {calculateDays(
                      form.startDate,
                      form.endDate
                    )} Days
                  </span>

                </div>

                <div className="flex justify-between">

                  <span>Total Rental Amount</span>

                  <span className="text-xl font-bold text-purple-800">
                    {currency(calculateAmount(form))}
                  </span>

                </div>

              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

                <div>

                  <label className="block text-sm font-medium mb-2">
                    Rental Status
                  </label>

                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm({ ...form, status: e.target.value })
                    }
                    className="w-full border border-gray-300 rounded-lg p-3"
                  >
                    <option>Pending</option>
                    <option>Active</option>
                    <option>Returned</option>
                    <option>Overdue</option>
                    <option>Cancelled</option>
                  </select>

                </div>

                <div>

                  <label className="block text-sm font-medium mb-2">
                    Payment Status
                  </label>

                  <select
                    value={form.payment}
                    onChange={(e) =>
                      setForm({ ...form, payment: e.target.value })
                    }
                    className="w-full border border-gray-300 rounded-lg p-3"
                  >
                    <option>Unpaid</option>
                    <option>Partial</option>
                    <option>Paid</option>
                  </select>

                </div>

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
