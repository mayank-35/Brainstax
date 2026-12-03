
import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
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
} from "lucide-react";

/* const API_URL = `${import.meta.env.VITE_API_URL}/api/dashboard`; */

const modules = [
  { name: "Dashboard", path: "/dashboard", icon: LayoutDashboard },
  { name: "Leads", path: "/leads", icon: Users },
  { name: "Lead Overview", path: "/lead-overview", icon: ChartNoAxesCombined },
  { name: "Sales Orders", path: "/sales-orders", icon: ShoppingCart },
  { name: "Sales Billing", path: "/sales-billing", icon: Receipt },
  { name: "Rental Orders", path: "/rental-orders", icon: Truck },
  { name: "Rental Movement", path: "/rental-movement", icon: PackageCheck },
  { name: "Contacts", path: "/contacts", icon: ContactRound },
  { name: "Service Tickets", path: "/service-tickets", icon: Ticket },
  { name: "Settings", path: "/settings", icon: Settings },
];

function getStoredUser() {
  try {
    const storedUser = localStorage.getItem("token")
      ? localStorage.getItem("user")
      : sessionStorage.getItem("user");

    return storedUser ? JSON.parse(storedUser) : null;
  } catch {
    return null;
  }
}

function getAuthConfig() {
  return {
    headers: {
      Authorization: `Bearer ${
        localStorage.getItem("token") ||
        sessionStorage.getItem("token")
      }`,
    },
  };
}

export default function Navbar() {
  const navigate = useNavigate();

  const [user, setUser] = useState(getStoredUser);
  const [search, setSearch] = useState("");
  const [activeMenu, setActiveMenu] = useState(null);

  const [notifications, setNotifications] = useState([]);
  const [notificationLoading, setNotificationLoading] = useState(false);
  const [notificationError, setNotificationError] = useState("");

  const navbarRef = useRef(null);

  const filteredModules = modules.filter((module) =>
    module.name.toLowerCase().includes(search.trim().toLowerCase())
  );

  // Update user information
  useEffect(() => {
    const updateUser = () => {
      setUser(getStoredUser());
    };

    window.addEventListener("userUpdated", updateUser);
    window.addEventListener("storage", updateUser);

    updateUser();

    return () => {
      window.removeEventListener("userUpdated", updateUser);
      window.removeEventListener("storage", updateUser);
    };
  }, []);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleOutsideClick(event) {
      if (
        navbarRef.current &&
        !navbarRef.current.contains(event.target)
      ) {
        setActiveMenu(null);
      }
    }

    function handleEscape(event) {
      if (event.key === "Escape") {
        setActiveMenu(null);
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  // Fetch notifications from database
  async function fetchNotifications() {
    setNotificationLoading(true);
    setNotificationError("");

    try {
      const response = await axios.get(
        API_URL,
        getAuthConfig()
      );

      const data = response.data;

      const invoices = data.salesBilling || [];
      const tickets = data.serviceTickets || [];
      const rentals = data.rentalOrders || [];

      const now = new Date();

      const today = [
        now.getFullYear(),
        String(now.getMonth() + 1).padStart(2, "0"),
        String(now.getDate()).padStart(2, "0"),
      ].join("-");

      const pendingInvoices = invoices.filter(
        (item) =>
          item.status !== "Paid" &&
          item.status !== "Cancelled"
      );

      const overdueInvoices = pendingInvoices.filter(
        (item) =>
          item.dueDate &&
          String(item.dueDate).slice(0, 10) < today
      );

      const upcomingInvoices = pendingInvoices.filter(
        (item) =>
          !item.dueDate ||
          String(item.dueDate).slice(0, 10) >= today
      );

      const pendingTickets = tickets.filter(
        (item) =>
          !["Resolved", "Closed", "Cancelled"].includes(item.status)
      );

      const overdueRentals = rentals.filter(
        (item) =>
          item.status === "Overdue" ||
          (
            item.status === "Active" &&
            item.endDate &&
            String(item.endDate).slice(0, 10) < today
          )
      );

      const items = [];

      if (upcomingInvoices.length > 0) {
        items.push({
          id: "pending-invoices",
          title: "Pending Payments",
          message: `${upcomingInvoices.length} invoice(s) awaiting payment.`,
          path: "/sales-billing",
          icon: Receipt,
          type: "warning",
        });
      }

      if (overdueInvoices.length > 0) {
        items.push({
          id: "overdue-invoices",
          title: "Overdue Invoices",
          message: `${overdueInvoices.length} invoice(s) past their due date.`,
          path: "/sales-billing",
          icon: AlertCircle,
          type: "danger",
        });
      }

      if (pendingTickets.length > 0) {
        items.push({
          id: "pending-tickets",
          title: "Pending Service Tickets",
          message: `${pendingTickets.length} service ticket(s) require attention.`,
          path: "/service-tickets",
          icon: Ticket,
          type: "info",
        });
      }

      if (overdueRentals.length > 0) {
        items.push({
          id: "overdue-rentals",
          title: "Overdue Rental Orders",
          message: `${overdueRentals.length} rental order(s) are overdue.`,
          path: "/rental-orders",
          icon: Clock,
          type: "danger",
        });
      }

      setNotifications(items);
    } catch (error) {
      setNotificationError(
        error.response?.data?.message ||
        "Unable to load notifications."
      );
    } finally {
      setNotificationLoading(false);
    }
  }

  useEffect(() => {
    fetchNotifications();
  }, []);

  function openPage(path) {
    setActiveMenu(null);
    setSearch("");
    navigate(path);
  }

  function handleLogout() {
    if (!window.confirm("Are you sure you want to logout?")) {
      return;
    }

    localStorage.removeItem("token");
    localStorage.removeItem("user");

    sessionStorage.removeItem("token");
    sessionStorage.removeItem("user");

    navigate("/", { replace: true });
  }

  function toggleNotifications() {
    if (activeMenu === "notifications") {
      setActiveMenu(null);
    } else {
      setActiveMenu("notifications");
      fetchNotifications();
    }
  }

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
            onFocus={() => setActiveMenu("search")}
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
                openPage(filteredModules[0].path);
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
                  ({ name, path, icon: Icon }) => (

                    <button
                      key={path}
                      type="button"
                      onClick={() => openPage(path)}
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

        {/* NOTIFICATIONS */}

        <div className="relative">

          <button
            type="button"
            aria-label="Notifications"
            aria-expanded={activeMenu === "notifications"}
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
                    ({ id, title, message, path, icon: Icon, type }) => (

                      <button
                        key={id}
                        type="button"
                        onClick={() => openPage(path)}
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
            aria-expanded={activeMenu === "profile"}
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

              <p className="text-xs text-gray-400">
                {user?.email || ""}
              </p>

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

            <div className="absolute right-0 top-14 w-64 bg-white border border-gray-200 rounded-xl shadow-xl overflow-hidden z-50">

              <div className="px-5 py-4 border-b border-gray-100 bg-purple-50">

                <p className="font-semibold text-sm">
                  {user?.name || "User"}
                </p>

                <p className="text-xs text-gray-500 mt-1 break-all">
                  {user?.email || ""}
                </p>

              </div>

              {[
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
              ].map(({ name, icon: Icon, path }) => (

                <button
                  key={name}
                  type="button"
                  onClick={() => openPage(path)}
                  className="w-full flex items-center gap-3 px-5 py-3 text-sm text-gray-700 hover:bg-purple-50 cursor-pointer"
                >

                  <Icon
                    size={18}
                    className="text-purple-700"
                  />

                  {name}

                </button>

              ))}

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
