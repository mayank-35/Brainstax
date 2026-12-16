import { useEffect, useRef } from "react";

import {
  LayoutDashboard,
  ClipboardCheck,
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

import {
  NavLink,
  useNavigate,
  useLocation,
} from "react-router-dom";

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

// ========================================
// MAIN SIDEBAR
// ========================================

export default function Sidebar() {
  const navigate = useNavigate();
  const location = useLocation();

  const navRef = useRef(null);

  const currentUser = getCurrentUser();

  const isAdmin = currentUser?.role === "Admin";

  // ========================================
  // KEEP ACTIVE MODULE VISIBLE
  // ========================================

  useEffect(() => {
    const nav = navRef.current;

    if (!nav) return;

    const activeLink = nav.querySelector(
      '[aria-current="page"]'
    );

    if (!activeLink) return;

    const navRect = nav.getBoundingClientRect();
    const linkRect = activeLink.getBoundingClientRect();

    if (linkRect.top < navRect.top) {
      nav.scrollTop -= navRect.top - linkRect.top;
    } else if (linkRect.bottom > navRect.bottom) {
      nav.scrollTop += linkRect.bottom - navRect.bottom;
    }
  }, [location.pathname]);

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
      name: "Proforma Invoices",
      icon: Receipt,
      path: "/proformas",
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
      name: "Companies",
      icon: Users,
      path: "/companies",
    },
    {
      name: "Contact Book",
      icon: ContactRound,
      path: "/contacts",
    },
    {
      name: "My Tasks",
      icon: ClipboardCheck,
      path: "/tasks",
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

  // ========================================
  // NAVIGATION STYLING
  // ========================================

  const linkClass = ({ isActive }) =>
    `flex items-center justify-center
     w-12 h-12 shrink-0 rounded-xl
     cursor-pointer transition-colors duration-200
     focus-visible:outline focus-visible:outline-2
     focus-visible:outline-white
     ${
       isActive
         ? "bg-white text-purple-800 shadow-sm"
         : "text-white hover:bg-white/20"
     }`;

  // ========================================
  // SIDEBAR UI
  // ========================================

  return (
    <aside
      className="
        w-20
        h-screen h-[100dvh]
        sticky top-0
        shrink-0
        flex flex-col items-center
        bg-gradient-to-b
        from-[#650ba3] to-[#410775]
        text-white
        overflow-hidden
      "
    >
      {/* Logo */}

      <div className="w-full h-20 shrink-0 flex items-center justify-center">
        <NavLink
          to="/dashboard"
          title="Brainstax Dashboard"
          aria-label="Brainstax Dashboard"
          className="text-4xl font-bold select-none"
        >
          b
        </NavLink>
      </div>

      {/* Main Navigation */}

      <nav
        ref={navRef}
        aria-label="Main navigation"
        className="
          w-full
          flex-1 min-h-0
          flex flex-col items-center
          gap-2 py-2
          overflow-y-auto
          overflow-x-hidden
          overscroll-contain
          [scrollbar-width:none]
          [-ms-overflow-style:none]
          [&::-webkit-scrollbar]:hidden
        "
      >
        {menu.map(({ name, icon: Icon, path }) => (
          <NavLink
            key={name}
            to={path}
            title={name}
            aria-label={name}
            className={linkClass}
          >
            <Icon
              size={22}
              strokeWidth={1.9}
              className="shrink-0"
            />
          </NavLink>
        ))}
      </nav>

      {/* Bottom Navigation */}

      <div
        className="
          w-full shrink-0
          flex flex-col items-center
          gap-2
          pt-3 pb-4
          border-t border-white/10
          bg-[#410775]/30
        "
      >
        {/* Settings */}

        <NavLink
          to="/settings"
          title="Settings"
          aria-label="Settings"
          className={linkClass}
        >
          <Settings
            size={22}
            strokeWidth={1.9}
          />
        </NavLink>

        {/* Logout */}

        <button
          type="button"
          onClick={handleLogout}
          title="Logout"
          aria-label="Logout"
          className="
            w-12 h-12 shrink-0
            flex items-center justify-center
            rounded-xl
            text-white
            hover:bg-white/20
            hover:text-red-300
            transition-colors duration-200
            cursor-pointer
            focus-visible:outline
            focus-visible:outline-2
            focus-visible:outline-white
          "
        >
          <LogOut
            size={22}
            strokeWidth={1.9}
          />
        </button>
      </div>
    </aside>
  );
}