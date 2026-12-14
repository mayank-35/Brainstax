import {
  LayoutDashboard,
  Users,
  ShoppingCart,
  Truck,
  ContactRound,
  Ticket,
  Settings,
  LogOut,
  ChartNoAxesCombined,
  PackageCheck,
  Receipt,
  FileText,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";

import { NavLink, useNavigate } from "react-router-dom";

// ========================================
// GET LOGGED-IN USER
// ========================================

function getCurrentUser() {
  try {
    const token =
      sessionStorage.getItem("token") ||
      localStorage.getItem("token");

    if (!token) return null;

    const storedUser = sessionStorage.getItem("token")
      ? sessionStorage.getItem("user")
      : localStorage.getItem("user");

    return storedUser
      ? JSON.parse(storedUser)
      : null;

  } catch {
    return null;
  }
}

export default function Sidebar() {
  const navigate = useNavigate();

  const currentUser = getCurrentUser();

  const isAdmin = currentUser?.role === "Admin";

  // ========================================
  // LOGOUT
  // ========================================

  const handleLogout = () => {
    const confirmLogout = window.confirm(
      "Are you sure you want to logout?"
    );

    if (!confirmLogout) return;

    localStorage.removeItem("token");
    localStorage.removeItem("user");

    sessionStorage.removeItem("token");
    sessionStorage.removeItem("user");

    navigate("/", { replace: true });
  };

  // ========================================
  // NAVIGATION MENU
  // ========================================

  const menu = [
    {
      name: "Dashboard",
      icon: LayoutDashboard,
      path: "/dashboard",
    },
    {
      name: "Leads",
      icon: Users,
      path: "/leads",
    },
    {
      name: "Lead Overview",
      icon: ChartNoAxesCombined,
      path: "/lead-overview",
    },
    {
      name: "Sales Quotations",
      icon: FileText,
      path: "/quotations",
    },
    {
      name: "Sales Orders",
      icon: ShoppingCart,
      path: "/sales-orders",
    },
    {
      name: "Sales Billing",
      icon: Receipt,
      path: "/sales-billing",
    },
    {
      name: "Sales Returns",
      icon: RotateCcw,
      path: "/sales-returns",
    },
    {
      name: "Rental Orders",
      icon: Truck,
      path: "/rental-orders",
    },
    {
      name: "Rental Movement",
      icon: PackageCheck,
      path: "/rental-movement",
    },
    {
      name: "Contacts",
      icon: ContactRound,
      path: "/contacts",
    },
    {
      name: "Service Tickets",
      icon: Ticket,
      path: "/service-tickets",
    },

    // Admin Only Menu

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

  const linkClass = ({ isActive }) =>
    `flex items-center justify-center p-3 rounded-lg cursor-pointer transition-colors ${
      isActive
        ? "bg-white text-purple-800"
        : "hover:bg-white/20"
    }`;

  return (
    <aside className="w-20 bg-gradient-to-b from-[#650ba3] to-[#410775] text-white h-screen sticky top-0 flex flex-col items-center py-6 shrink-0">

      {/* Logo */}

      <div className="text-4xl font-bold mb-6">
        b
      </div>

      {/* Main Navigation */}

      <nav className="flex flex-col gap-2 flex-1 min-h-0 overflow-y-auto">

        {menu.map(({ name, icon: Icon, path }) => (
          <NavLink
            key={name}
            to={path}
            title={name}
            aria-label={name}
            className={linkClass}
          >
            <Icon size={22} />
          </NavLink>
        ))}

      </nav>

      {/* Settings and Logout */}

      <div className="mt-auto pt-4 flex flex-col items-center gap-2">

        <NavLink
          to="/settings"
          title="Settings"
          aria-label="Settings"
          className={linkClass}
        >
          <Settings size={22} />
        </NavLink>

        <button
          type="button"
          onClick={handleLogout}
          title="Logout"
          aria-label="Logout"
          className="p-3 rounded-lg hover:bg-white/20 hover:text-red-300 transition-colors cursor-pointer"
        >
          <LogOut size={22} />
        </button>

      </div>

    </aside>
  );
}