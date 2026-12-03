
import { useState, useEffect } from "react";
import axios from "axios";
import { useNavigate, useLocation } from "react-router-dom";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";

import {
  Plus,
  Search,
  Pencil,
  Trash2,
  X,
  Link2,
} from "lucide-react";

const API_URL = `${import.meta.env.VITE_API_URL}/api/sales-orders`;

const getAuthConfig = () => ({
  headers: {
    Authorization: `Bearer ${
      localStorage.getItem("token") ||
      sessionStorage.getItem("token")
    }`,
  },
});

const emptyForm = {
  leadId: null,
  customer: "",
  company: "",
  product: "",
  quantity: 1,
  price: "",
  date: "",
  status: "Pending",
  payment: "Unpaid",
};

const currency = (amount) =>
  `₹${Number(amount).toLocaleString("en-IN")}`;

const getToday = () => {
  const date = new Date();

  return `${date.getFullYear()}-${String(
    date.getMonth() + 1
  ).padStart(2, "0")}-${String(
    date.getDate()
  ).padStart(2, "0")}`;
};

export default function SalesOrders() {
  const navigate = useNavigate();
  const location = useLocation();

  const [orders, setOrders] = useState([]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [sourceLead, setSourceLead] = useState(null);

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

      setOrders(response.data.orders);
    } catch (err) {
      handleError(err, "Failed to fetch sales orders.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchOrders();
  }, []);

  // Receive Lead Data from Leads Page
  useEffect(() => {
    const lead = location.state?.convertLead;

    if (!lead?._id) {
      return;
    }

    setSourceLead(lead);

    setForm({
      ...emptyForm,
      leadId: lead._id,
      customer: lead.name,
      company: lead.company,
      quantity: 1,
      price: lead.value ?? "",
      date: getToday(),
    });

    setEditingId(null);
    setError("");
    setSuccess("");
    setShowModal(true);

    // Clear navigation state
    navigate(location.pathname, {
      replace: true,
      state: null,
    });
  }, [location.state, location.pathname, navigate]);

  // Search and Filter
  const filteredOrders = orders.filter((order) => {
    const matchesSearch = [
      order._id,
      `SO-${order._id.slice(-6)}`,
      order.leadId,
      order.leadId
        ? `LD-${order.leadId.slice(-6)}`
        : "",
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

  // Completed Order Value
  const totalRevenue = orders
    .filter((order) => order.status === "Completed")
    .reduce(
      (total, order) =>
        total + order.quantity * order.price,
      0
    );

  // Open Create Order Modal
  function addOrder() {
    setForm({
      ...emptyForm,
      date: getToday(),
    });

    setSourceLead(null);
    setEditingId(null);
    setError("");
    setSuccess("");
    setShowModal(true);
  }

  // Open Edit Order Modal
  function editOrder(order) {
    setForm({
      leadId: order.leadId || null,
      customer: order.customer,
      company: order.company,
      product: order.product,
      quantity: order.quantity,
      price: order.price,
      date: order.date,
      status: order.status,
      payment: order.payment,
    });

    setSourceLead(null);
    setEditingId(order._id);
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
    setForm({ ...emptyForm });
    setError("");
  }

  // Delete Order
  async function deleteOrder(id) {
    if (!window.confirm("Delete this sales order?")) {
      return;
    }

    setError("");
    setSuccess("");

    try {
      await axios.delete(
        `${API_URL}/${id}`,
        getAuthConfig()
      );

      setOrders((old) =>
        old.filter((order) => order._id !== id)
      );

      setSuccess("Sales order deleted successfully.");
    } catch (err) {
      handleError(err, "Failed to delete sales order.");
    }
  }

  // Create or Update Order
  async function saveOrder(e) {
    e.preventDefault();

    setSaving(true);
    setError("");
    setSuccess("");

    const newOrder = {
      ...form,
      quantity: Number(form.quantity),
      price: Number(form.price),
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

        setSuccess("Sales order updated successfully.");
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
          form.leadId
            ? "Lead converted into sales order successfully!"
            : "Sales order created successfully."
        );
      }

      setShowModal(false);
      setEditingId(null);
      setSourceLead(null);
      setForm({ ...emptyForm });
    } catch (err) {
      handleError(err, "Failed to save sales order.");
    } finally {
      setSaving(false);
    }
  }

  const statusColors = {
    Pending: "bg-yellow-100 text-yellow-700",
    Processing: "bg-blue-100 text-blue-700",
    Completed: "bg-green-100 text-green-700",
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
                Sales Orders
              </h1>

              <p className="text-sm text-gray-500 mt-2">
                Create, manage and track all your sales orders.
              </p>
            </div>

            <button
              onClick={addOrder}
              disabled={loading}
              className="flex items-center gap-2 bg-[#700ba8] text-white px-4 py-3 rounded-lg cursor-pointer disabled:opacity-50"
            >
              <Plus size={18} />
              Create Order
            </button>

          </div>

          {/* Error Message */}

          {error && !showModal && (
            <div className="bg-red-50 border border-red-200 text-red-600 p-3 rounded-lg mb-5">
              {error}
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

          {/* Summary Cards */}

          <div className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-6">

            {[
              ["Total Orders", orders.length],
              [
                "Pending Orders",
                orders.filter(
                  (o) => o.status === "Pending"
                ).length,
              ],
              [
                "Completed Orders",
                orders.filter(
                  (o) => o.status === "Completed"
                ).length,
              ],
              [
                "Completed Order Value",
                currency(totalRevenue),
              ],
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

          {/* Sales Orders Table */}

          <div className="bg-white rounded-xl border border-gray-200">

            <div className="flex flex-wrap justify-between items-center gap-4 p-5">

              <h2 className="font-semibold">
                All Sales Orders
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
                    placeholder="Search orders..."
                    className="outline-none text-sm"
                  />

                </div>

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
                  <option>Processing</option>
                  <option>Completed</option>
                  <option>Cancelled</option>
                </select>

              </div>

            </div>

            <div className="overflow-x-auto">

              <table className="w-full text-sm text-left whitespace-nowrap">

                <thead className="bg-purple-50 text-gray-600">

                  <tr>

                    {[
                      "Order ID",
                      "Source Lead",
                      "Customer",
                      "Company",
                      "Product",
                      "Quantity",
                      "Total Amount",
                      "Order Date",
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
                        Loading sales orders...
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
                          SO-{order._id.slice(-6).toUpperCase()}
                        </td>

                        <td className="px-4 py-4">

                          {order.leadId ? (

                            <span className="inline-flex items-center gap-1 bg-purple-100 text-purple-700 px-2 py-1 rounded-md text-xs">

                              <Link2 size={13} />

                              LD-{order.leadId
                                .slice(-6)
                                .toUpperCase()}

                            </span>

                          ) : (

                            <span className="text-xs text-gray-400">
                              Manual Order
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

                        <td className="px-4 py-4 font-medium">
                          {currency(
                            order.quantity * order.price
                          )}
                        </td>

                        <td className="px-4 py-4">
                          {order.date}
                        </td>

                        <td className="px-4 py-4">

                          <span
                            className={`px-3 py-1 rounded-full text-xs ${statusColors[order.status]}`}
                          >
                            {order.status}
                          </span>

                        </td>

                        <td className="px-4 py-4">

                          <span
                            className={`px-3 py-1 rounded-full text-xs ${statusColors[order.payment]}`}
                          >
                            {order.payment}
                          </span>

                        </td>

                        <td className="px-4 py-4">

                          <div className="flex gap-3">

                            <button
                              onClick={() =>
                                editOrder(order)
                              }
                              className="text-purple-700 cursor-pointer"
                              title="Edit Order"
                            >
                              <Pencil size={17} />
                            </button>

                            <button
                              onClick={() =>
                                deleteOrder(order._id)
                              }
                              className="text-red-500 cursor-pointer"
                              title="Delete Order"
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
                    filteredOrders.length === 0 && (

                    <tr>

                      <td
                        colSpan={11}
                        className="text-center p-10 text-gray-400"
                      >
                        No orders found.
                      </td>

                    </tr>

                  )}

                </tbody>

              </table>

            </div>

            <div className="p-4 text-sm text-gray-500">
              Showing {filteredOrders.length} of{" "}
              {orders.length} orders
            </div>

          </div>

        </main>

      </div>

      {/* Create / Edit Order Modal */}

      {showModal && (

        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">

          <div className="bg-white rounded-xl w-full max-w-xl p-6 max-h-[90vh] overflow-y-auto">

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

            {error && (

              <div className="bg-red-50 border border-red-200 text-red-600 p-3 rounded-lg mb-4 text-sm">
                {error}
              </div>

            )}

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
                  ["price", "Unit Price (₹)", "number"],
                  ["date", "Order Date", "date"],
                ].map(([key, label, type]) => (

                  <div key={key}>

                    <label className="block text-sm font-medium mb-2">
                      {label}
                    </label>

                    <input
                      type={type}
                      min={
                        key === "quantity"
                          ? 1
                          : key === "price"
                            ? 0
                            : undefined
                      }
                      step={
                        key === "price"
                          ? "0.01"
                          : key === "quantity"
                            ? "1"
                            : undefined
                      }
                      required
                      readOnly={
                        Boolean(sourceLead) &&
                        (key === "customer" ||
                          key === "company")
                      }
                      value={form[key]}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          [key]: e.target.value,
                        })
                      }
                      className={`w-full border border-gray-300 rounded-lg p-3 outline-none focus:border-purple-700 ${
                        sourceLead &&
                        (key === "customer" ||
                          key === "company")
                          ? "bg-gray-100 text-gray-500"
                          : ""
                      }`}
                    />

                  </div>

                ))}

              </div>

              {/* Automatic Total Calculation */}

              <div className="bg-purple-50 rounded-lg p-4 flex justify-between items-center">

                <span className="text-purple-700 font-medium">
                  Total Amount
                </span>

                <span className="text-xl font-bold text-purple-800">
                  {currency(
                    Number(form.quantity) *
                    Number(form.price)
                  )}
                </span>

              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

                <div>

                  <label className="block text-sm font-medium mb-2">
                    Order Status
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
                    <option>Pending</option>
                    <option>Processing</option>
                    <option>Completed</option>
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
                      setForm({
                        ...form,
                        payment: e.target.value,
                      })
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
                  onClick={closeModal}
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
                      ? "Update Order"
                      : sourceLead
                        ? "Convert & Save Order"
                        : "Save Order"}
                </button>

              </div>

            </form>

          </div>

        </div>

      )}

    </div>
  );
}
