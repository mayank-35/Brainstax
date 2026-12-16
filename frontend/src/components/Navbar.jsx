import { useEffectEvent, useState, useEffect, useRef } from "react";
import {
  useNavigate,
  useOutletContext,
} from "react-router-dom";
import axios from "axios";

import {
  Search,
  Bell,
  ChevronDown,
  UserRound,
  Settings,
  Lock,
  LogOut,
  LayoutDashboard,
  Users,
  ChartNoAxesCombined,
  ShoppingCart,
  Receipt,
  Truck,
  PackageCheck,
  ContactRound,
  Ticket,
  AlertCircle,
  Clock,
  X,
  FileText,
  RotateCcw,
  ShieldCheck,
  Building2,
  IndianRupee,
} from "lucide-react";

// API Configuration

const BASE_URL = (
  import.meta.env.VITE_API_URL ||
  "http://localhost:5000"
)
  .replace(/\/+$/, "")
  .replace(/\/api$/, "");

const API_URL = `${BASE_URL}/api/dashboard`;

// Application Modules

const modules = [
  {
    name: "Dashboard",
    path: "/dashboard",
    icon: LayoutDashboard,
  },
  {
    name: "Leads",
    path: "/leads",
    icon: Users,
  },
  {
    name: "Lead Overview",
    path: "/lead-overview",
    icon: ChartNoAxesCombined,
  },
  {
    name: "Sales Quotations",
    path: "/quotations",
    icon: FileText,
  },
  {
    name: "Sales Orders",
    path: "/sales-orders",
    icon: ShoppingCart,
  },
  {
    name: "Sales Billing",
    path: "/sales-billing",
    icon: Receipt,
  },
  {
    name: "Sales Returns",
    path: "/sales-returns",
    icon: RotateCcw,
  },
  {
    name: "Rental Orders",
    path: "/rental-orders",
    icon: Truck,
  },
  {
    name: "Rental Movement",
    path: "/rental-movement",
    icon: PackageCheck,
  },
  {
    name: "Contacts",
    path: "/contacts",
    icon: ContactRound,
  },
  {
    name: "Service Tickets",
    path: "/service-tickets",
    icon: Ticket,
  },
  {
    name: "User Management",
    path: "/user-management",
    icon: ShieldCheck,
    adminOnly: true,
  },
  {
    name: "Settings",
    path: "/settings",
    icon: Settings,
  },
];

// Get Active Storage

function getActiveStorage() {
  if (sessionStorage.getItem("token")) {
    return sessionStorage;
  }

  if (localStorage.getItem("token")) {
    return localStorage;
  }

  return null;
}

// Get Stored User

function getStoredUser() {
  try {
    const storage = getActiveStorage();

    if (!storage) return null;

    const storedUser = storage.getItem("user");

    return storedUser
      ? JSON.parse(storedUser)
      : null;
  } catch {
    return null;
  }
}

// Authentication Configuration

function getAuthConfig() {
  return {
    headers: {
      Authorization: `Bearer ${
        sessionStorage.getItem("token") ||
        localStorage.getItem("token")
      }`,
    },
  };
}

export default function Navbar() {
  const navigate = useNavigate();

  // Verified User from ProtectedRoute

  const { user: verifiedUser } =
    useOutletContext() || {};

  const [user, setUser] = useState(
    () => verifiedUser || getStoredUser()
  );

  const isAdmin =
    verifiedUser?.role === "Admin";

  const role =
    verifiedUser?.role || "User";

  const organizationName =
    verifiedUser?.organizationName ||
    "Organization";

  const [search, setSearch] = useState("");

  const [activeMenu, setActiveMenu] =
    useState(null);

  const [notifications, setNotifications] =
    useState([]);

  const [
    notificationLoading,
    setNotificationLoading,
  ] = useState(true);

  const [
    notificationError,
    setNotificationError,
  ] = useState("");

  const navbarRef = useRef(null);

  const notificationRequestRef =
    useRef(null);

  // Role-Based Module Access

  const accessibleModules = modules.filter(
    (module) =>
      !module.adminOnly || isAdmin
  );

  const filteredModules =
    accessibleModules.filter((module) =>
      module.name
        .toLowerCase()
        .includes(search.trim().toLowerCase())
    );

  // Update User Information

  useEffect(() => {
    const updateUser = () => {
      const storedUser = getStoredUser();

      if (!storedUser) {
        setUser(null);
        return;
      }

      const verifiedId =
        verifiedUser?.id ||
        verifiedUser?._id;

      const storedId =
        storedUser.id ||
        storedUser._id;

      if (
        verifiedId &&
        String(verifiedId) !== String(storedId)
      ) {
        navigate("/", { replace: true });
        return;
      }

      setUser({
        ...verifiedUser,
        name: storedUser.name,
        email: storedUser.email,
      });
    };

    window.addEventListener(
      "userUpdated",
      updateUser
    );

    window.addEventListener(
      "storage",
      updateUser
    );

    return () => {
      window.removeEventListener(
        "userUpdated",
        updateUser
      );

      window.removeEventListener(
        "storage",
        updateUser
      );
    };
  }, [verifiedUser, navigate]);

  // Close Dropdown on Outside Click

  useEffect(() => {
    function handleOutsideClick(event) {
      if (
        navbarRef.current &&
        !navbarRef.current.contains(
          event.target
        )
      ) {
        setActiveMenu(null);
      }
    }

    function handleEscape(event) {
      if (event.key === "Escape") {
        setActiveMenu(null);
      }
    }

    document.addEventListener(
      "mousedown",
      handleOutsideClick
    );

    document.addEventListener(
      "keydown",
      handleEscape
    );

    return () => {
      document.removeEventListener(
        "mousedown",
        handleOutsideClick
      );

      document.removeEventListener(
        "keydown",
        handleEscape
      );
    };
  }, []);

  // Fetch Notifications

  function fetchNotifications() {
    setNotificationLoading(true);
    setNotificationError("");
    return requestNotifications();
  }

  async function requestNotifications() {
    notificationRequestRef.current?.abort();

    const controller =
      new AbortController();

    notificationRequestRef.current =
      controller;

    try {
      const response = await axios.get(
        API_URL,
        {
          ...getAuthConfig(),
          signal: controller.signal,
        }
      );

      if (controller.signal.aborted) {
        return;
      }

      const data = response.data;

      const summary = data.summary || {};

      const invoices =
        data.salesBilling || [];

      const tickets =
        data.serviceTickets || [];

      const rentals =
        data.rentalOrders || [];

      const quotations =
        data.quotations || [];

      const salesOrders =
        data.salesOrders || [];

      const salesReturns =
        data.salesReturns || [];

      const now = new Date();

      const today = [
        now.getFullYear(),
        String(
          now.getMonth() + 1
        ).padStart(2, "0"),
        String(
          now.getDate()
        ).padStart(2, "0"),
      ].join("-");

      // Pending Payments

      const pendingInvoices =
        invoices.filter(
          (item) =>
            item.status !== "Paid" &&
            item.status !== "Cancelled"
        );

      const overdueInvoices =
        pendingInvoices.filter(
          (item) =>
            item.dueDate &&
            String(item.dueDate).slice(
              0,
              10
            ) < today
        );

      const upcomingInvoices =
        pendingInvoices.filter(
          (item) =>
            !item.dueDate ||
            String(item.dueDate).slice(
              0,
              10
            ) >= today
        );

      // Pending Service Tickets

      const pendingTickets =
        tickets.filter(
          (item) =>
            ![
              "Resolved",
              "Closed",
              "Cancelled",
            ].includes(item.status)
        );

      // Overdue Rentals

      const overdueRentals =
        rentals.filter(
          (item) =>
            item.status === "Overdue" ||
            (
              item.status === "Active" &&
              item.endDate &&
              String(item.endDate).slice(
                0,
                10
              ) < today
            )
        );

      // Pending Quotation Approvals

      const pendingQuotations =
        quotations.filter(
          (item) =>
            item.status === "Sent"
        ).length;

      // Pending Sales Order Approvals

      const pendingSalesOrders =
        Number(
          summary.pendingSalesOrders ??
          salesOrders.filter(
            (item) =>
              item.approvalStatus ===
              "Pending Approval"
          ).length
        );

      // Pending Sales Return Approvals

      const pendingReturns =
        Number(
          summary.pendingReturns ??
          salesReturns.filter(
            (item) =>
              item.approvalStatus ===
              "Pending Approval"
          ).length
        );

      // Pending Refunds

      const pendingRefunds =
        Number(
          summary.pendingRefunds ??
          salesReturns.filter(
            (item) =>
              item.approvalStatus ===
                "Approved" &&
              item.refundStatus ===
                "Pending"
          ).length
        );

      // Rejected Sales Orders

      const rejectedSalesOrders =
        Number(
          summary.rejectedSalesOrders ??
          salesOrders.filter(
            (item) =>
              item.approvalStatus ===
              "Rejected"
          ).length
        );

      // Rejected Sales Returns

      const rejectedReturns =
        Number(
          summary.rejectedReturns ??
          salesReturns.filter(
            (item) =>
              item.approvalStatus ===
              "Rejected"
          ).length
        );

      const items = [];

      // Admin Approval Notifications

      if (isAdmin) {
        if (pendingQuotations > 0) {
          items.push({
            id: "quotation-approvals",
            title: "Quotation Approvals",
            message:
              `${pendingQuotations} quotation(s) require your approval.`,
            path: "/quotations",
            icon: FileText,
            type: "warning",
          });
        }

        if (pendingSalesOrders > 0) {
          items.push({
            id: "sales-order-approvals",
            title: "Sales Order Approvals",
            message:
              `${pendingSalesOrders} sales order(s) require your approval.`,
            path: "/sales-orders",
            icon: ShieldCheck,
            type: "warning",
          });
        }

        if (pendingReturns > 0) {
          items.push({
            id: "return-approvals",
            title: "Sales Return Approvals",
            message:
              `${pendingReturns} return request(s) require your approval.`,
            path: "/sales-returns",
            icon: RotateCcw,
            type: "warning",
          });
        }

        if (pendingRefunds > 0) {
          items.push({
            id: "pending-refunds",
            title: "Pending Refunds",
            message:
              `${pendingRefunds} approved return(s) are awaiting refund confirmation.`,
            path: "/sales-returns",
            icon: IndianRupee,
            type: "warning",
          });
        }
      }

      // Employee Notifications

      if (!isAdmin) {
        if (pendingQuotations > 0) {
          items.push({
            id: "my-pending-quotations",
            title: "Quotations Awaiting Approval",
            message:
              `${pendingQuotations} of your quotation(s) are awaiting admin approval.`,
            path: "/quotations",
            icon: FileText,
            type: "info",
          });
        }

        if (pendingSalesOrders > 0) {
          items.push({
            id: "my-pending-orders",
            title: "Orders Awaiting Approval",
            message:
              `${pendingSalesOrders} of your order(s) are awaiting admin approval.`,
            path: "/sales-orders",
            icon: Clock,
            type: "info",
          });
        }

        if (pendingReturns > 0) {
          items.push({
            id: "my-pending-returns",
            title: "Returns Awaiting Approval",
            message:
              `${pendingReturns} of your return request(s) are awaiting admin approval.`,
            path: "/sales-returns",
            icon: RotateCcw,
            type: "info",
          });
        }

        if (rejectedSalesOrders > 0) {
          items.push({
            id: "my-rejected-orders",
            title: "Rejected Sales Orders",
            message:
              `${rejectedSalesOrders} of your sales order(s) are rejected. Review them before resubmission.`,
            path: "/sales-orders",
            icon: AlertCircle,
            type: "danger",
          });
        }

        if (rejectedReturns > 0) {
          items.push({
            id: "my-rejected-returns",
            title: "Rejected Sales Returns",
            message:
              `${rejectedReturns} of your return request(s) are rejected.`,
            path: "/sales-returns",
            icon: AlertCircle,
            type: "danger",
          });
        }

        if (pendingRefunds > 0) {
          items.push({
            id: "my-pending-refunds",
            title: "Refunds Awaiting Confirmation",
            message:
              `${pendingRefunds} of your approved return(s) are awaiting refund confirmation.`,
            path: "/sales-returns",
            icon: IndianRupee,
            type: "info",
          });
        }
      }

      // Common Notifications

      if (upcomingInvoices.length > 0) {
        items.push({
          id: "pending-invoices",
          title: "Pending Payments",
          message:
            `${upcomingInvoices.length} invoice(s) awaiting payment.`,
          path: "/sales-billing",
          icon: Receipt,
          type: "warning",
        });
      }

      if (overdueInvoices.length > 0) {
        items.push({
          id: "overdue-invoices",
          title: "Overdue Invoices",
          message:
            `${overdueInvoices.length} invoice(s) past their due date.`,
          path: "/sales-billing",
          icon: AlertCircle,
          type: "danger",
        });
      }

      if (pendingTickets.length > 0) {
        items.push({
          id: "pending-tickets",
          title: "Pending Service Tickets",
          message:
            `${pendingTickets.length} service ticket(s) require attention.`,
          path: "/service-tickets",
          icon: Ticket,
          type: "info",
        });
      }

      if (overdueRentals.length > 0) {
        items.push({
          id: "overdue-rentals",
          title: "Overdue Rental Orders",
          message:
            `${overdueRentals.length} rental order(s) are overdue.`,
          path: "/rental-orders",
          icon: Clock,
          type: "danger",
        });
      }

      setNotifications(items);

    } catch (error) {
      if (
        axios.isCancel(error) ||
        controller.signal.aborted
      ) {
        return;
      }

      setNotifications([]);

      if (
        [401, 403].includes(
          error.response?.status
        )
      ) {
        setNotificationError(
          "Your session or access permissions are no longer valid. Please login again."
        );

        return;
      }

      setNotificationError(
        error.response?.data?.message ||
        "Unable to load notifications."
      );

    } finally {
      if (!controller.signal.aborted) {
        setNotificationLoading(false);
      }
    }
  }

  const loadNotifications = useEffectEvent(requestNotifications);

  useEffect(() => {
    loadNotifications();

    return () => {
      notificationRequestRef.current?.abort();
    };
  }, [verifiedUser]);

  // Navigate to Module

  function openPage(path) {
    if (
      path === "/user-management" &&
      !isAdmin
    ) {
      setActiveMenu(null);
      return;
    }

    setActiveMenu(null);
    setSearch("");

    navigate(path);
  }

  // Logout

  function handleLogout() {
    if (
      !window.confirm(
        "Are you sure you want to logout?"
      )
    ) {
      return;
    }

    notificationRequestRef.current?.abort();

    localStorage.removeItem("token");
    localStorage.removeItem("user");

    sessionStorage.removeItem("token");
    sessionStorage.removeItem("user");

    setUser(null);
    setNotifications([]);
    setActiveMenu(null);

    navigate("/", { replace: true });
  }

  // Toggle Notification Dropdown

  function toggleNotifications() {
    if (
      activeMenu === "notifications"
    ) {
      setActiveMenu(null);
    } else {
      setActiveMenu("notifications");
      fetchNotifications();
    }
  }

  // Profile Menu Items

  const profileMenu = [
    {
      name: "My Profile",
      icon: UserRound,
      path: "/settings",
    },
    {
      name: "Account Settings",
      icon: Settings,
      path: "/settings",
    },
    {
      name: "Change Password",
      icon: Lock,
      path: "/settings#change-password",
    },
    ...(isAdmin
      ? [
          {
            name: "User Management",
            icon: ShieldCheck,
            path: "/user-management",
          },
        ]
      : []),
  ];

  return (
    <header
      ref={navbarRef}
      className="min-h-18 bg-white border-b border-gray-200 flex items-center justify-between gap-4 px-4 md:px-6 py-3 relative z-40"
    >

      {/* GLOBAL SEARCH */}

      <div className="relative w-40 sm:w-64 md:w-80">

        <div className="flex items-center gap-3 bg-gray-50 border border-gray-200 rounded-lg px-4 py-2">

          <Search
            size={19}
            className="text-gray-400 shrink-0"
          />

          <input
            type="text"
            placeholder="Search modules..."
            aria-label="Search modules"
            value={search}
            onFocus={() =>
              setActiveMenu("search")
            }
            onChange={(event) => {
              setSearch(event.target.value);
              setActiveMenu("search");
            }}
            onKeyDown={(event) => {
              if (
                event.key === "Enter" &&
                search.trim() &&
                filteredModules.length > 0
              ) {
                openPage(
                  filteredModules[0].path
                );
              }
            }}
            className="bg-transparent outline-none w-full text-sm"
          />

          {search && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setSearch("")}
              className="text-gray-400 cursor-pointer"
            >
              <X size={16} />
            </button>
          )}

        </div>

        {activeMenu === "search" && (
          <div className="absolute top-full mt-2 left-0 w-64 sm:w-full bg-white border border-gray-200 rounded-xl shadow-xl overflow-hidden z-50">

            <p className="px-4 py-3 text-xs font-semibold text-gray-400 border-b border-gray-100">
              SEARCH MODULES
            </p>

            <div className="max-h-80 overflow-y-auto">

              {filteredModules.length === 0 ? (
                <p className="p-5 text-center text-sm text-gray-500">
                  No matching modules found.
                </p>
              ) : (
                filteredModules.map(
                  ({
                    name,
                    path,
                    icon: Icon,
                  }) => (
                    <button
                      key={path}
                      type="button"
                      onClick={() =>
                        openPage(path)
                      }
                      className="w-full flex items-center gap-3 px-4 py-3 text-sm text-left hover:bg-purple-50 cursor-pointer"
                    >
                      <Icon
                        size={18}
                        className="text-purple-700"
                      />

                      {name}
                    </button>
                  )
                )
              )}

            </div>

          </div>
        )}

      </div>

      {/* RIGHT SECTION */}

      <div className="flex items-center gap-3 md:gap-5">

        {/* ORGANIZATION INFORMATION */}

        <div className="hidden lg:flex items-center gap-2 border-r border-gray-200 pr-5">

          <div className="w-9 h-9 bg-purple-50 rounded-lg flex items-center justify-center">

            <Building2
              size={19}
              className="text-purple-700"
            />

          </div>

          <div>

            <p className="text-xs text-gray-400">
              Organization
            </p>

            <p className="text-sm font-semibold text-gray-700">
              {organizationName}
            </p>

          </div>

        </div>

        {/* NOTIFICATIONS */}

        <div className="relative">

          <button
            type="button"
            aria-label="Notifications"
            aria-expanded={
              activeMenu === "notifications"
            }
            onClick={toggleNotifications}
            className="relative text-gray-600 hover:text-purple-700 cursor-pointer"
          >

            <Bell size={24} />

            {notifications.length > 0 && (
              <span className="absolute -top-2 -right-2 min-w-5 h-5 px-1 rounded-full bg-red-500 text-white text-xs flex items-center justify-center">

                {notifications.length}

              </span>
            )}

          </button>

          {activeMenu === "notifications" && (
            <div className="absolute right-0 top-10 w-72 sm:w-96 bg-white border border-gray-200 rounded-xl shadow-xl z-50 overflow-hidden">

              <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">

                <div>

                  <h3 className="font-semibold">
                    Notifications
                  </h3>

                  <p className="text-xs text-gray-500 mt-1">
                    {notifications.length} alert categories
                  </p>

                </div>

                <button
                  type="button"
                  onClick={fetchNotifications}
                  disabled={notificationLoading}
                  className="text-xs text-purple-700 cursor-pointer disabled:opacity-50"
                >
                  Refresh
                </button>

              </div>

              <div className="max-h-96 overflow-y-auto">

                {notificationLoading ? (
                  <p className="p-6 text-sm text-center text-purple-700">
                    Loading notifications...
                  </p>

                ) : notificationError ? (
                  <p className="p-6 text-sm text-center text-red-600">
                    {notificationError}
                  </p>

                ) : notifications.length === 0 ? (
                  <div className="p-8 text-center">

                    <Bell
                      size={32}
                      className="mx-auto text-gray-300 mb-3"
                    />

                    <p className="text-sm text-gray-500">
                      No new alerts.
                    </p>

                  </div>

                ) : (
                  notifications.map(
                    ({
                      id,
                      title,
                      message,
                      path,
                      icon: Icon,
                      type,
                    }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() =>
                          openPage(path)
                        }
                        className="w-full flex items-start gap-3 p-4 border-b border-gray-100 text-left hover:bg-gray-50 cursor-pointer"
                      >

                        <div
                          className={`p-2.5 rounded-lg shrink-0 ${
                            type === "danger"
                              ? "bg-red-100 text-red-600"
                              : type === "warning"
                              ? "bg-orange-100 text-orange-600"
                              : "bg-purple-100 text-purple-700"
                          }`}
                        >

                          <Icon size={20} />

                        </div>

                        <div>

                          <p className="text-sm font-semibold">
                            {title}
                          </p>

                          <p className="text-xs text-gray-500 mt-1 leading-relaxed">
                            {message}
                          </p>

                        </div>

                      </button>
                    )
                  )
                )}

              </div>

            </div>
          )}

        </div>

        {/* PROFILE DROPDOWN */}

        <div className="relative">

          <button
            type="button"
            aria-label="Profile menu"
            aria-expanded={
              activeMenu === "profile"
            }
            onClick={() =>
              setActiveMenu(
                activeMenu === "profile"
                  ? null
                  : "profile"
              )
            }
            className="flex items-center gap-3 cursor-pointer"
          >

            <div className="w-10 h-10 rounded-full bg-purple-100 flex items-center justify-center shrink-0">

              <UserRound className="text-purple-700" />

            </div>

            <div className="hidden sm:block text-left">

              <p className="text-sm font-semibold">
                {user?.name || "User"}
              </p>

              <div className="flex items-center gap-2 mt-1">

                <span
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                    isAdmin
                      ? "bg-purple-100 text-purple-700"
                      : "bg-blue-100 text-blue-700"
                  }`}
                >
                  {role}
                </span>

              </div>

            </div>

            <ChevronDown
              size={16}
              className={`transition-transform ${
                activeMenu === "profile"
                  ? "rotate-180"
                  : ""
              }`}
            />

          </button>

          {activeMenu === "profile" && (
            <div className="absolute right-0 top-14 w-72 bg-white border border-gray-200 rounded-xl shadow-xl overflow-hidden z-50">

              {/* User Information */}

              <div className="px-5 py-4 border-b border-gray-100 bg-purple-50">

                <div className="flex items-center gap-3 mb-3">

                  <div className="w-11 h-11 rounded-full bg-purple-200 flex items-center justify-center shrink-0">

                    <UserRound
                      size={23}
                      className="text-purple-700"
                    />

                  </div>

                  <div className="min-w-0">

                    <p className="font-semibold text-sm break-words">
                      {user?.name || "User"}
                    </p>

                    <p className="text-xs text-gray-500 mt-1 break-all">
                      {user?.email || ""}
                    </p>

                  </div>

                </div>

                {/* User Role */}

                <div className="flex items-center justify-between mt-3">

                  <span className="text-xs text-gray-500">
                    Account Role
                  </span>

                  <span
                    className={`flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full ${
                      isAdmin
                        ? "bg-purple-200 text-purple-800"
                        : "bg-blue-100 text-blue-700"
                    }`}
                  >

                    {isAdmin ? (
                      <ShieldCheck size={13} />
                    ) : (
                      <UserRound size={13} />
                    )}

                    {role}

                  </span>

                </div>

                {/* Organization */}

                <div className="flex items-center gap-2 mt-3 pt-3 border-t border-purple-100">

                  <Building2
                    size={16}
                    className="text-purple-700 shrink-0"
                  />

                  <div>

                    <p className="text-xs text-gray-500">
                      Organization
                    </p>

                    <p className="text-sm font-medium text-gray-700 break-words">
                      {organizationName}
                    </p>

                    {verifiedUser?.organizationCode && (
                      <p className="text-[10px] text-gray-400 mt-0.5">
                        {verifiedUser.organizationCode}
                      </p>
                    )}

                  </div>

                </div>

              </div>

              {/* Profile Menu */}

              {profileMenu.map(
                ({
                  name,
                  icon: Icon,
                  path,
                }) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() =>
                      openPage(path)
                    }
                    className="w-full flex items-center gap-3 px-5 py-3 text-sm text-gray-700 hover:bg-purple-50 cursor-pointer"
                  >

                    <Icon
                      size={18}
                      className="text-purple-700"
                    />

                    {name}

                  </button>
                )
              )}

              {/* Logout */}

              <div className="border-t border-gray-100">

                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full flex items-center gap-3 px-5 py-3 text-sm text-red-600 hover:bg-red-50 cursor-pointer"
                >

                  <LogOut size={18} />

                  Logout

                </button>

              </div>

            </div>
          )}

        </div>

      </div>

    </header>
  );
}