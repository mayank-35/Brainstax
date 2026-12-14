import { useEffect, useState } from "react";
import {
  Navigate,
  Outlet,
  useLocation,
} from "react-router-dom";

import axios from "axios";

const BASE_URL = (
  import.meta.env.VITE_API_URL ||
  "http://localhost:5000"
)
  .replace(/\/+$/, "")
  .replace(/\/api$/, "");

export default function ProtectedRoute() {
  const location = useLocation();

  const [status, setStatus] = useState("loading");
  const [user, setUser] = useState(null);

  useEffect(() => {
    let cancelled = false;

    const storage = sessionStorage.getItem("token")
      ? sessionStorage
      : localStorage;

    const token = storage.getItem("token");

    if (!token) {
      setStatus("unauthorized");
      return;
    }

    const verifySession = async () => {
      try {
        const response = await axios.get(
          `${BASE_URL}/api/auth/profile`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        if (cancelled) return;

        const currentUser = response.data.user;

        if (
          !response.data.success ||
          !currentUser ||
          currentUser.isActive !== true
        ) {
          setStatus("unauthorized");
          return;
        }

        // Validate user role

        if (
          !["Admin", "Employee"].includes(
            currentUser.role
          )
        ) {
          setStatus("unauthorized");
          return;
        }

        // Refresh stored user details

        storage.setItem(
          "user",
          JSON.stringify(currentUser)
        );

        setUser(currentUser);

        setStatus("authorized");

      } catch (error) {
        if (cancelled) return;

        if (
          error.response?.status === 401 ||
          error.response?.status === 403
        ) {
          localStorage.removeItem("token");
          localStorage.removeItem("user");

          sessionStorage.removeItem("token");
          sessionStorage.removeItem("user");

          setStatus("unauthorized");

        } else {
          setStatus("error");
        }
      }
    };

    verifySession();

    return () => {
      cancelled = true;
    };

  }, []);

  // ========================================
  // LOADING SCREEN
  // ========================================

  if (status === "loading") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">

        <div className="text-center">

          <div className="w-12 h-12 border-4 border-purple-200 border-t-purple-700 rounded-full animate-spin mx-auto mb-4"></div>

          <p className="text-purple-700 font-medium">
            Verifying your session...
          </p>

        </div>

      </div>
    );
  }

  // ========================================
  // CONNECTION ERROR
  // ========================================

  if (status === "error") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">

        <div className="bg-white rounded-xl shadow-sm border p-8 text-center">

          <h2 className="text-xl font-bold text-gray-800">
            Connection Error
          </h2>

          <p className="text-gray-500 mt-2 mb-5">
            Unable to verify your session.
            Please check your connection.
          </p>

          <button
            onClick={() => window.location.reload()}
            className="bg-purple-600 hover:bg-purple-700 text-white px-5 py-2.5 rounded-lg"
          >
            Try Again
          </button>

        </div>

      </div>
    );
  }

  // ========================================
  // UNAUTHORIZED USER
  // ========================================

  if (status === "unauthorized" || !user) {
    return <Navigate to="/" replace />;
  }

  // ========================================
  // ADMIN ONLY ROUTES
  // ========================================

  const adminOnlyRoutes = [
    "/user-management",
  ];

  const isAdminOnlyRoute = adminOnlyRoutes.some(
    (path) =>
      location.pathname.toLowerCase() === path ||
      location.pathname.toLowerCase().startsWith(
        `${path}/`
      )
  );

  if (
    isAdminOnlyRoute &&
    user.role !== "Admin"
  ) {
    return (
      <Navigate
        to="/dashboard"
        replace
      />
    );
  }

  // ========================================
  // AUTHORIZED USER
  // ========================================

  return <Outlet context={{ user }} />;
}