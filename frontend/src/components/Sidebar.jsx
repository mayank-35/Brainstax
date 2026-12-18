import logo from "../assets/Group.png";
import { useLayoutEffect, useEffect, useRef, useState } from "react";

import {
  Plus,
  ClipboardList,
  Truck,
  ContactRound,
  Settings,
  LogOut,
  UserRound,
  ArrowRightToLine,
  ChevronRight,
  ShieldCheck,
  Users,
  FileText,
  ShoppingCart,
  Receipt,
  RotateCcw,
  PackageCheck,
  Building2,
  Ticket,
  ChartNoAxesCombined,
  ClipboardCheck,
} from "lucide-react";

import {
  NavLink,
  useNavigate,
  useLocation,
} from "react-router-dom";

// ========================================
// CURRENT USER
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

    return storedUser ? JSON.parse(storedUser) : null;
  } catch {
    return null;
  }
}

// ========================================
// BRAINSTAX LOGO
// ========================================

function BrainstaxLogo({ expanded }) {
  return (
    <span className={expanded ? "w-[154px]" : "w-[21px] overflow-hidden"}>
      <img src={logo} alt="" width="154" height="38"
        className="block h-[38px] w-[154px] max-w-none brightness-0 invert" />
    </span>
  );
}

// Filled glyphs follow the dashboard artwork.
function ModuleIcon({ id, icon: Icon }) {
  if (id === "sales") {
    return (
      <svg width="20" height="22" viewBox="0 0 20 22" aria-hidden="true">
        <path fill="currentColor" fillRule="evenodd" d="M4 3h3a3.2 3.2 0 0 1 6 0h3q2 0 2 2v14q0 2-2 2H4q-2 0-2-2V5q0-2 2-2M8 4h4a2 2 0 0 0-4 0M6 10v1.5h8V10zm0 4v1.5h7V14z" />
      </svg>
    );
  }
  if (id === "contacts") {
    return (
      <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" fill="currentColor">
        <circle cx="6" cy="8" r="3.3" />
        <path d="M1 15a5 5 0 0 1 10 0zM11 6h8v1.4h-8zm1 3h7v1.4h-7zm1 3h5v1.4h-5z" />
      </svg>
    );
  }
  return <Icon size={18} strokeWidth={2.3} className="shrink-0" />;
}

// ========================================
// NAVIGATION GROUPS
// ========================================

const navigationGroups = [
  {
    id: "sales",
    name: "Sales Module",
    icon: ClipboardList,
    items: [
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
        name: "Quotations",
        path: "/quotations",
        icon: FileText,
      },
      {
        name: "Orders",
        path: "/sales-orders",
        icon: ShoppingCart,
      },
      {
        name: "Company / Customers List",
        path: "/companies",
        icon: Building2,
      },
      {
        name: "Proforma Invoice",
        path: "/proformas",
        icon: Receipt,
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
    ],
  },
  {
    id: "rental",
    name: "Rental Module",
    icon: Truck,
    items: [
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
    ],
  },
  {
    id: "contacts",
    name: "Contacts",
    icon: Users,
    items: [
      {
        name: "Companies",
        path: "/companies",
        icon: Building2,
      },
      {
        name: "Contact Book",
        path: "/contacts",
        icon: ContactRound,
      },
    ],
  },
  {
    id: "crm",
    name: "CRM",
    icon: ContactRound,
    items: [
      {
        name: "My Tasks",
        path: "/tasks",
        icon: ClipboardCheck,
      },
      {
        name: "Service Tickets",
        path: "/service-tickets",
        icon: Ticket,
      },
    ],
  },
];

// ========================================
// QUICK LINKS
// ========================================

const quickLinks = [
  {
    name: "Lead Management",
    path: "/leads",
  },
  {
    name: "Quotations",
    path: "/quotations",
  },
  {
    name: "Sales Orders",
    path: "/sales-orders",
  },
  {
    name: "Rental Orders",
    path: "/rental-orders",
  },
  {
    name: "Companies",
    path: "/companies",
  },
  {
    name: "My Tasks",
    path: "/tasks",
  },
  {
    name: "Service Tickets",
    path: "/service-tickets",
  },
];

// ========================================
// SIDEBAR COMPONENT
// ========================================

export default function Sidebar() {
  const navigate = useNavigate();
  const location = useLocation();

  const sidebarRef = useRef(null);
  const popupRef = useRef(null);
  const closeTimer = useRef(null);

  const [expanded, setExpanded] = useState(false);
  const [menu, setMenu] = useState(null);

  const openMenu =
    menu?.pathname === location.pathname
      ? menu.id
      : null;

  const menuTop = menu?.top || 0;

  const currentUser = getCurrentUser();
  const isAdmin = currentUser?.role === "Admin";

  const groups = [
    ...navigationGroups,
    ...(isAdmin
      ? [
          {
            id: "administration",
            name: "Administration",
            icon: ShieldCheck,
            items: [
              {
                name: "User Management",
                path: "/user-management",
                icon: ShieldCheck,
              },
            ],
          },
        ]
      : []),
  ];

  const activeMenu = groups.find(
    (group) => group.id === openMenu
  );

  // ========================================
  // ACTIVE ROUTE
  // ========================================

  const isRouteActive = (path) =>
    location.pathname === path ||
    location.pathname.startsWith(`${path}/`);

  // ========================================
  // MENU CONTROLS
  // ========================================

  const clearCloseTimer = () => {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };

  const closeMenu = () => {
    clearCloseTimer();
    setMenu(null);
  };

  const scheduleClose = () => {
    clearCloseTimer();

    closeTimer.current = setTimeout(() => {
      setMenu(null);
    }, 220);
  };

  const showMenu = (id, event) => {
    clearCloseTimer();

    const sidebarRect =
      sidebarRef.current?.getBoundingClientRect();

    const buttonRect =
      event.currentTarget.getBoundingClientRect();

    if (!sidebarRect) return;

    setMenu({
      id,
      top: buttonRect.top - sidebarRect.top,
      pathname: location.pathname,
    });
  };

  const toggleMenu = (id, event) => {
    clearCloseTimer();

    if (openMenu === id) {
      closeMenu();
    } else {
      showMenu(id, event);
    }
  };

  // ========================================
  // OUTSIDE CLICK AND ESCAPE
  // ========================================

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (
        sidebarRef.current &&
        !sidebarRef.current.contains(event.target)
      ) {
        if (closeTimer.current) {
          clearTimeout(closeTimer.current);
        }

        setMenu(null);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        if (closeTimer.current) {
          clearTimeout(closeTimer.current);
        }

        setMenu(null);
      }
    };

    document.addEventListener(
      "pointerdown",
      handleOutsideClick
    );

    document.addEventListener(
      "keydown",
      handleKeyDown
    );

    return () => {
      document.removeEventListener(
        "pointerdown",
        handleOutsideClick
      );

      document.removeEventListener(
        "keydown",
        handleKeyDown
      );

      if (closeTimer.current) {
        clearTimeout(closeTimer.current);
      }
    };
  }, []);

  // ========================================
  // POPUP POSITION
  // ========================================

  useLayoutEffect(() => {
    const popup = popupRef.current;
    if (!openMenu || !popup) return;

    const adjustPosition = () => {
      const limit = window.innerHeight - popup.offsetHeight - 12;
      popup.style.top = Math.max(12, Math.min(menuTop, limit)) + "px";
    };
    adjustPosition();
    const observer = new ResizeObserver(adjustPosition);
    observer.observe(popup);
    window.addEventListener("resize", adjustPosition);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", adjustPosition);
    };
  }, [openMenu, menuTop]);

  // ========================================
  // LOGOUT
  // ========================================

  const handleLogout = () => {
    const confirmed = window.confirm(
      "Are you sure you want to logout?"
    );

    if (!confirmed) return;

    localStorage.removeItem("token");
    localStorage.removeItem("user");

    sessionStorage.removeItem("token");
    sessionStorage.removeItem("user");

    closeMenu();

    navigate("/", { replace: true });
  };

  // ========================================
  // STYLES
  // ========================================

  const buttonClass = (active = false) =>
    `
      flex items-center shrink-0
      h-[38px] [@media(max-height:480px)]:h-8 rounded-[6px]
      cursor-pointer
      transition-colors duration-150
      focus-visible:outline
      focus-visible:outline-2
      focus-visible:outline-white

      ${
        expanded
          ? "w-full px-3 gap-3"
          : "w-10 justify-center"
      }

      ${
        active
          ? "bg-white text-[#6A0DAD]"
          : "text-white hover:bg-white/15"
      }
    `;

  const popupLinkClass = ({ isActive }) =>
    `
      block w-full
      px-2.5 py-1.5
      text-[11px] leading-[14px]
      transition-colors

      ${
        isActive
          ? "bg-purple-50 text-[#6A0DAD] font-medium"
          : "text-[#45414A] hover:bg-purple-50 hover:text-[#6A0DAD]"
      }
    `;

  // ========================================
  // SIDEBAR UI
  // ========================================

  return (
    <aside
      ref={sidebarRef}
      className={`
        sticky top-0 z-[60]
        h-screen h-[100dvh]
        shrink-0
        flex flex-col
        text-white

        bg-[#6a0dad]

        transition-[width] duration-200

        ${
          expanded
            ? "w-[210px]"
            : "w-[60px] md:w-[94px]"
        }
      `}
    >
      {/* LOGO */}

      <div
        className={`
          relative h-[78px] [@media(max-height:600px)]:h-14
          shrink-0 flex items-center

          ${
            expanded
              ? "px-4"
              : "justify-center"
          }
        `}
      >
        <NavLink
          to="/dashboard"
          title="Brainstax Dashboard"
          aria-label="Brainstax Dashboard"
          onClick={closeMenu}
          className="flex items-center gap-2"
        >
          <BrainstaxLogo expanded={expanded} />
        </NavLink>

        {/* COLLAPSE / EXPAND */}

        <button
          type="button"
          title={
            expanded
              ? "Collapse sidebar"
              : "Expand sidebar"
          }
          aria-label={
            expanded
              ? "Collapse sidebar"
              : "Expand sidebar"
          }
          aria-expanded={expanded}
          onClick={() => {
            closeMenu();
            setExpanded((previous) => !previous);
          }}
          className="
            absolute -right-[13px] top-[54%] -translate-y-1/2
            z-50 size-[27px]
            flex items-center justify-center
            rounded
            bg-[#f5edff] text-[#6A0DAD]
            cursor-pointer
            hover:bg-purple-50
          "
        >
          <ArrowRightToLine size={22} strokeWidth={1.5} className={expanded ? "rotate-180" : ""} />
        </button>
      </div>

      {/* CREATE NEW */}

      <div
        className={`
          flex shrink-0
          mt-9 mb-14 [@media(max-height:600px)]:my-2

          ${
            expanded
              ? "px-3"
              : "justify-center"
          }
        `}
      >
        <button
          type="button"
          title="Create New"
          aria-label="Create New"
          aria-expanded={openMenu === "create"}
          onClick={(event) =>
            toggleMenu("create", event)
          }
          className={`
            flex items-center
            h-8 md:h-[38px] rounded-md
            border border-white/20
            hover:bg-white/15
            cursor-pointer

            ${
              expanded
                ? "w-full px-3 gap-3"
                : "w-8 md:w-10 justify-center"
            }
          `}
        >
          <Plus size={24} strokeWidth={1.4} />

          {expanded && (
            <>
              <span className="text-xs">
                Create New
              </span>

              <ChevronRight
                size={13}
                className="ml-auto"
              />
            </>
          )}
        </button>
      </div>

      {/* MAIN NAVIGATION */}

      <nav
        aria-label="Main navigation"
        className={`
          flex-1 min-h-0
          flex flex-col gap-1
          overflow-y-auto
          overflow-x-hidden
          overscroll-contain
          [scrollbar-width:none]
          [&::-webkit-scrollbar]:hidden

          ${
            expanded
              ? "px-3"
              : "items-center"
          }
        `}
      >
        {/* DASHBOARD */}

        <NavLink
          to="/dashboard"
          title="Dashboard"
          aria-label="Dashboard"
          onMouseEnter={closeMenu}
          onClick={closeMenu}
          className={({ isActive }) =>
            buttonClass(isActive)
          }
        >
          <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" className="shrink-0">
            <path fill="currentColor" d="M2 9 10 2l8 7v8q0 1-1 1h-5v-5H8v5H3q-1 0-1-1Z" />
          </svg>

          {expanded && (
            <span className="text-xs font-medium">
              Dashboard
            </span>
          )}
        </NavLink>

        {/* GROUPED MODULES */}

        {groups.map(
          ({ id, name, icon: Icon, items }) => {
            const active = items.some((item) =>
              isRouteActive(item.path)
            );

            return (
              <button
                key={id}
                type="button"
                title={name}
                aria-label={name}
                aria-expanded={openMenu === id}
                onMouseEnter={(event) =>
                  showMenu(id, event)
                }
                onMouseLeave={scheduleClose}
                onClick={(event) =>
                  showMenu(id, event)
                }
                className={buttonClass(
                  active || openMenu === id
                )}
              >
                <ModuleIcon id={id} icon={Icon} />

                {expanded && (
                  <>
                    <span className="text-xs text-left">
                      {name}
                    </span>

                    <ChevronRight
                      size={13}
                      className="ml-auto shrink-0"
                    />
                  </>
                )}
              </button>
            );
          }
        )}
      </nav>

      {/* BOTTOM NAVIGATION */}

      <div
        className={`
          shrink-0
          flex flex-col gap-1
          pt-2 pb-5 [@media(max-height:600px)]:py-1

          ${
            expanded
              ? "px-3"
              : "items-center"
          }
        `}
      >
        <NavLink
          to="/settings"
          title="Settings"
          aria-label="Settings"
          onClick={closeMenu}
          className={({ isActive }) =>
            buttonClass(isActive)
          }
        >
          <Settings
            size={17}
            strokeWidth={2.4}
          />

          {expanded && (
            <span className="text-xs">
              Settings
            </span>
          )}
        </NavLink>

        <button
          type="button"
          title="Logout"
          aria-label="Logout"
          onClick={handleLogout}
          className={`${buttonClass()} hover:text-red-200`}
        >
          <LogOut
            size={17}
            strokeWidth={2.4}
          />

          {expanded && (
            <span className="text-xs">
              Logout
            </span>
          )}
        </button>

        <button
          type="button"
          title="My Account"
          aria-label="My Account"
          aria-expanded={openMenu === "account"}
          onClick={(event) =>
            toggleMenu("account", event)
          }
          className={buttonClass(
            openMenu === "account"
          )}
        >
          <UserRound fill="currentColor"
            size={17}
            strokeWidth={2.4}
          />

          {expanded && (
            <span className="text-xs">
              My Account
            </span>
          )}
        </button>
      </div>

      {/* FLOATING SUBMENU */}

      {openMenu && (
        <div
          key={`${openMenu}-${menuTop}`}
          ref={popupRef}
          onMouseEnter={clearCloseTimer}
          onMouseLeave={scheduleClose}
          onFocus={clearCloseTimer}
          style={{
            top: menuTop,
            left: expanded ? "min(100%, calc(100vw - 166px))" : "100%",
          }}
          className="
            absolute z-50
            w-[158px]
            max-h-[calc(100dvh-24px)]
            overflow-y-auto
            rounded-md
            border border-gray-100
            bg-white text-gray-800
            shadow-[0_1px_18px_rgba(0,0,0,0.18)]
            py-1.5
          "
        >
          {/* CREATE MENU */}

          {openMenu === "create" && (
            <>
              <p className="
                px-2.5 py-1 text-[9px] font-medium text-slate-600
              ">
                Create New
              </p>

              {quickLinks.map(({ name, path }) => (
                <NavLink
                  key={path}
                  to={path}
                  className={popupLinkClass}
                  onClick={closeMenu}
                >
                  {name}
                </NavLink>
              ))}
            </>
          )}

          {/* MODULE SUBMENU */}

          {activeMenu && (
            <>
              <p className="
                px-2.5 py-1 text-[9px] font-medium text-slate-600
              ">
                {activeMenu.name}
              </p>

              {activeMenu.items.map(
                ({ name, path }) => (
                  <NavLink
                    key={path}
                    to={path}
                    className={popupLinkClass}
                    onClick={closeMenu}
                  >
                    {name}
                  </NavLink>
                )
              )}
            </>
          )}

          {/* ACCOUNT MENU */}

          {openMenu === "account" && (
            <>
              <div className="
                px-2.5 py-3
                border-b border-gray-100
                mb-1
              ">
                <p className="
                  text-xs font-semibold truncate
                ">
                  {currentUser?.name ||
                    "Brainstax User"}
                </p>

                <p className="
                  text-[10px] text-gray-500
                  truncate mt-1
                ">
                  {currentUser?.email || ""}
                </p>

                <p className="
                  text-[10px]
                  text-purple-700 mt-1
                ">
                  {currentUser?.role || "Employee"}
                </p>
              </div>

              <NavLink
                to="/settings"
                className={popupLinkClass}
                onClick={closeMenu}
              >
                Account Settings
              </NavLink>

              <button
                type="button"
                onClick={handleLogout}
                className="
                  w-full text-left
                  px-2.5 py-2
                  rounded text-xs
                  text-red-600
                  hover:bg-red-50
                  cursor-pointer
                "
              >
                Logout
              </button>
            </>
          )}
        </div>
      )}
    </aside>
  );
}
