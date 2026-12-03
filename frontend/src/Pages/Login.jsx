
import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import hero from "../assets/Rectangle 72.png";
import logo from "../assets/Group.png";

export default function Login() {
  const navigate = useNavigate();

  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await axios.post(
        `${import.meta.env.VITE_API_URL}/api/auth/login`,
        {
          email: email.trim(),
          password,
        }
      );

      if (response.data.success && response.data.token) {
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        sessionStorage.removeItem("token");
        sessionStorage.removeItem("user");

        const storage = rememberMe
          ? localStorage
          : sessionStorage;

        storage.setItem("token", response.data.token);

        storage.setItem(
          "user",
          JSON.stringify(response.data.user)
        );

        navigate("/dashboard", { replace: true });
      } else {
        setError("Login failed. Please try again.");
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to connect to server. Please try again."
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
          className="w-full h-screen object-cover"
        />
      </div>

      {/* Right Side Login Form */}

      <div className="w-full lg:w-1/2 flex items-center justify-center p-8">

        <div className="w-full max-w-md">

          <img
            src={logo}
            alt="Brainstax Logo"
            className="w-[200px] h-auto mb-10"
          />

          <h2 className="text-3xl font-semibold text-gray-900">
            Sign In
          </h2>

          <p className="text-gray-500 mt-2 mb-8">
            Welcome back! Please enter your details.
          </p>

          {error && (
            <div
              role="alert"
              className="bg-red-50 border border-red-200 text-red-600 rounded-lg p-3 mb-5 text-sm"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleLogin}>

            <label className="block text-sm font-medium mb-2">
              Email Address
            </label>

            <input
              type="email"
              placeholder="Enter your email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
              className="w-full border border-gray-300 rounded-lg p-3 mb-5 outline-none focus:border-purple-700"
            />

            <label className="block text-sm font-medium mb-2">
              Password
            </label>

            <div className="relative">

              <input
                type={showPassword ? "text" : "password"}
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
                className="w-full border border-gray-300 rounded-lg p-3 pr-12 outline-none focus:border-purple-700"
              />

              <button
                type="button"
                aria-label={
                  showPassword
                    ? "Hide password"
                    : "Show password"
                }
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

            <div className="flex justify-between items-center my-5 text-sm">

              <label className="flex items-center gap-2">

                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="accent-purple-700"
                />

                Keep me logged in

              </label>

              <button
                type="button"
                className="text-purple-700"
                onClick={() =>
                  alert("Forgot Password - Coming Soon")
                }
              >
                Forgot Password?
              </button>

            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-purple-700 hover:bg-purple-800 text-white rounded-lg py-3 font-semibold disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {loading ? "Signing In..." : "Sign In"}
            </button>

          </form>

          <div className="flex items-center gap-4 my-6">

            <hr className="flex-1 border-gray-200" />

            <span className="text-gray-400 text-sm">
              OR
            </span>

            <hr className="flex-1 border-gray-200" />

          </div>

          <button
            type="button"
            onClick={() =>
              alert("Google Sign In - Coming Soon")
            }
            className="w-full border border-gray-300 rounded-lg py-3 flex items-center justify-center gap-3"
          >

            <span className="text-blue-600 font-bold text-xl">
              G
            </span>

            Sign in with Google

          </button>

          <p className="text-center text-sm text-gray-500 mt-6">

            Don't have an account?{" "}

            <button
              type="button"
              onClick={() => navigate("/register")}
              className="text-purple-700 font-semibold"
            >
              Create Account
            </button>

          </p>

          <p className="text-center text-xs text-gray-400 mt-12">
            © 2026 Brainstax. All rights reserved.
          </p>

        </div>

      </div>

    </div>
  );
}
