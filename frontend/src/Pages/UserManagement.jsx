import { PageFooter } from "../components/WorkspaceUI";
import ModalFrame from "../components/ModalFrame";
import "../workspace.css";
import { useEffectEvent, useEffect, useState } from "react";
import axios from "axios";

import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";

import {
  Users,
  UserPlus,
  UserCheck,
  UserX,
  ShieldCheck,
  Search,
  Pencil,
  X,
  RefreshCw,
  AlertCircle,
  CheckCircle,
} from "lucide-react";

const BASE_URL = (
  import.meta.env.VITE_API_URL ||
  "http://localhost:5000"
)
  .replace(/\/+$/, "")
  .replace(/\/api$/, "");

const API_URL = `${BASE_URL}/api/users`;

const emptyForm = {
  name: "",
  email: "",
  password: "",
};

function getAuthHeaders() {
  const token =
    sessionStorage.getItem("token") ||
    localStorage.getItem("token");

  return {
    Authorization: `Bearer ${token}`,
  };
}

function UserManagement() {
  const [users, setUsers] = useState([]);

  const [summary, setSummary] = useState({
    totalUsers: 0,
    totalAdmins: 0,
    totalEmployees: 0,
    activeEmployees: 0,
    inactiveEmployees: 0,
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [roleFilter, setRoleFilter] = useState("All");

  const [showModal, setShowModal] = useState(false);
  const [editingUser, setEditingUser] = useState(null);

  const [formData, setFormData] = useState(emptyForm);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [formError, setFormError] = useState("");

  const [accessDenied, setAccessDenied] = useState(false);

  // ========================================
  // FETCH ORGANIZATION USERS
  // ========================================

  function fetchUsers() {
    setLoading(true);
    setError("");
    setAccessDenied(false);
    return requestData();
  }

  async function requestData() {
    try {


      const response = await axios.get(API_URL, {
        headers: getAuthHeaders(),
      });

      setUsers(response.data.users || []);

      setSummary(
        response.data.summary || {
          totalUsers: 0,
          totalAdmins: 0,
          totalEmployees: 0,
          activeEmployees: 0,
          inactiveEmployees: 0,
        }
      );
    } catch (err) {
      if (err.response?.status === 403) {
        setAccessDenied(true);
        setUsers([]);
      }

      setError(
        err.response?.data?.message ||
          "Failed to fetch users."
      );
    } finally {
      setLoading(false);
    }
  };

  const loadInitial = useEffectEvent(requestData);
  useEffect(() => {
    loadInitial();
  }, []);

  // ========================================
  // OPEN ADD EMPLOYEE MODAL
  // ========================================

  const openAddModal = () => {
    setEditingUser(null);
    setFormData({ ...emptyForm });
    setFormError("");
    setShowModal(true);
  };

  // ========================================
  // OPEN EDIT EMPLOYEE MODAL
  // ========================================

  const openEditModal = (user) => {
    setEditingUser(user);

    setFormData({
      name: user.name || "",
      email: user.email || "",
      password: "",
    });

    setFormError("");
    setShowModal(true);
  };

  // ========================================
  // CLOSE MODAL
  // ========================================

  const closeModal = () => {
    if (saving) return;

    setShowModal(false);
    setEditingUser(null);
    setFormData({ ...emptyForm });
    setFormError("");
  };

  // ========================================
  // HANDLE INPUT CHANGE
  // ========================================

  const handleChange = (event) => {
    const { name, value } = event.target;

    setFormData((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  // ========================================
  // CREATE OR UPDATE EMPLOYEE
  // ========================================

  const handleSubmit = async (event) => {
    event.preventDefault();

    setFormError("");
    setError("");
    setSuccess("");

    if (!formData.name.trim()) {
      setFormError("Employee name is required.");
      return;
    }

    if (!formData.email.trim()) {
      setFormError("Email address is required.");
      return;
    }

    if (
      !editingUser &&
      formData.password.length < 8
    ) {
      setFormError(
        "Password must contain at least 8 characters."
      );
      return;
    }

    try {
      setSaving(true);

      const payload = {
        name: formData.name.trim(),
        email: formData.email.trim().toLowerCase(),
      };

      let response;

      if (editingUser) {
        response = await axios.put(
          `${API_URL}/${editingUser._id || editingUser.id}`,
          payload,
          {
            headers: getAuthHeaders(),
          }
        );
      } else {
        response = await axios.post(
          API_URL,
          {
            ...payload,
            password: formData.password,
          },
          {
            headers: getAuthHeaders(),
          }
        );
      }

      setSuccess(
        response.data.message ||
          "Employee saved successfully."
      );

      setShowModal(false);
      setEditingUser(null);
      setFormData({ ...emptyForm });

      await fetchUsers();
    } catch (err) {
      setFormError(
        err.response?.data?.message ||
          "Unable to save employee."
      );
    } finally {
      setSaving(false);
    }
  };

  // ========================================
  // ACTIVATE / DEACTIVATE EMPLOYEE
  // ========================================

  const toggleEmployeeStatus = async (user) => {
    const nextStatus = !user.isActive;

    const action = nextStatus
      ? "activate"
      : "deactivate";

    const confirmed = window.confirm(
      `Are you sure you want to ${action} ${user.name}?`
    );

    if (!confirmed) return;

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const response = await axios.patch(
        `${API_URL}/${user._id || user.id}/status`,
        {
          isActive: nextStatus,
        },
        {
          headers: getAuthHeaders(),
        }
      );

      setSuccess(
        response.data.message ||
          `Employee ${action}d successfully.`
      );

      await fetchUsers();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Failed to update employee status."
      );
    } finally {
      setSaving(false);
    }
  };

  // ========================================
  // FILTER USERS
  // ========================================

  const filteredUsers = users.filter((user) => {
    const keyword = search.trim().toLowerCase();

    const matchesSearch =
      (user.name || "")
        .toLowerCase()
        .includes(keyword) ||
      (user.email || "")
        .toLowerCase()
        .includes(keyword);

    const matchesRole =
      roleFilter === "All" ||
      user.role === roleFilter;

    const matchesStatus =
      statusFilter === "All" ||
      (statusFilter === "Active" && user.isActive) ||
      (statusFilter === "Inactive" && !user.isActive);

    return (
      matchesSearch &&
      matchesRole &&
      matchesStatus
    );
  });

  // ========================================
  // SUMMARY CARDS
  // ========================================

  const stats = [
    {
      title: "Total Users",
      value: summary.totalUsers,
      icon: Users,
      color: "text-purple-600",
      background: "bg-purple-100",
    },
    {
      title: "Administrators",
      value: summary.totalAdmins,
      icon: ShieldCheck,
      color: "text-blue-600",
      background: "bg-blue-100",
    },
    {
      title: "Active Employees",
      value: summary.activeEmployees,
      icon: UserCheck,
      color: "text-green-600",
      background: "bg-green-100",
    },
    {
      title: "Inactive Employees",
      value: summary.inactiveEmployees,
      icon: UserX,
      color: "text-red-600",
      background: "bg-red-100",
    },
  ];

  return (
    <div className="flex min-h-screen bg-gray-50">

      <Sidebar />

      <div className="crm-surface flex-1 min-w-0">

        <Navbar />

        <main className="crm-page transaction-list p-4 md:p-6">

          {/* PAGE HEADER */}

          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">

            <div>
              <h1 className="text-2xl font-bold text-gray-900">
                User Management
              </h1>

              <p className="text-sm text-gray-500 mt-1">
                Manage your organization's employees
                and account access.
              </p>
            </div>

            {!accessDenied && !loading && !error && (
              <button
                onClick={openAddModal}
                disabled={saving}
                className="flex items-center gap-2 bg-purple-600 hover:bg-purple-700 text-white px-4 py-3 rounded-lg font-medium disabled:opacity-50"
              >
                <UserPlus size={19} />
                Add Employee
              </button>
            )}

          </div>

          {/* SUCCESS MESSAGE */}

          {success && (
            <div className="flex items-center gap-3 bg-green-50 border border-green-200 text-green-700 p-4 rounded-lg mb-5">

              <CheckCircle size={20} />

              <span className="flex-1">
                {success}
              </span>

              <button onClick={() => setSuccess("")}>
                <X size={18} />
              </button>

            </div>
          )}

          {/* ERROR MESSAGE */}

          {error && (
            <div className="flex items-center gap-3 bg-red-50 border border-red-200 text-red-700 p-4 rounded-lg mb-5">

              <AlertCircle size={20} />

              <span className="flex-1">
                {error}
              </span>

              <button onClick={fetchUsers}>
                <RefreshCw size={18} />
              </button>

            </div>
          )}

          {/* ACCESS DENIED */}

          {accessDenied ? (

            <div className="bg-white border border-gray-200 rounded-xl p-12 text-center">

              <ShieldCheck
                size={52}
                className="mx-auto text-red-500 mb-4"
              />

              <h2 className="text-xl font-semibold text-gray-800">
                Access Denied
              </h2>

              <p className="text-gray-500 mt-2">
                Only administrators can manage users.
              </p>

            </div>

          ) : (

            <>

              {/* SUMMARY CARDS */}

              <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 mb-4 order-totals">

                {stats.map((item) => {

                  const Icon = item.icon;

                  return (
                    <div
                      key={item.title}
                      className="bg-white border border-gray-200 rounded-xl p-4"
                    >

                      <div className="flex items-center justify-between">

                        <div>

                          <p className="text-xs text-gray-500">
                            {item.title}
                          </p>

                          <h2 className="text-xl font-semibold text-gray-900 mt-2">
                            {loading || error ? "—" : item.value}
                          </h2>

                        </div>

                        <div
                          className={`p-1.5 md:p-3 rounded-xl ${item.background} ${item.color}`}
                        >
                          <Icon size={24} />
                        </div>

                      </div>

                    </div>
                  );
                })}

              </div>

              {/* USER TABLE CONTAINER */}

              <div className="bg-white border border-gray-200 rounded-xl shadow-sm">

                {/* SEARCH AND FILTERS */}

                <div className="p-5 border-b border-gray-200 flex flex-wrap items-center gap-3">

                  <div className="relative flex-1 min-w-[200px]">

                    <Search
                      size={19}
                      className="absolute left-3 top-3 text-gray-400"
                    />

                    <input
                      type="text"
                      placeholder="Search by name or email..."
                      value={search}
                      onChange={(event) =>
                        setSearch(event.target.value)
                      }
                      className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-purple-500"
                    />

                  </div>

                  <select
                    value={roleFilter}
                    onChange={(event) =>
                      setRoleFilter(event.target.value)
                    }
                    className="border border-gray-300 rounded-lg px-3 py-2.5 outline-none"
                  >
                    <option value="All">
                      All Roles
                    </option>

                    <option value="Admin">
                      Admin
                    </option>

                    <option value="Employee">
                      Employee
                    </option>
                  </select>

                  <select
                    value={statusFilter}
                    onChange={(event) =>
                      setStatusFilter(event.target.value)
                    }
                    className="border border-gray-300 rounded-lg px-3 py-2.5 outline-none"
                  >
                    <option value="All">
                      All Status
                    </option>

                    <option value="Active">
                      Active
                    </option>

                    <option value="Inactive">
                      Inactive
                    </option>
                  </select>

                  <button
                    onClick={fetchUsers}
                    disabled={loading || saving}
                    className="p-3 border border-gray-300 rounded-lg hover:bg-gray-100 disabled:opacity-50"
                    title="Refresh users"
                  >
                    <RefreshCw
                      size={18}
                      className={
                        loading ? "animate-spin" : ""
                      }
                    />
                  </button>

                </div>

                {/* USERS TABLE */}

                <div className="crm-table directory-table" tabIndex={0} role="region" aria-label="Users">

                  <table className="w-full text-sm text-left">

                    <thead className="bg-gray-50 text-gray-600">

                      <tr>
                        <th className="px-5 py-4">
                          Employee
                        </th>

                        <th className="px-5 py-4">
                          Email
                        </th>

                        <th className="px-5 py-4">
                          Role
                        </th>

                        <th className="px-5 py-4">
                          Status
                        </th>

                        <th className="px-5 py-4">
                          Joined Date
                        </th>

                        <th className="px-5 py-4">
                          Actions
                        </th>
                      </tr>

                    </thead>

                    <tbody className="divide-y divide-gray-100">

                      {loading ? (

                        <tr>
                          <td
                            colSpan="6"
                            className="text-center py-12 text-gray-500"
                          >
                            Loading users...
                          </td>
                        </tr>

                      ) : error ? (

                        <tr>
                          <td
                            colSpan="6"
                            className="text-center py-12 text-gray-500"
                          >
                            Unable to load users.
                          </td>
                        </tr>

                      ) : filteredUsers.length === 0 ? (

                        <tr>
                          <td
                            colSpan="6"
                            className="text-center py-12 text-gray-500"
                          >
                            No users found.
                          </td>
                        </tr>

                      ) : (

                        filteredUsers.map((user) => (

                          <tr
                            key={user._id || user.id}
                            className="hover:bg-gray-50"
                          >

                            <td className="px-5 py-4">

                              <div className="flex items-center gap-3">

                                <div className="w-10 h-10 rounded-full bg-purple-100 text-purple-700 flex items-center justify-center font-semibold">

                                  {(user.name || "U")
                                    .charAt(0)
                                    .toUpperCase()}

                                </div>

                                <span className="font-medium text-gray-800">
                                  {user.name}
                                </span>

                              </div>

                            </td>

                            <td className="px-5 py-4 text-gray-600">
                              {user.email}
                            </td>

                            <td className="px-5 py-4">

                              <span
                                className={`px-3 py-1 rounded-full text-xs font-medium ${
                                  user.role === "Admin"
                                    ? "bg-purple-100 text-purple-700"
                                    : "bg-blue-100 text-blue-700"
                                }`}
                              >
                                {user.role}
                              </span>

                            </td>

                            <td className="px-5 py-4">

                              <span
                                className={`px-3 py-1 rounded-full text-xs font-medium ${
                                  user.isActive
                                    ? "bg-green-100 text-green-700"
                                    : "bg-red-100 text-red-700"
                                }`}
                              >
                                {user.isActive
                                  ? "Active"
                                  : "Inactive"}
                              </span>

                            </td>

                            <td className="px-5 py-4 text-gray-600 whitespace-nowrap">

                              {user.createdAt
                                ? new Date(
                                    user.createdAt
                                  ).toLocaleDateString("en-IN")
                                : "—"}

                            </td>

                            <td className="px-5 py-4">

                              {user.role === "Employee" ? (

                                <div className="flex items-center gap-2">

                                  <button
                                    onClick={() =>
                                      openEditModal(user)
                                    }
                                    disabled={saving}
                                    title="Edit employee"
                                    className="p-2 rounded-lg text-blue-600 hover:bg-blue-50 disabled:opacity-50"
                                  >
                                    <Pencil size={18} />
                                  </button>

                                  <button
                                    onClick={() =>
                                      toggleEmployeeStatus(user)
                                    }
                                    disabled={saving}
                                    title={
                                      user.isActive
                                        ? "Deactivate employee"
                                        : "Activate employee"
                                    }
                                    className={`p-2 rounded-lg disabled:opacity-50 ${
                                      user.isActive
                                        ? "text-red-600 hover:bg-red-50"
                                        : "text-green-600 hover:bg-green-50"
                                    }`}
                                  >

                                    {user.isActive ? (
                                      <UserX size={19} />
                                    ) : (
                                      <UserCheck size={19} />
                                    )}

                                  </button>

                                </div>

                              ) : (

                                <span className="text-xs text-gray-400">
                                  Protected
                                </span>

                              )}

                            </td>

                          </tr>

                        ))

                      )}

                    </tbody>

                  </table>

                </div>

                {/* TABLE FOOTER */}

                <div className="p-4 border-t border-gray-200 text-sm text-gray-500">

                  Showing {filteredUsers.length} of{" "}
                  {users.length} users

                </div>

              </div>

            </>

          )}

        </main>
        <PageFooter />

      </div>

      {/* ADD / EDIT EMPLOYEE MODAL */}

      {showModal && (

        <ModalFrame label="User details" onDismiss={closeModal} busy={saving}>

          <div
            aria-labelledby="employee-modal-title"
            className="bg-white rounded-xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto"
          >

            {/* MODAL HEADER */}

            <div className="flex items-center justify-between p-5 border-b border-gray-200">

              <div>

                <h2
                  id="employee-modal-title"
                  className="text-xl font-semibold text-gray-900"
                >
                  {editingUser
                    ? "Edit Employee"
                    : "Add Employee"}
                </h2>

                <p className="text-sm text-gray-500 mt-1">

                  {editingUser
                    ? "Update employee account details."
                    : "Create a new employee account."}

                </p>

              </div>

              <button
                onClick={closeModal}
                disabled={saving}
                aria-label="Close dialog"
                className="text-gray-500 hover:text-gray-800"
              >
                <X size={23} />
              </button>

            </div>

            {/* EMPLOYEE FORM */}

            <form
              onSubmit={handleSubmit}
              className="p-5 space-y-5"
            >

              {formError && (
                <div className="bg-red-50 border border-red-200 text-red-700 p-3 rounded-lg text-sm">
                  {formError}
                </div>
              )}

              <div>

                <label
                  htmlFor="employee-name"
                  className="block text-sm font-medium text-gray-700 mb-2"
                >
                  Full Name
                </label>

                <input
                  id="employee-name"
                  type="text"
                  name="name"
                  value={formData.name}
                  onChange={handleChange}
                  placeholder="Enter employee name"
                  required
                  disabled={saving}
                  className="w-full border border-gray-300 rounded-lg px-4 py-3 outline-none focus:ring-2 focus:ring-purple-500"
                />

              </div>

              <div>

                <label
                  htmlFor="employee-email"
                  className="block text-sm font-medium text-gray-700 mb-2"
                >
                  Email Address
                </label>

                <input
                  id="employee-email"
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  placeholder="employee@example.com"
                  required
                  disabled={saving}
                  className="w-full border border-gray-300 rounded-lg px-4 py-3 outline-none focus:ring-2 focus:ring-purple-500"
                />

              </div>

              {!editingUser && (

                <div>

                  <label
                    htmlFor="employee-password"
                    className="block text-sm font-medium text-gray-700 mb-2"
                  >
                    Initial Password
                  </label>

                  <input
                    id="employee-password"
                    type="password"
                    name="password"
                    value={formData.password}
                    onChange={handleChange}
                    placeholder="Minimum 8 characters"
                    minLength={8}
                    autoComplete="new-password"
                    required
                    disabled={saving}
                    className="w-full border border-gray-300 rounded-lg px-4 py-3 outline-none focus:ring-2 focus:ring-purple-500"
                  />

                  <p className="text-xs text-gray-500 mt-2">
                    Employee should change this password
                    after first login.
                  </p>

                </div>

              )}

              <div>

                <label
                  htmlFor="employee-role"
                  className="block text-sm font-medium text-gray-700 mb-2"
                >
                  Role
                </label>

                <input
                  id="employee-role"
                  type="text"
                  value="Employee"
                  readOnly
                  className="w-full bg-gray-100 border border-gray-200 rounded-lg px-4 py-3 text-gray-500"
                />

              </div>

              <div className="bg-purple-50 border border-purple-100 rounded-lg p-3">

                <p className="text-sm text-purple-700">
                  Employee accounts can access their own
                  CRM records. Administrator permissions
                  are restricted.
                </p>

              </div>

              {/* MODAL BUTTONS */}

              <div className="flex justify-end gap-3 pt-2">

                <button
                  type="button"
                  onClick={closeModal}
                  disabled={saving}
                  className="px-5 py-2.5 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-100"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-lg font-medium disabled:opacity-50"
                >
                  {saving
                    ? "Saving..."
                    : editingUser
                    ? "Save Changes"
                    : "Create Employee"}
                </button>

              </div>

            </form>

          </div>

        </ModalFrame>

      )}

    </div>
  );
}

export default UserManagement;