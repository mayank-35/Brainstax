import { useState, useRef } from "react";
import { Eye, EyeOff, ShieldCheck } from "lucide-react";
import { useNavigate } from "react-router-dom";
import axios from "axios";

import "./Login.css";
import hero from "../assets/Rectangle 72.png";
import logo from "../assets/Group.png";

// ========================================
// API CONFIGURATION
// ========================================

const BASE_URL = (
  import.meta.env.VITE_API_URL ||
  "http://localhost:5000"
)
  .replace(/\/+$/, "")
  .replace(/\/api$/, "");

export default function Login() {
  const navigate = useNavigate();

  const loginInProgress = useRef(false);

  const [showPassword, setShowPassword] =
    useState(false);

  const [email, setEmail] = useState("");

  const [password, setPassword] = useState("");

  const [rememberMe, setRememberMe] =
    useState(false);

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");

  const [helpMessage, setHelpMessage] =
    useState(false);

  // ========================================
  // LOGIN HANDLER
  // ========================================

  const handleLogin = async (e) => {
    e.preventDefault();

    if (loginInProgress.current) {
      return;
    }

    setError("");
    setHelpMessage(false);

    const normalizedEmail =
      email.trim().toLowerCase();

    // Validate email

    if (
      !normalizedEmail ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
        normalizedEmail
      )
    ) {
      setError("Please enter a valid email address.");
      return;
    }

    // Validate password

    if (!password) {
      setError("Please enter your password.");
      return;
    }

    if (
      new TextEncoder().encode(password).length > 72
    ) {
      setError("Invalid password.");
      return;
    }

    loginInProgress.current = true;
    setLoading(true);

    try {
      const response = await axios.post(
        `${BASE_URL}/api/auth/login`,

        {
          email: normalizedEmail,
          password,
        },

        {
          timeout: 15000,
        }
      );

      const data = response.data;

      if (
        !data.success ||
        !data.token ||
        !data.user
      ) {
        setError(
          "Login failed. Please try again."
        );

        return;
      }

      // Validate account information

      if (
        !["Admin", "Employee"].includes(
          data.user.role
        ) ||
        data.user.isActive !== true ||
        !data.user.organizationId
      ) {
        setError(
          "Your account is not authorized to access this CRM."
        );

        return;
      }

      // Clear previous sessions

      localStorage.removeItem("token");
      localStorage.removeItem("user");

      sessionStorage.removeItem("token");
      sessionStorage.removeItem("user");

      // Select session storage

      const storage = rememberMe
        ? localStorage
        : sessionStorage;

      storage.setItem(
        "token",
        data.token
      );

      storage.setItem(
        "user",
        JSON.stringify(data.user)
      );

      setPassword("");

      // Redirect to dashboard

      navigate("/dashboard", {
        replace: true,
      });

    } catch (err) {
      const status = err.response?.status;

      const message =
        err.response?.data?.message;

      if (status === 429) {
        setError(
          message ||
          "Too many login attempts. Please try again after 15 minutes."
        );

      } else if (status === 401) {
        setError(
          message ||
          "Invalid email or password."
        );

      } else if (status === 403) {
        setError(
          message ||
          "Your account does not have access. Contact your administrator."
        );

      } else if (status === 400) {
        setError(
          message ||
          "Please enter valid login details."
        );

      } else if (err.code === "ECONNABORTED") {
        setError(
          "Connection timed out. Please try again."
        );

      } else if (!err.response) {
        setError(
          "Unable to connect to server. Please check your connection."
        );

      } else {
        setError(
          "Something went wrong. Please try again."
        );
      }

    } finally {
      loginInProgress.current = false;
      setLoading(false);
    }
  };

  // ========================================
  // LOGIN PAGE
  // ========================================

  return (
    <div className="signin-page min-h-dvh flex bg-white lg:p-6">

      {/* Left Side Image */}

      <div className="relative hidden w-[41.38%] overflow-hidden rounded-3xl lg:block">

        <img
          src={hero}
          alt=""
          className="absolute inset-0 size-full object-cover"
        />

      </div>

      {/* Right Side Login Form */}

      <div className="flex min-w-0 flex-1 items-center justify-center px-6 py-8 md:px-12">

        <div className="w-full max-w-[480px]">

          {/* Company Logo */}

          <img
            src={logo}
            alt="Brainstax Logo"
            className="mx-auto mb-10 h-auto w-[200px] lg:mb-14 lg:w-[248px]"
          />

          {/* Heading */}

          <h1 className="mb-7 text-center text-2xl font-medium text-gray-900">
            Sign In
          </h1>

          <p className="sr-only">
            Welcome back! Sign in to your Brainstax CRM account.
          </p>

          {/* Error Message */}

          {error && (
            <div
              role="alert"
              className="bg-red-50 border border-red-200 text-red-600 rounded-lg p-3 mb-5 text-sm"
            >
              {error}
            </div>
          )}

          {/* Login Form */}

          <form onSubmit={handleLogin}>

            {/* Email */}

            <label
              htmlFor="login-email"
              className="block text-sm font-medium mb-2"
            >
              Email Address
            </label>

            <input
              id="login-email"
              type="email"
              placeholder="Enter your email"
              value={email}
              onChange={(e) =>
                setEmail(e.target.value)
              }
              autoComplete="username"
              maxLength={254}
              disabled={loading}
              required
              className="w-full border border-gray-300 rounded-lg p-3 mb-5 outline-none focus:border-purple-700 focus:ring-2 focus:ring-purple-100 disabled:bg-gray-50"
            />

            {/* Password */}

            <label
              htmlFor="login-password"
              className="block text-sm font-medium mb-2"
            >
              Password
            </label>

            <div className="relative">

              <input
                id="login-password"
                type={
                  showPassword
                    ? "text"
                    : "password"
                }
                placeholder="Enter your password"
                value={password}
                onChange={(e) =>
                  setPassword(e.target.value)
                }
                autoComplete="current-password"
                disabled={loading}
                required
                className="w-full border border-gray-300 rounded-lg p-3 pr-12 outline-none focus:border-purple-700 focus:ring-2 focus:ring-purple-100 disabled:bg-gray-50"
              />

              <button
                type="button"
                aria-label={
                  showPassword
                    ? "Hide password"
                    : "Show password"
                }
                onClick={() =>
                  setShowPassword(
                    !showPassword
                  )
                }
                className="absolute right-4 top-3.5 text-gray-500"
              >

                {showPassword ? (
                  <EyeOff size={20} />
                ) : (
                  <Eye size={20} />
                )}

              </button>

            </div>

            {/* Remember Me and Password Help */}

            <div className="my-4 flex flex-wrap items-center justify-between gap-3 text-sm">

              <label className="flex items-center gap-2">

                <input
                  type="checkbox"
                  checked={rememberMe}
                  disabled={loading}
                  onChange={(e) =>
                    setRememberMe(
                      e.target.checked
                    )
                  }
                  className="accent-purple-700"
                />

                Keep me logged in

              </label>

              <button
                type="button"
                onClick={() =>
                  setHelpMessage(
                    !helpMessage
                  )
                }
                className="text-purple-700 hover:text-purple-800 font-medium"
              >
                Forgot Password?
              </button>

            </div>

            {/* Password Help Message */}

            {helpMessage && (
              <div
                role="status"
                className="bg-purple-50 border border-purple-200 rounded-lg p-3 mb-5 text-sm text-purple-800"
              >
                Please contact your system administrator
                for assistance with your password or
                account access.
              </div>
            )}

            {/* Login Button */}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#6a0dad] hover:bg-[#57088e] text-white rounded-lg py-3 font-semibold transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
            >

              {loading ? (
                <span className="flex items-center justify-center gap-2">

                  <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />

                  Signing In...

                </span>
              ) : (
                "Sign In"
              )}

            </button>

          </form>

          {/* Divider */}

          <div className="flex items-center gap-4 my-7">

            <hr className="flex-1 border-gray-200" />

            <span className="text-gray-400 text-xs uppercase tracking-wider">
              Authorized Access
            </span>

            <hr className="flex-1 border-gray-200" />

          </div>

          {/* Internal CRM Notice */}

          <div className="bg-gray-50 border border-gray-200 rounded-xl p-4">

            <div className="flex items-start gap-3">

              <div className="bg-purple-100 text-purple-700 rounded-lg p-2 shrink-0">

                <ShieldCheck size={22} />

              </div>

              <div>

                <h3 className="text-sm font-semibold text-gray-800">
                  Brainstax Internal CRM
                </h3>

                <p className="text-xs text-gray-500 leading-relaxed mt-1">
                  This system is intended for authorized
                  company personnel only. Contact your
                  administrator if you need an account
                  or assistance with access.
                </p>

              </div>

            </div>

          </div>

          {/* Footer */}

          <p className="signin-footer text-center text-xs text-gray-500 mt-8">
            © {new Date().getFullYear()} Brainstax.
            All rights reserved.
          </p>

        </div>

      </div>

    </div>
  );
}