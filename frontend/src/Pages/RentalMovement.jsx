import {
  getReturnDeadline as getSharedReturnDeadline,
  isRentalOverdue,
} from "../utils/rentalOverdue";

import { PageFooter } from "../components/WorkspaceUI";
import ModalFrame from "../components/ModalFrame";
import "../workspace.css";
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
  Truck,
  Package,
  CheckCircle,
  Clock,
  Lock,
} from "lucide-react";

const BASE_URL = (
  import.meta.env.VITE_API_URL ||
  "http://localhost:5000"
)
  .replace(/\/+$/, "")
  .replace(/\/api$/, "");

const API_URL = `${BASE_URL}/api/rental-movements`;
const RENTAL_API = `${BASE_URL}/api/rental-orders`;

const getAuthConfig = () => ({
  headers: {
    Authorization: `Bearer ${
      sessionStorage.getItem("token") ||
      localStorage.getItem("token")
    }`,
  },
});

const emptyForm = {
  rentalId: "",
  customer: "",
  product: "",
  quantity: 1,
  dispatchDate: "",
  deliveryDate: "",
  expectedReturn: "",
  actualReturn: "",
  condition: "Good",
  status: "Pending",
};

const formatDate = (date) =>
  date ? String(date).slice(0, 10) : "";

const movementId = (id) =>
  `RM-${String(id).slice(-6).toUpperCase()}`;

const isValidRentalId = (id) =>
  /^[a-fA-F0-9]{24}$/.test(String(id || ""));

const rentalOrderId = (id) =>
  isValidRentalId(id)
    ? `RO-${String(id).slice(-6).toUpperCase()}`
    : id || "-";

const statusColors = {
  Pending: "bg-yellow-100 text-yellow-700",
  Dispatched: "bg-purple-100 text-purple-700",
  "In Transit": "bg-blue-100 text-blue-700",
  Delivered: "bg-indigo-100 text-indigo-700",
  Returned: "bg-green-100 text-green-700",
  Overdue: "bg-red-100 text-red-700",
};

const inputClass =
  "w-full border border-gray-300 rounded-lg p-3 outline-none focus:border-purple-700 disabled:bg-gray-100 disabled:cursor-not-allowed";

export default function RentalMovement() {
  const { user } = useOutletContext() || {};

  const isAdmin = user?.role === "Admin";

  const [movements, setMovements] = useState([]);
  const [rentalOrders, setRentalOrders] = useState([]);

  const [search, setSearch] = useState(()=>{const id=new URLSearchParams(location.search).get("order");return id?rentalOrderId(id):"";});
  const [filter, setFilter] = useState("All");

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);

  const [form, setForm] = useState({ ...emptyForm });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const [error, setError] = useState("");
  const [ordersError, setOrdersError] = useState("");
  const [success, setSuccess] = useState("");

  // ========================================
  // FETCH RENTAL MOVEMENTS
  // ========================================

  async function fetchMovements() {
    setLoading(true);
    setError("");

    try {
      const response = await axios.get(
        API_URL,
        getAuthConfig()
      );

      setMovements(response.data.movements || []);
    } catch (err) {
      setMovements([]);

      setError(
        err.response?.data?.message ||
          "Failed to fetch rental movements."
      );
    } finally {
      setLoading(false);
    }
  }

  // ========================================
  // FETCH RENTAL ORDERS
  // ========================================

  async function fetchRentalOrders() {
    setOrdersError("");

    try {
      const response = await axios.get(
        RENTAL_API,
        getAuthConfig()
      );

      setRentalOrders(response.data.orders || []);
    } catch (err) {
      setRentalOrders([]);

      setOrdersError(
        err.response?.data?.message ||
          "Failed to fetch rental orders."
      );
    }
  }

  useEffect(() => {
    const timer=setTimeout(()=>{fetchMovements();fetchRentalOrders();},0);
    return ()=>clearTimeout(timer);
  }, []);

  // ========================================
  // AVAILABLE RENTAL ORDERS
  // ========================================

  const availableOrders = rentalOrders.filter((order) => {
    if(order.approvalStatus && order.approvalStatus!=="Approved") return false;
    if (
      order.status === "Cancelled" ||
      order.status === "Returned" ||
      order.hasMovement === true ||
      order.movementId
    ) {
      return false;
    }

    return !movements.some(
      (movement) =>
        String(movement.rentalId) === String(order._id)
    );
  });

  // ========================================
  // SELECT RENTAL ORDER
  // ========================================

  function selectRentalOrder(id) {
    const order = availableOrders.find(
      (item) => item._id === id
    );

    if (!order) {
      setForm({ ...emptyForm });
      return;
    }

    setForm({
      ...emptyForm,

      rentalId: order._id,

      customer: order.customer,

      product: order.product,

      quantity: order.quantity,

      dispatchDate: formatDate(order.startDate),

      expectedReturn: formatDate(order.returnDue||order.endDate),
    });

    setError("");
  }

  // ========================================
  // SEARCH AND FILTER
  // ========================================

  function getReturnDeadline(item) {
    return getSharedReturnDeadline(item, rentalOrders);
  }

  function isOverdue(item) {
    return isRentalOverdue(item, rentalOrders);
  }

  const filteredMovements = movements.filter((item) => {
    const matchesSearch = [
      item._id,
      movementId(item._id),
      item.rentalId,
      rentalOrderId(item.rentalId),
      item.customer,
      item.product,
    ].some((value) =>
      String(value || "")
        .toLowerCase()
        .includes(search.trim().toLowerCase())
    );

    return (
      matchesSearch &&
      (filter === "All" ||
        (filter === "Overdue"
          ? isOverdue(item)
          : filter === "In Transit"
          ? ["Dispatched", "In Transit"].includes(item.status)
          : item.status === filter))
    );
  });

  // ========================================
  // ORIGINAL MOVEMENT
  // ========================================

  const originalMovement = movements.find(
    (item) => item._id === editingId
  );

  const allowedStatuses=({
    Pending:["Pending","Dispatched"],Dispatched:["Dispatched","In Transit","Delivered"],
    "In Transit":["In Transit","Delivered"],Delivered:["Delivered","Returned"],Overdue:["Overdue","Delivered","Returned"],Returned:["Returned"]
  })[originalMovement?.status||"Pending"];
  const isReturned =
    originalMovement?.status === "Returned";

  // ========================================
  // ADD MOVEMENT
  // ========================================

  async function addMovement() {
    if (loading || saving) return;

    setForm({ ...emptyForm });
    setEditingId(null);
    setError("");
    setSuccess("");

    await fetchRentalOrders();

    setShowModal(true);
  }

  // ========================================
  // EDIT MOVEMENT
  // ========================================

  function editMovement(item) {
    if(item.events?.length || item.status==="Returned"){window.location.assign("/rental-orders/"+item.rentalId);return;}
    if (!isValidRentalId(item.rentalId)) {
      setError(
        "This is an old movement without a linked rental order."
      );
      return;
    }

    setForm({
      rentalId: item.rentalId,
      customer: item.customer,
      product: item.product,
      quantity: item.quantity,
      dispatchDate: formatDate(item.dispatchDate),
      deliveryDate: formatDate(item.deliveryDate),
      expectedReturn: getReturnDeadline(item),
      actualReturn: formatDate(item.actualReturn),
      condition: item.condition,
      status: item.status,
    });

    setEditingId(item._id);
    setError("");
    setSuccess("");
    setShowModal(true);
  }

  // ========================================
  // CLOSE MODAL
  // ========================================

  function closeModal() {
    if (saving) return;

    setShowModal(false);
    setEditingId(null);
    setForm({ ...emptyForm });
    setError("");
  }

  // ========================================
  // DELETE RENTAL MOVEMENT
  // ========================================

  async function deleteMovement(id) {
    if (deletingId) return;

    setError("");
    setSuccess("");

    const movement = movements.find(
      (item) => item._id === id
    );

    if (!movement) {
      setError("Rental movement not found.");
      return;
    }

    if (movement.status !== "Pending") {
      setError(
        "Only pending rental movements can be deleted."
      );
      return;
    }

    if (
      !window.confirm(
        "Are you sure you want to delete this pending rental movement?"
      )
    ) {
      return;
    }

    setDeletingId(id);

    try {
      await axios.delete(
        `${API_URL}/${id}`,
        getAuthConfig()
      );

      setMovements((old) =>
        old.filter((item) => item._id !== id)
      );

      setSuccess(
        "Rental movement deleted successfully."
      );

      await fetchRentalOrders();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Failed to delete rental movement."
      );
    } finally {
      setDeletingId(null);
    }
  }

  // ========================================
  // CREATE OR UPDATE MOVEMENT
  // ========================================

  async function saveMovement(e) {
    e.preventDefault();

    if (saving) return;

    setError("");
    setSuccess("");

    if (!isValidRentalId(form.rentalId)) {
      setError("Please select a valid rental order.");
      return;
    }

    if (
      !editingId &&
      !availableOrders.some(
        (order) => order._id === form.rentalId
      )
    ) {
      setError(
        "This rental order is no longer available."
      );
      return;
    }

    if (editingId && !originalMovement) {
      setError(
        "Movement not found. Please refresh the page."
      );
      return;
    }

    if (
      editingId &&
      String(form.rentalId) !==
        String(originalMovement.rentalId)
    ) {
      setError(
        "Linked rental order cannot be changed."
      );
      return;
    }

    if (
      isReturned &&
      form.status !== "Returned"
    ) {
      setError(
        "A returned movement cannot be reopened."
      );
      return;
    }

    if (!form.dispatchDate) {
      setError("Please enter the dispatch date.");
      return;
    }

    if (!form.expectedReturn) {
      setError(
        "Expected return date is missing from the rental order."
      );
      return;
    }

    if (form.expectedReturn < form.dispatchDate) {
      setError(
        "Expected return cannot be before dispatch date."
      );
      return;
    }

    if (
      form.deliveryDate &&
      form.deliveryDate < form.dispatchDate
    ) {
      setError(
        "Delivery date cannot be before dispatch date."
      );
      return;
    }

    if (
      form.actualReturn &&
      form.actualReturn <
        (form.deliveryDate || form.dispatchDate)
    ) {
      setError(
        "Return date cannot be before delivery or dispatch."
      );
      return;
    }

    if (
      form.status === "Returned" &&
      !form.actualReturn
    ) {
      setError(
        "Please enter the actual return date."
      );
      return;
    }

    if (
      form.status === "Delivered" &&
      !form.deliveryDate
    ) {
      setError("Please enter the delivery date.");
      return;
    }

    if (
      !Object.keys(statusColors).includes(form.status)
    ) {
      setError("Invalid movement status.");
      return;
    }

    if (
      ![
        "Good",
        "Fair",
        "Damaged",
        "Needs Maintenance",
      ].includes(form.condition)
    ) {
      setError("Invalid equipment condition.");
      return;
    }

    setSaving(true);

    // Send only allowed movement fields

    const newMovement = {
      rentalId: form.rentalId,

      dispatchDate: form.dispatchDate,

      deliveryDate: form.deliveryDate || null,

      actualReturn: form.actualReturn || null,

      condition: form.condition,

      status: form.status,
    };

    try {
      if (editingId) {
        const response = await axios.put(
          `${API_URL}/${editingId}`,
          newMovement,
          getAuthConfig()
        );

        setMovements((old) =>
          old.map((item) =>
            item._id === editingId
              ? response.data.movement
              : item
          )
        );

        setSuccess(
          "Rental movement updated successfully."
        );
      } else {
        const response = await axios.post(
          API_URL,
          newMovement,
          getAuthConfig()
        );

        setMovements((old) => [
          response.data.movement,
          ...old,
        ]);

        setSuccess(
          "Rental movement created successfully."
        );
      }

      setShowModal(false);
      setForm({ ...emptyForm });
      setEditingId(null);

      await fetchRentalOrders();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Failed to save rental movement."
      );
    } finally {
      setSaving(false);
    }
  }

  // ========================================
  // SUMMARY CARDS
  // ========================================

  const stats = [
    {
      title: "Total Movements",
      value: movements.length,
      icon: Package,
    },
    {
      title: "In Transit",
      value: movements.filter(
        (item) => ["Dispatched", "In Transit"].includes(item.status)
      ).length,
      icon: Truck,
    },
    {
      title: "Delivered",
      value: movements.filter(
        (item) => item.status === "Delivered"
      ).length,
      icon: Clock,
    },
    {
      title: "Returned",
      value: movements.filter(
        (item) => item.status === "Returned"
      ).length,
      icon: CheckCircle,
    },
    {
      title: "Overdue",
      value: movements.filter(isOverdue).length,
      icon: Clock,
    },
  ];

  return (
    <div className="flex min-h-screen bg-[#f4f5f9]">

      <Sidebar />

      <div className="crm-surface flex-1 min-w-0">

        <Navbar />

        <main className="crm-page transaction-list p-3 md:p-5">

          {/* PAGE HEADING */}

          <div className="flex flex-wrap justify-between items-center gap-4 mb-6">

            <div>

              <h1 className="text-2xl font-semibold">
                Rental Movement
              </h1>

              <p className="text-sm text-gray-500 mt-2">
                Track equipment dispatch, delivery and returns.
              </p>

            </div>

            <button
              type="button"
              onClick={addMovement}
              disabled={loading || saving}
              className="flex items-center gap-2 bg-[#700ba8] text-white px-4 py-3 rounded-lg cursor-pointer disabled:opacity-50"
            >

              <Plus size={18} />

              Add Movement

            </button>

          </div>

          {/* ERROR MESSAGE */}

          {error && !showModal && (

            <div className="bg-red-50 border border-red-200 text-red-600 p-3 rounded-lg mb-5">

              {error}

            </div>

          )}

          {/* SUCCESS MESSAGE */}

          {success && (

            <div className="bg-green-50 border border-green-200 text-green-700 p-3 rounded-lg mb-5">

              {success}

            </div>

          )}

          {/* LEGACY RECORD WARNING */}

          {movements.some(
            (item) => !isValidRentalId(item.rentalId)
          ) && (

            <div className="bg-yellow-50 border border-yellow-200 text-yellow-700 p-3 rounded-lg mb-5 text-sm">

              Some old movements are not linked to rental
              orders. These records cannot be edited until
              migrated.

            </div>

          )}

          {/* SUMMARY CARDS */}


          {/* MOVEMENT TABLE */}

          <div className="bg-white rounded-xl border border-gray-200">

            <div className="flex flex-wrap justify-between items-center gap-4 p-5">

              <h2 className="font-semibold">

                {isAdmin
                  ? "All Rental Movements"
                  : "My Rental Movements"}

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
                    placeholder="Search movements..."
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

                  {Object.keys(statusColors).map(
                    (status) => (

                      <option
                        key={status}
                        value={status}
                      >

                        {status}

                      </option>

                    )
                  )}

                </select>

              </div>

            </div>

            <div className="crm-table directory-table" tabIndex={0} role="region" aria-label="Rental movements">

              <table className="w-full text-sm text-left whitespace-nowrap">

                <thead className="bg-purple-50 text-gray-600">

                  <tr>

                    {[
                      "Movement ID",
                      "Rental ID",
                      "Customer",
                      "Equipment",
                      "Quantity",
                      "Dispatch Date",
                      "Delivery Date",
                      "Expected Return",
                      "Actual Return",
                      "Condition",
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
                        colSpan={12}
                        className="text-center p-10 text-purple-700"
                      >

                        Loading rental movements...

                      </td>

                    </tr>

                  ) : (

                    filteredMovements.map((item) => (

                      <tr
                        key={item._id}
                        className="border-b border-gray-100 hover:bg-gray-50"
                      >

                        <td
                          className="px-4 py-4 text-purple-700 font-medium"
                          title={item._id}
                        >

                          {movementId(item._id)}

                        </td>

                        <td
                          className="px-4 py-4 text-purple-700 font-medium"
                          title={item.rentalId}
                        >

                          {rentalOrderId(item.rentalId)}

                          {!isValidRentalId(
                            item.rentalId
                          ) && (

                            <span className="block text-xs text-yellow-600">

                              Legacy record

                            </span>

                          )}

                        </td>

                        <td className="px-4 py-4 font-medium">

                          {item.customer}

                        </td>

                        <td className="px-4 py-4">

                          {item.product}

                        </td>

                        <td className="px-4 py-4">

                          {item.quantity}

                        </td>

                        <td className="px-4 py-4">

                          {formatDate(item.dispatchDate)}

                        </td>

                        <td className="px-4 py-4">

                          {formatDate(
                            item.deliveryDate
                          ) || "-"}

                        </td>

                        <td className="px-4 py-4">

                          {getReturnDeadline(item) || "-"}

                        </td>

                        <td className="px-4 py-4">

                          {formatDate(
                            item.actualReturn
                          ) || "-"}

                        </td>

                        <td className="px-4 py-4">

                          <span
                            className={`px-3 py-1 rounded-full text-xs ${
                              item.condition === "Good"
                                ? "bg-green-100 text-green-700"
                                : item.condition ===
                                  "Damaged"
                                ? "bg-red-100 text-red-700"
                                : "bg-yellow-100 text-yellow-700"
                            }`}
                          >

                            {item.condition}

                          </span>

                        </td>

                        <td className="px-4 py-4">

                          <span
                            className={`px-3 py-1 rounded-full text-xs ${
                              statusColors[item.status] ||
                              "bg-gray-100 text-gray-700"
                            }`}
                          >

                            {item.status}

                          </span>

                          {isOverdue(item) &&
                            item.status !== "Overdue" && (
                              <span className="ml-2 inline-flex px-3 py-1 rounded-full text-xs bg-red-100 text-red-700">
                                Overdue
                              </span>
                            )}

                        </td>

                        <td className="px-4 py-4">

                          <div className="flex items-center gap-3">

                            {/* EDIT BUTTON */}

                            <button
                              type="button"
                              onClick={() =>
                                editMovement(item)
                              }
                              disabled={
                                !isValidRentalId(
                                  item.rentalId
                                ) ||
                                deletingId === item._id
                              }
                              className="text-purple-700 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                              title={
                                isValidRentalId(
                                  item.rentalId
                                )
                                  ? item.events?.length || item.status==="Returned"?"View rental order":"Edit Movement"
                                  : "Legacy record requires migration"
                              }
                            >

                              <Pencil size={17} />

                            </button>

                            {/* DELETE ONLY PENDING */}

                            {item.status === "Pending" ? (

                              <button
                                type="button"
                                onClick={() =>
                                  deleteMovement(item._id)
                                }
                                disabled={!!deletingId}
                                className="text-red-500 cursor-pointer disabled:opacity-30"
                                title="Delete Pending Movement"
                              >

                                <Trash2 size={17} />

                              </button>

                            ) : (

                              <span
                                className="text-gray-400"
                                title="Only pending movements can be deleted"
                              >

                                <Lock size={16} />

                              </span>

                            )}

                          </div>

                        </td>

                      </tr>

                    ))

                  )}

                  {!loading &&
                    !error &&
                    filteredMovements.length === 0 && (

                      <tr>

                        <td
                          colSpan={12}
                          className="text-center p-10 text-gray-400"
                        >

                          No rental movements found.

                        </td>

                      </tr>

                    )}

                </tbody>

              </table>

            </div>

            <div className="p-4 text-sm text-gray-500">

              Showing {filteredMovements.length} of{" "}
              {movements.length} movements

            </div>

          </div>

        <div className="order-totals grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3 mb-4">

            {stats.map(
              ({ title, value, icon: Icon }) => (

                <div
                  key={title}
                  className="bg-white border border-gray-200 rounded-xl p-5"
                >

                  <div className="flex justify-between items-center">

                    <p className="text-sm text-gray-500">

                      {title}

                    </p>

                    <div className={`p-2 rounded-lg ${
  title === "Overdue"
    ? "bg-red-100 text-red-700"
    : "bg-purple-100 text-purple-700"
}`}>

                      <Icon size={20} />

                    </div>

                  </div>

                  <h2 className={`text-3xl font-semibold mt-3 ${
  title === "Overdue"
    ? "text-red-700"
    : "text-purple-800"
}`}>

                    {loading ? "..." : value}

                  </h2>

                </div>

              )
            )}

          </div>
          </main>
        <PageFooter />

      </div>

      {/* ADD / EDIT MOVEMENT MODAL */}

      {showModal && (

        <ModalFrame label="Rental movement" onDismiss={closeModal} busy={saving}>

          <div className="bg-white rounded-xl w-full max-w-xl p-6 max-h-[90vh] overflow-y-auto">

            <div className="flex justify-between items-center mb-6">

              <h2 className="text-xl font-semibold">

                {editingId
                  ? "Edit Rental Movement"
                  : "Add Rental Movement"}

              </h2>

              <button
                type="button"
                onClick={closeModal}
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

            {!editingId && ordersError && (

              <div className="bg-red-50 border border-red-200 text-red-600 p-3 rounded-lg mb-4 text-sm">

                {ordersError}

              </div>

            )}

            {isReturned && (

              <div className="bg-yellow-50 border border-yellow-200 text-yellow-700 rounded-lg p-3 mb-4 flex items-start gap-2 text-sm">

                <Lock
                  size={18}
                  className="shrink-0 mt-0.5"
                />

                <span>

                  This movement has already been returned.
                  Its status cannot be changed or reopened.
                  It cannot be deleted.

                </span>

              </div>

            )}

            <form
              onSubmit={saveMovement}
              className="space-y-4"
            >

              {/* RENTAL ORDER SELECTION */}

              <div>

                <label className="block text-sm font-medium mb-2">

                  Select Rental Order

                </label>

                {editingId ? (

                  <input
                    value={`${rentalOrderId(
                      form.rentalId
                    )} - ${form.customer}`}
                    readOnly
                    className={`${inputClass} bg-gray-100 cursor-not-allowed`}
                  />

                ) : (

                  <select
                    required
                    disabled={saving}
                    value={form.rentalId}
                    onChange={(e) =>
                      selectRentalOrder(e.target.value)
                    }
                    className={inputClass}
                  >

                    <option value="">

                      Select a rental order

                    </option>

                    {availableOrders.map((order) => (

                      <option
                        key={order._id}
                        value={order._id}
                      >

                        {rentalOrderId(order._id)} -{" "}
                        {order.customer} - {order.product}

                      </option>

                    ))}

                  </select>

                )}

                {!editingId &&
                  !ordersError &&
                  availableOrders.length === 0 && (

                    <p className="text-xs text-orange-600 mt-2">

                      No available rental orders. Create a
                      new rental order first.

                    </p>

                  )}

              </div>

              {form.rentalId && (

                <div className="bg-purple-50 border border-purple-200 rounded-lg p-3 text-sm text-purple-700 flex items-start gap-2">

                  <Lock
                    size={17}
                    className="shrink-0 mt-0.5"
                  />

                  <span>

                    Customer, equipment, quantity and
                    expected return date are automatically
                    filled from the selected rental order
                    and cannot be changed here.

                  </span>

                </div>

              )}

              {/* PROTECTED AUTO-FILLED FIELDS */}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

                {[
                  ["customer", "Customer Name", "text"],
                  ["product", "Equipment Name", "text"],
                  ["quantity", "Quantity", "number"],
                  [
                    "expectedReturn",
                    "Expected Return",
                    "date",
                  ],
                ].map(([key, label, type]) => (

                  <div key={key}>

                    <label className="block text-sm font-medium mb-2">

                      {label}

                    </label>

                    <input
                      type={type}
                      value={form[key]}
                      readOnly
                      className={`${inputClass} bg-gray-100 cursor-not-allowed`}
                    />

                  </div>

                ))}

              </div>

              {/* MOVEMENT DATES */}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

                {[
                  ["dispatchDate", "Dispatch Date"],
                  ["deliveryDate", "Delivery Date"],
                  ["actualReturn", "Actual Return"],
                ].map(([key, label]) => (

                  <div key={key}>

                    <label className="block text-sm font-medium mb-2">

                      {label}

                    </label>

                    <input
                      type="date"
                      disabled={saving || (key==="dispatchDate" && !!originalMovement && originalMovement.status!=="Pending") ||
                        (key==="deliveryDate" && (!["Delivered","Returned"].includes(form.status)||!!originalMovement?.deliveryDate)) ||
                        (key==="actualReturn" && form.status!=="Returned")}
                      required={
                        key === "dispatchDate" ||
                        (
                          key === "deliveryDate" &&
                          form.status === "Delivered"
                        ) ||
                        (
                          key === "actualReturn" &&
                          form.status === "Returned"
                        )
                      }
                      min={
                        key === "deliveryDate"
                          ? form.dispatchDate
                          : key === "actualReturn"
                          ? form.deliveryDate ||
                            form.dispatchDate
                          : undefined
                      }
                      max={
                        key === "dispatchDate"
                          ? form.expectedReturn ||
                            undefined
                          : undefined
                      }
                      value={form[key]}
                      onChange={(e) =>
                        setForm((old) => ({
                          ...old,
                          [key]: e.target.value,
                        }))
                      }
                      className={inputClass}
                    />

                  </div>

                ))}

              </div>

              {/* CONDITION AND STATUS */}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

                <div>

                  <label className="block text-sm font-medium mb-2">

                    Equipment Condition

                  </label>

                  <select
                    value={form.condition}
                    disabled={saving}
                    onChange={(e) =>
                      setForm((old) => ({
                        ...old,
                        condition: e.target.value,
                      }))
                    }
                    className={inputClass}
                  >

                    <option>Good</option>

                    <option>Fair</option>

                    <option>Damaged</option>

                    <option>Needs Maintenance</option>

                  </select>

                </div>

                <div>

                  <label className="block text-sm font-medium mb-2">

                    Movement Status

                  </label>

                  <select
                    value={form.status}
                    disabled={isReturned || saving}
                    onChange={(e) =>
                      setForm((old) => ({
                        ...old,
                        status: e.target.value,
                      }))
                    }
                    className={inputClass}
                  >

                    {allowedStatuses.map(
                      (status) => (

                        <option
                          key={status}
                          value={status}
                        >

                          {status}

                        </option>

                      )
                    )}

                  </select>

                  {isReturned && (

                    <p className="text-xs text-gray-500 mt-2">

                      Returned status is locked.

                    </p>

                  )}

                </div>

              </div>

              {/* STATUS SYNCHRONIZATION NOTICE */}

              {form.status === "Returned" && (

                <div className="bg-green-50 border border-green-200 rounded-lg p-3 text-sm text-green-700">

                  Saving this movement as Returned will
                  also update the linked Rental Order
                  status to Returned.

                </div>

              )}

              {[
                "Dispatched",
                "In Transit",
                "Delivered",
              ].includes(form.status) && (

                <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-sm text-blue-700">

                  Saving this movement will update the
                  linked Rental Order status to Active.

                </div>

              )}

              {form.status === "Overdue" && (

                <div className="bg-orange-50 border border-orange-200 rounded-lg p-3 text-sm text-orange-700">

                  The linked Rental Order will also be
                  marked as Overdue.

                </div>

              )}

              {/* MODAL BUTTONS */}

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
                  disabled={
                    saving ||
                    !form.rentalId ||
                    (!editingId && !!ordersError)
                  }
                  className="bg-[#700ba8] text-white px-5 py-2 rounded-lg cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >

                  {saving
                    ? "Saving..."
                    : editingId
                    ? "Update Movement"
                    : "Save Movement"}

                </button>

              </div>

            </form>

          </div>

        </ModalFrame>

      )}

    </div>
  );
}
