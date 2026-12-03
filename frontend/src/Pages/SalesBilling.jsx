
import { useState, useEffect } from "react";
import axios from "axios";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";

import {
  Plus, Search, Pencil, Trash2, X,
  Receipt, Wallet, Clock, IndianRupee, Printer,
} from "lucide-react";

const API_URL = `${import.meta.env.VITE_API_URL}/api/sales-billing`;
const ORDERS_URL = `${import.meta.env.VITE_API_URL}/api/sales-orders`;

const getAuthConfig = () => ({
  headers: {
    Authorization: `Bearer ${
      localStorage.getItem("token") ||
      sessionStorage.getItem("token")
    }`,
  },
});

const emptyForm = {
  orderId: "",
  customer: "",
  company: "",
  product: "",
  quantity: 1,
  price: "",
  gst: 18,
  date: "",
  dueDate: "",
  status: "Unpaid",
};

const currency = (amount) =>
  Number(amount).toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
  });

const invoiceNumber = (id) =>
  `INV-${String(id).slice(-6).toUpperCase()}`;

const orderNumber = (id) =>
  `SO-${String(id).slice(-6).toUpperCase()}`;

function subtotal(invoice) {
  return Math.round(
    Number(invoice.quantity) * Number(invoice.price) * 100
  ) / 100;
}

function taxAmount(invoice) {
  return Math.round(
    subtotal(invoice) * Number(invoice.gst)
  ) / 100;
}

function totalAmount(invoice) {
  return subtotal(invoice) + taxAmount(invoice);
}

const statusColors = {
  Paid: "bg-green-100 text-green-700",
  Unpaid: "bg-red-100 text-red-700",
  Cancelled: "bg-gray-100 text-gray-700",
};

export default function SalesBilling() {
  const [invoices, setInvoices] = useState([]);
  const [orders, setOrders] = useState([]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [printInvoice, setPrintInvoice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function fetchData() {
    setLoading(true);
    setError("");

    try {
      const [invoiceResponse, orderResponse] =
        await Promise.all([
          axios.get(API_URL, getAuthConfig()),
          axios.get(ORDERS_URL, getAuthConfig()),
        ]);

      setInvoices(invoiceResponse.data.invoices || []);
      setOrders(orderResponse.data.orders || []);
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Failed to load billing data."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchData();
  }, []);

  const availableOrders = orders.filter(
    (order) =>
      order.status !== "Cancelled" &&
      !invoices.some(
        (invoice) => invoice.orderId === order._id
      )
  );

  function selectOrder(id) {
    const order = orders.find((item) => item._id === id);

    setForm((old) => ({
      ...old,
      orderId: id,
      customer: order?.customer || "",
      company: order?.company || "",
      product: order?.product || "",
      quantity: order?.quantity || 1,
      price: order?.price ?? "",
    }));
  }

  const filteredInvoices = invoices.filter((invoice) => {
    const matchesSearch = [
      invoiceNumber(invoice._id),
      orderNumber(invoice.orderId),
      invoice.customer,
      invoice.company,
      invoice.product,
    ].some((value) =>
      String(value || "")
        .toLowerCase()
        .includes(search.toLowerCase())
    );

    return (
      matchesSearch &&
      (filter === "All" || invoice.status === filter)
    );
  });

  const totalBilling = invoices
    .filter((item) => item.status !== "Cancelled")
    .reduce((sum, item) => sum + totalAmount(item), 0);

  const paidAmount = invoices
    .filter((item) => item.status === "Paid")
    .reduce((sum, item) => sum + totalAmount(item), 0);

  const pendingAmount = invoices
    .filter((item) => item.status === "Unpaid")
    .reduce((sum, item) => sum + totalAmount(item), 0);

  function addInvoice() {
    setForm({ ...emptyForm });
    setEditingId(null);
    setError("");
    setShowModal(true);
  }

  function editInvoice(invoice) {
    setForm({
      ...invoice,
      date: invoice.date.slice(0, 10),
      dueDate: invoice.dueDate.slice(0, 10),
    });

    setEditingId(invoice._id);
    setError("");
    setShowModal(true);
  }

  async function deleteInvoice(id) {
    if (!window.confirm("Delete this invoice?")) return;

    setError("");

    try {
      await axios.delete(
        `${API_URL}/${id}`,
        getAuthConfig()
      );

      setInvoices((old) =>
        old.filter((invoice) => invoice._id !== id)
      );
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Failed to delete invoice."
      );
    }
  }

  async function saveInvoice(e) {
    e.preventDefault();
    setError("");

    if (!form.orderId) {
      setError("Please select a sales order.");
      return;
    }

    if (form.dueDate < form.date) {
      setError("Due date cannot be before invoice date.");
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
        const response = await axios.put(
          `${API_URL}/${editingId}`,
          payload,
          getAuthConfig()
        );

        setInvoices((old) =>
          old.map((invoice) =>
            invoice._id === editingId
              ? response.data.invoice
              : invoice
          )
        );
      } else {
        const response = await axios.post(
          API_URL,
          payload,
          getAuthConfig()
        );

        setInvoices((old) => [
          response.data.invoice,
          ...old,
        ]);
      }

      setShowModal(false);
      setForm({ ...emptyForm });
      setEditingId(null);
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Failed to save invoice."
      );
    } finally {
      setSaving(false);
    }
  }

  const stats = [
    {
      title: "Total Invoices",
      value: invoices.length,
      icon: Receipt,
    },
    {
      title: "Total Billing",
      value: currency(totalBilling),
      icon: IndianRupee,
    },
    {
      title: "Paid Amount",
      value: currency(paidAmount),
      icon: Wallet,
    },
    {
      title: "Pending Amount",
      value: currency(pendingAmount),
      icon: Clock,
    },
  ];

  return (
    <>
      <div className="flex min-h-screen bg-[#f4f5f9] print:hidden">

        <Sidebar />

        <div className="flex-1 min-w-0">

          <Navbar />

          <main className="p-6">

            {/* Page Heading */}

            <div className="flex flex-wrap justify-between items-center gap-4 mb-6">

              <div>
                <h1 className="text-2xl font-semibold">
                  Sales Billing
                </h1>

                <p className="text-sm text-gray-500 mt-2">
                  Manage sales invoices, billing and payments.
                </p>
              </div>

              <button
                onClick={addInvoice}
                disabled={loading}
                className="flex items-center gap-2 bg-[#700ba8] text-white px-4 py-3 rounded-lg cursor-pointer disabled:opacity-50"
              >
                <Plus size={18} />
                Create Invoice
              </button>

            </div>

            {error && !showModal && (
              <div className="bg-red-50 border border-red-200 text-red-600 p-3 rounded-lg mb-5">
                {error}
              </div>
            )}

            {/* Summary Cards */}

            <div className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-6">

              {stats.map(({ title, value, icon: Icon }) => (
                <div
                  key={title}
                  className="bg-white border border-gray-200 rounded-xl p-5"
                >

                  <div className="flex justify-between items-center">

                    <p className="text-sm text-gray-500">
                      {title}
                    </p>

                    <div className="bg-purple-100 text-purple-700 p-2 rounded-lg">
                      <Icon size={20} />
                    </div>

                  </div>

                  <h2 className="text-2xl font-semibold text-purple-800 mt-3">
                    {loading ? "..." : value}
                  </h2>

                </div>
              ))}

            </div>

            {/* Invoice Table */}

            <div className="bg-white rounded-xl border border-gray-200">

              <div className="flex flex-wrap justify-between items-center gap-4 p-5">

                <h2 className="font-semibold">
                  All Invoices
                </h2>

                <div className="flex flex-wrap gap-3">

                  <div className="flex items-center gap-2 border border-gray-300 rounded-lg px-3 py-2">

                    <Search size={18} className="text-gray-400" />

                    <input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search invoices..."
                      className="outline-none text-sm"
                    />

                  </div>

                  <select
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                    className="border border-gray-300 rounded-lg px-3 py-2 text-sm"
                  >
                    <option value="All">All Status</option>
                    <option>Paid</option>
                    <option>Unpaid</option>
                    <option>Cancelled</option>
                  </select>

                </div>

              </div>

              <div className="overflow-x-auto">

                <table className="w-full text-sm text-left whitespace-nowrap">

                  <thead className="bg-purple-50 text-gray-600">

                    <tr>
                      {[
                        "Invoice ID",
                        "Order ID",
                        "Customer",
                        "Product",
                        "Invoice Date",
                        "Due Date",
                        "Subtotal",
                        "GST",
                        "Total Amount",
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

                    {filteredInvoices.map((invoice) => (
                      <tr
                        key={invoice._id}
                        className="border-b border-gray-100 hover:bg-gray-50"
                      >

                        <td className="px-4 py-4 text-purple-700 font-medium">
                          {invoiceNumber(invoice._id)}
                        </td>

                        <td className="px-4 py-4">
                          {orderNumber(invoice.orderId)}
                        </td>

                        <td className="px-4 py-4">
                          <p className="font-medium">
                            {invoice.customer}
                          </p>
                          <p className="text-xs text-gray-400 mt-1">
                            {invoice.company}
                          </p>
                        </td>

                        <td className="px-4 py-4">
                          {invoice.product}
                        </td>

                        <td className="px-4 py-4">
                          {invoice.date.slice(0, 10)}
                        </td>

                        <td className="px-4 py-4">
                          {invoice.dueDate.slice(0, 10)}
                        </td>

                        <td className="px-4 py-4">
                          {currency(subtotal(invoice))}
                        </td>

                        <td className="px-4 py-4">
                          {invoice.gst}%
                        </td>

                        <td className="px-4 py-4 font-semibold">
                          {currency(totalAmount(invoice))}
                        </td>

                        <td className="px-4 py-4">
                          <span className={`px-3 py-1 rounded-full text-xs ${statusColors[invoice.status]}`}>
                            {invoice.status}
                          </span>
                        </td>

                        <td className="px-4 py-4">

                          <div className="flex gap-3">

                            <button
                              onClick={() => setPrintInvoice(invoice)}
                              className="text-blue-600 cursor-pointer"
                              title="Print Invoice"
                            >
                              <Printer size={17} />
                            </button>

                            <button
                              onClick={() => editInvoice(invoice)}
                              className="text-purple-700 cursor-pointer"
                              title="Edit Invoice"
                            >
                              <Pencil size={17} />
                            </button>

                            <button
                              onClick={() => deleteInvoice(invoice._id)}
                              className="text-red-500 cursor-pointer"
                              title="Delete Invoice"
                            >
                              <Trash2 size={17} />
                            </button>

                          </div>

                        </td>

                      </tr>
                    ))}

                    {loading && (
                      <tr>
                        <td colSpan={11} className="text-center p-10 text-purple-700">
                          Loading invoices...
                        </td>
                      </tr>
                    )}

                    {!loading && !error && filteredInvoices.length === 0 && (
                      <tr>
                        <td colSpan={11} className="text-center p-10 text-gray-400">
                          No invoices found.
                        </td>
                      </tr>
                    )}

                  </tbody>

                </table>

              </div>

              <div className="p-4 text-sm text-gray-500">
                Showing {filteredInvoices.length} of {invoices.length} invoices
              </div>

            </div>

          </main>

        </div>

        {/* Create / Edit Invoice Modal */}

        {showModal && (

          <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">

            <div className="bg-white rounded-xl w-full max-w-xl p-6 max-h-[90vh] overflow-y-auto">

              <div className="flex justify-between items-center mb-6">

                <h2 className="text-xl font-semibold">
                  {editingId ? "Edit Invoice" : "Create Invoice"}
                </h2>

                <button
                  disabled={saving}
                  onClick={() => setShowModal(false)}
                  aria-label="Close"
                  className="cursor-pointer"
                >
                  <X size={22} />
                </button>

              </div>

              {error && (
                <div className="bg-red-50 border border-red-200 text-red-600 p-3 rounded-lg mb-4">
                  {error}
                </div>
              )}

              <form onSubmit={saveInvoice} className="space-y-4">

                {/* Select Sales Order */}

                <div>

                  <label className="block text-sm font-medium mb-2">
                    Select Sales Order
                  </label>

                  {editingId ? (
                    <input
                      value={orderNumber(form.orderId)}
                      readOnly
                      className="w-full border border-gray-300 rounded-lg p-3 bg-gray-100"
                    />
                  ) : (
                    <select
                      required
                      value={form.orderId}
                      onChange={(e) => selectOrder(e.target.value)}
                      className="w-full border border-gray-300 rounded-lg p-3"
                    >
                      <option value="">Select an order</option>

                      {availableOrders.map((order) => (
                        <option
                          key={order._id}
                          value={order._id}
                        >
                          {orderNumber(order._id)} - {order.customer} - {currency(order.quantity * order.price)}
                        </option>
                      ))}

                    </select>
                  )}

                  {!editingId && availableOrders.length === 0 && (
                    <p className="text-sm text-orange-600 mt-2">
                      No available sales orders. Create a new sales order first.
                    </p>
                  )}

                </div>

                {/* Automatically Filled Order Details */}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

                  {[
                    ["customer", "Customer Name"],
                    ["company", "Company Name"],
                    ["product", "Product Name"],
                    ["quantity", "Quantity"],
                    ["price", "Unit Price (₹)"],
                  ].map(([key, label]) => (
                    <div key={key}>

                      <label className="block text-sm font-medium mb-2">
                        {label}
                      </label>

                      <input
                        readOnly
                        value={form[key]}
                        className="w-full border border-gray-300 rounded-lg p-3 bg-gray-100 text-gray-600"
                      />

                    </div>
                  ))}

                </div>

                {/* Invoice Dates */}

                <div className="grid grid-cols-2 gap-4">

                  {[
                    ["date", "Invoice Date"],
                    ["dueDate", "Due Date"],
                  ].map(([key, label]) => (
                    <div key={key}>

                      <label className="block text-sm font-medium mb-2">
                        {label}
                      </label>

                      <input
                        type="date"
                        required
                        min={key === "dueDate" ? form.date : undefined}
                        value={form[key]}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            [key]: e.target.value,
                          })
                        }
                        className="w-full border border-gray-300 rounded-lg p-3"
                      />

                    </div>
                  ))}

                </div>

                <div className="grid grid-cols-2 gap-4">

                  <div>

                    <label className="block text-sm font-medium mb-2">
                      GST Rate
                    </label>

                    <select
                      value={form.gst}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          gst: Number(e.target.value),
                        })
                      }
                      className="w-full border border-gray-300 rounded-lg p-3"
                    >
                      {[0, 5, 12, 18, 28, 40].map((rate) => (
                        <option key={rate} value={rate}>
                          {rate}%
                        </option>
                      ))}
                    </select>

                  </div>

                  <div>

                    <label className="block text-sm font-medium mb-2">
                      Payment Status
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
                      <option>Unpaid</option>
                      <option>Paid</option>
                      <option>Cancelled</option>
                    </select>

                  </div>

                </div>

                {/* Automatic Billing Calculation */}

                <div className="bg-purple-50 rounded-lg p-4 space-y-3">

                  <div className="flex justify-between">
                    <span>Subtotal</span>
                    <span className="font-medium">
                      {currency(subtotal(form))}
                    </span>
                  </div>

                  <div className="flex justify-between">
                    <span>GST ({form.gst}%)</span>
                    <span className="font-medium">
                      {currency(taxAmount(form))}
                    </span>
                  </div>

                  <div className="border-t border-purple-200 pt-3 flex justify-between">

                    <span className="font-semibold">
                      Grand Total
                    </span>

                    <span className="text-xl font-bold text-purple-800">
                      {currency(totalAmount(form))}
                    </span>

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
                    disabled={saving || !form.orderId}
                    className="bg-[#700ba8] text-white px-5 py-2 rounded-lg cursor-pointer disabled:opacity-50"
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

          </div>

        )}

      </div>

      {/* Invoice Preview and Print */}

      {printInvoice && (

        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4 print:static print:bg-white print:p-0">

          <div className="bg-white rounded-xl w-full max-w-2xl p-8 max-h-[90vh] overflow-y-auto print:max-h-none print:overflow-visible print:max-w-none print:rounded-none">

            <div className="flex justify-between items-center mb-8 print:hidden">

              <h2 className="text-xl font-semibold">
                Invoice Preview
              </h2>

              <button
                onClick={() => setPrintInvoice(null)}
                aria-label="Close"
              >
                <X size={24} />
              </button>

            </div>

            <div className="flex justify-between border-b pb-6">

              <div>

                <h1 className="text-3xl font-bold text-purple-800">
                  Brainstax
                </h1>

                <p className="text-sm text-gray-500 mt-2">
                  Sales Management System
                </p>

              </div>

              <div className="text-right">

                <h2 className="text-2xl font-bold">
                  INVOICE
                </h2>

                <p className="mt-2">
                  {invoiceNumber(printInvoice._id)}
                </p>

              </div>

            </div>

            <div className="grid grid-cols-2 gap-6 py-6">

              <div>

                <p className="text-gray-500 text-sm mb-2">
                  Bill To
                </p>

                <p className="font-semibold">
                  {printInvoice.customer}
                </p>

                <p>{printInvoice.company}</p>

              </div>

              <div className="text-right text-sm space-y-2">

                <p>
                  Order ID: {orderNumber(printInvoice.orderId)}
                </p>

                <p>Invoice Date: {printInvoice.date.slice(0, 10)}</p>

                <p>Due Date: {printInvoice.dueDate.slice(0, 10)}</p>

                <p>Status: {printInvoice.status}</p>

              </div>

            </div>

            <table className="w-full text-sm border-collapse">

              <thead className="bg-purple-100">

                <tr>
                  <th className="p-3 text-left">Product</th>
                  <th className="p-3 text-right">Qty</th>
                  <th className="p-3 text-right">Price</th>
                  <th className="p-3 text-right">Amount</th>
                </tr>

              </thead>

              <tbody>

                <tr className="border-b">

                  <td className="p-3">
                    {printInvoice.product}
                  </td>

                  <td className="p-3 text-right">
                    {printInvoice.quantity}
                  </td>

                  <td className="p-3 text-right">
                    {currency(printInvoice.price)}
                  </td>

                  <td className="p-3 text-right">
                    {currency(subtotal(printInvoice))}
                  </td>

                </tr>

              </tbody>

            </table>

            <div className="ml-auto max-w-xs mt-6 space-y-3">

              <div className="flex justify-between">

                <span>Subtotal</span>

                <span>
                  {currency(subtotal(printInvoice))}
                </span>

              </div>

              <div className="flex justify-between">

                <span>GST ({printInvoice.gst}%)</span>

                <span>
                  {currency(taxAmount(printInvoice))}
                </span>

              </div>

              <div className="flex justify-between border-t pt-3 font-bold text-lg">

                <span>Total</span>

                <span>
                  {currency(totalAmount(printInvoice))}
                </span>

              </div>

            </div>

            <div className="text-center border-t mt-10 pt-5 text-sm text-gray-500">
              Thank you for your business!
            </div>

            <div className="flex justify-end gap-3 mt-6 print:hidden">

              <button
                onClick={() => setPrintInvoice(null)}
                className="border px-5 py-2 rounded-lg cursor-pointer"
              >
                Close
              </button>

              <button
                onClick={() => window.print()}
                className="flex items-center gap-2 bg-[#700ba8] text-white px-5 py-2 rounded-lg"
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
