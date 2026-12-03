
import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";

import hero from "../assets/Rectangle 72.png";
import logo from "../assets/Group.png";

export default function Register() {
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
  });

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleChange = (e) => {
    setForm({
      ...form,
      [e.target.name]: e.target.value,
    });
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setError("");

    if (form.password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    if (form.password !== form.confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const response = await axios.post(
        `${import.meta.env.VITE_API_URL}/api/auth/register`,
        {
          name: form.name.trim(),
          email: form.email.trim(),
          password: form.password,
        }
      );

      if (response.data.success) {
        alert("Account created successfully. Please sign in.");
        navigate("/", { replace: true });
      } else {
        setError("Registration failed. Please try again.");
      }

    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to connect to server."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex bg-white">

      {/* Left Side Image */}

      <div className="hidden lg:block w-1/2 relative">

        <img
          src={hero}
          alt="Brainstax Background"
          className="w-full h-screen sticky top-0 object-cover"
        />

      </div>

      {/* Registration Form */}

      <div className="w-full lg:w-1/2 flex items-center justify-center p-8">

        <div className="w-full max-w-md">

          <img
            src={logo}
            alt="Brainstax Logo"
            className="w-[200px] h-auto mb-8"
          />

          <h2 className="text-3xl font-semibold text-gray-900">
            Create Account
          </h2>

          <p className="text-gray-500 mt-2 mb-6">
            Enter your details to get started with Brainstax.
          </p>

          {error && (
            <div
              role="alert"
              className="bg-red-50 border border-red-200 text-red-600 rounded-lg p-3 mb-5 text-sm"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleRegister}>

            <label className="block text-sm font-medium mb-2">
              Full Name
            </label>

            <input
              type="text"
              name="name"
              placeholder="Enter your full name"
              value={form.name}
              onChange={handleChange}
              autoComplete="name"
              required
              className="w-full border border-gray-300 rounded-lg p-3 mb-4 outline-none focus:border-purple-700"
            />

            <label className="block text-sm font-medium mb-2">
              Email Address
            </label>

            <input
              type="email"
              name="email"
              placeholder="Enter your email"
              value={form.email}
              onChange={handleChange}
              autoComplete="email"
              required
              className="w-full border border-gray-300 rounded-lg p-3 mb-4 outline-none focus:border-purple-700"
            />

            <label className="block text-sm font-medium mb-2">
              Password
            </label>

            <div className="relative">

              <input
                type={showPassword ? "text" : "password"}
                name="password"
                placeholder="Create a password"
                value={form.password}
                onChange={handleChange}
                autoComplete="new-password"
                required
                minLength={8}
                className="w-full border border-gray-300 rounded-lg p-3 pr-12 outline-none focus:border-purple-700"
              />

              <button
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-4 top-3.5 text-gray-500"
              >
                {showPassword ? (
                  <EyeOff size={20} />
                ) : (
                  <Eye size={20} />
                )}
              </button>

            </div>

            <p className="text-xs text-gray-400 mt-2 mb-4">
              Password must contain at least 8 characters.
            </p>

            <label className="block text-sm font-medium mb-2">
              Confirm Password
            </label>

            <input
              type={showPassword ? "text" : "password"}
              name="confirmPassword"
              placeholder="Confirm your password"
              value={form.confirmPassword}
              onChange={handleChange}
              autoComplete="new-password"
              required
              className="w-full border border-gray-300 rounded-lg p-3 mb-6 outline-none focus:border-purple-700"
            />

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-purple-700 hover:bg-purple-800 text-white rounded-lg py-3 font-semibold disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {loading ? "Creating Account..." : "Create Account"}
            </button>

          </form>

          <p className="text-center text-sm text-gray-500 mt-6">

            Already have an account?{" "}

            <Link
              to="/"
              className="text-purple-700 font-semibold"
            >
              Sign In
            </Link>

          </p>

          <p className="text-center text-xs text-gray-400 mt-10">
            © 2026 Brainstax. All rights reserved.
          </p>

        </div>

      </div>

    </div>
  );
}
