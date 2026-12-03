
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
} from "lucide-react";

import { NavLink, useNavigate } from "react-router-dom";

export default function Sidebar() {
  const navigate = useNavigate();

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
  ];

  return (
    <aside className="w-20 bg-gradient-to-b from-[#650ba3] to-[#410775] text-white h-screen sticky top-0 flex flex-col items-center py-6 shrink-0">

      <div className="text-4xl font-bold mb-6">
        b
      </div>

      <nav className="flex flex-col gap-2 flex-1 min-h-0 overflow-y-auto">

        {menu.map(({ name, icon: Icon, path }) => (

          <NavLink
            key={name}
            to={path}
            title={name}
            aria-label={name}
            className={({ isActive }) =>
              `p-3 rounded-lg hover:bg-white/20 ${
                isActive
                  ? "bg-white text-purple-800"
                  : ""
              }`
            }
          >
            <Icon size={22} />
          </NavLink>

        ))}

      </nav>

      <div className="mt-auto pt-4 flex flex-col gap-6">

        <button title="Settings" disabled>
          <Settings size={22} />
        </button>

        <button
          type="button"
          onClick={handleLogout}
          title="Logout"
          aria-label="Logout"
          className="hover:text-red-300 transition-colors cursor-pointer"
        >
          <LogOut size={22} />
        </button>

      </div>

    </aside>
  );
}
