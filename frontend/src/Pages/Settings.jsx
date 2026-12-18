import { PageFooter } from "../components/WorkspaceUI";
import "../workspace.css";
import { useEffectEvent, useState, useEffect } from "react";
import {
  useLocation,
  useNavigate,
  useOutletContext,
} from "react-router-dom";
import axios from "axios";

import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";

import {
  User,
  Mail,
  Lock,
  Shield,
  Eye,
  EyeOff,
  Save,
  Building2,
  ShieldCheck,
  CheckCircle,
  Users,
  ArrowRight,
} from "lucide-react";

// API Configuration

const BASE_URL = (
  import.meta.env.VITE_API_URL ||
  "http://localhost:5000"
)
  .replace(/\/+$/, "")
  .replace(/\/api$/, "");

const API_URL = `${BASE_URL}/api/auth`;

// Active Storage

const getActiveStorage = () => {
  if (sessionStorage.getItem("token")) {
    return sessionStorage;
  }

  if (localStorage.getItem("token")) {
    return localStorage;
  }

  return null;
};

// Authentication Configuration

const getAuthConfig = () => ({
  headers: {
    Authorization: `Bearer ${
      sessionStorage.getItem("token") ||
      localStorage.getItem("token")
    }`,
  },
});

const inputClass =
  "w-full border border-gray-300 rounded-lg px-4 py-3 outline-none focus:border-purple-700 focus:ring-1 focus:ring-purple-700";

const readOnlyClass =
  "w-full border border-gray-200 bg-gray-50 rounded-lg px-4 py-3 text-gray-600 cursor-not-allowed";

export default function Settings() {
  const navigate = useNavigate();

  const { hash, key: locationKey } =
    useLocation();

  const { user: verifiedUser } =
    useOutletContext() || {};

  const isAdmin =
    verifiedUser?.role === "Admin";

  const [profile, setProfile] = useState({
    name: "",
    email: "",
    currentPassword: "",
  });

  const [originalEmail, setOriginalEmail] =
    useState("");

  const [passwords, setPasswords] =
    useState({
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    });

  const [visible, setVisible] =
    useState({});

  const [loading, setLoading] =
    useState(true);

  const [savingProfile, setSavingProfile] =
    useState(false);

  const [savingPassword, setSavingPassword] =
    useState(false);

  const [profileError, setProfileError] =
    useState("");

  const [profileSuccess, setProfileSuccess] =
    useState("");

  const [passwordError, setPasswordError] =
    useState("");

  const [passwordSuccess, setPasswordSuccess] =
    useState("");

  const [userInfo, setUserInfo] =
    useState(null);

  const busy =
    savingProfile || savingPassword;

  // Clear Authentication Session

  function logoutSession(message) {
    sessionStorage.removeItem("token");
    sessionStorage.removeItem("user");

    localStorage.removeItem("token");
    localStorage.removeItem("user");

    if (message) {
      window.alert(message);
    }

    navigate("/", { replace: true });
  }

  // Handle Authentication Errors

  function handleAuthError(err) {
    if (
      err.response?.status === 401 ||
      err.response?.status === 403
    ) {
      logoutSession(
        "Your session or access permissions are no longer valid. Please login again."
      );

      return true;
    }

    return false;
  }

  const endProfileSession = useEffectEvent(logoutSession);
  const handleProfileError = useEffectEvent(handleAuthError);

  // Automatic Scroll to Change Password

  useEffect(() => {
    if (
      !loading &&
      hash === "#change-password"
    ) {
      const section =
        document.getElementById(
          "change-password"
        );

      section?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }
  }, [hash, loading, locationKey]);

  // Fetch Logged-in User Profile

  useEffect(() => {
    const controller =
      new AbortController();

    async function fetchProfile() {
      try {

        const response = await axios.get(
          `${API_URL}/profile`,
          {
            ...getAuthConfig(),
            signal: controller.signal,
          }
        );

        if (controller.signal.aborted) {
          return;
        }

        const user = response.data.user;

        if (!user) {
          setProfileError(
            "Unable to load account information."
          );

          return;
        }

        if (user.isActive === false) {
          endProfileSession(
            "Your account is inactive. Please contact your administrator."
          );

          return;
        }

        setUserInfo(user);

        setOriginalEmail(
          String(user.email || "")
            .trim()
            .toLowerCase()
        );

        setProfile({
          name: user.name || "",
          email: user.email || "",
          currentPassword: "",
        });

        const storage = getActiveStorage();

        if (storage) {
          storage.setItem(
            "user",
            JSON.stringify(user)
          );

          window.dispatchEvent(
            new Event("userUpdated")
          );
        }

      } catch (err) {
        if (
          axios.isCancel(err) ||
          controller.signal.aborted
        ) {
          return;
        }

        if (handleProfileError(err)) {
          return;
        }

        setProfileError(
          err.response?.data?.message ||
          "Unable to fetch profile."
        );

      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    fetchProfile();

    return () => controller.abort();
  }, []);

  // Account Information

  const role =
    userInfo?.role ||
    verifiedUser?.role ||
    "-";

  const organizationName =
    userInfo?.organizationName ||
    verifiedUser?.organizationName ||
    "-";

  const organizationCode =
    userInfo?.organizationCode ||
    verifiedUser?.organizationCode ||
    "-";

  const emailChanged =
    profile.email
      .trim()
      .toLowerCase() !== originalEmail;

  // Toggle Password Visibility

  function toggleVisibility(key) {
    setVisible((old) => ({
      ...old,
      [key]: !old[key],
    }));
  }

  // Update Personal Profile

  async function updateProfile(e) {
    e.preventDefault();

    if (busy || !userInfo) return;

    setProfileError("");
    setProfileSuccess("");

    const name = profile.name.trim();

    const email = profile.email
      .trim()
      .toLowerCase();

    if (!name || !email) {
      setProfileError(
        "Name and email are required."
      );

      return;
    }

    const emailPattern =
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailPattern.test(email)) {
      setProfileError(
        "Please enter a valid email address."
      );

      return;
    }

    if (
      emailChanged &&
      !profile.currentPassword
    ) {
      setProfileError(
        "Current password is required to change email."
      );

      return;
    }

    if (
      emailChanged &&
      !window.confirm(
        "Changing your email may require you to login again. Do you want to continue?"
      )
    ) {
      return;
    }

    setSavingProfile(true);

    try {
      // Only Allowed Profile Fields

      const payload = {
        name,
        email,
        ...(emailChanged
          ? {
              currentPassword:
                profile.currentPassword,
            }
          : {}),
      };

      const response = await axios.put(
        `${API_URL}/profile`,
        payload,
        getAuthConfig()
      );

      const updatedUser =
        response.data.user;

      // Re-login After Email Change

      if (emailChanged) {
        logoutSession(
          "Email updated successfully. Please login using your new email address."
        );

        return;
      }

      if (!updatedUser) {
        setProfileError(
          "Profile update response is incomplete. Please refresh the page."
        );

        return;
      }

      const mergedUser = {
        ...userInfo,
        ...updatedUser,
      };

      setUserInfo(mergedUser);

      setOriginalEmail(
        String(mergedUser.email || "")
          .trim()
          .toLowerCase()
      );

      setProfile({
        name: mergedUser.name || "",
        email: mergedUser.email || "",
        currentPassword: "",
      });

      // Update Stored User

      const storage = getActiveStorage();

      if (storage) {
        storage.setItem(
          "user",
          JSON.stringify(mergedUser)
        );

        // Update Navbar Automatically

        window.dispatchEvent(
          new Event("userUpdated")
        );
      }

      setProfileSuccess(
        response.data.message ||
        "Profile updated successfully."
      );

    } catch (err) {
      if (handleAuthError(err)) {
        return;
      }

      setProfileError(
        err.response?.data?.message ||
        "Unable to update profile."
      );

    } finally {
      setSavingProfile(false);
    }
  }

  // Change Password

  async function changePassword(e) {
    e.preventDefault();

    if (busy || !userInfo) return;

    setPasswordError("");
    setPasswordSuccess("");

    if (!passwords.currentPassword) {
      setPasswordError(
        "Current password is required."
      );

      return;
    }

    if (
      passwords.newPassword.length < 8
    ) {
      setPasswordError(
        "New password must contain at least 8 characters."
      );

      return;
    }

    if (
      new TextEncoder().encode(
        passwords.newPassword
      ).length > 72
    ) {
      setPasswordError(
        "New password must not exceed 72 bytes."
      );

      return;
    }

    if (
      passwords.newPassword !==
      passwords.confirmPassword
    ) {
      setPasswordError(
        "New passwords do not match."
      );

      return;
    }

    if (
      passwords.currentPassword ===
      passwords.newPassword
    ) {
      setPasswordError(
        "New password must be different from current password."
      );

      return;
    }

    if (
      !window.confirm(
        "After changing your password, you will need to login again. Continue?"
      )
    ) {
      return;
    }

    setSavingPassword(true);

    try {
      const response = await axios.put(
        `${API_URL}/change-password`,
        {
          currentPassword:
            passwords.currentPassword,

          newPassword:
            passwords.newPassword,

          confirmPassword:
            passwords.confirmPassword,
        },
        getAuthConfig()
      );

      setPasswords({
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
      });

      setVisible({});

      // Clear Old Authentication Token

      logoutSession(
        response.data.message
          ? `${response.data.message}\nPlease login using your new password.`
          : "Password updated successfully. Please login using your new password."
      );

    } catch (err) {
      if (handleAuthError(err)) {
        return;
      }

      setPasswordError(
        err.response?.data?.message ||
        "Unable to change password."
      );

    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <div className="flex min-h-screen bg-[#f4f5f9]">

      <Sidebar />

      <div className="crm-surface flex-1 min-w-0">

        <Navbar />

        <main className="crm-page preferences p-4 md:p-6">

          {/* Page Heading */}

          <div className="mx-auto mb-5 max-w-6xl">

            <h1 className="text-2xl font-semibold">
              Settings
            </h1>

            <p className="text-sm text-gray-500 mt-2">
              Manage your profile, organization information
              and account security.
            </p>

          </div>

          {loading ? (

            <div className="bg-white rounded-xl p-10 text-center text-purple-700">
              Loading profile...
            </div>

          ) : !userInfo ? (

            <div className="bg-white rounded-xl border border-gray-200 p-10 text-center">

              <p className="text-red-600 mb-4">
                {profileError ||
                  "Unable to load account information."}
              </p>

              <button
                onClick={() =>
                  window.location.reload()
                }
                className="bg-purple-700 text-white px-5 py-2.5 rounded-lg cursor-pointer"
              >
                Try Again
              </button>

            </div>

          ) : (

            <div className="mx-auto max-w-6xl space-y-4">

              {/* Profile Card */}

              <div className="bg-white rounded-xl border border-gray-200 p-6">

                <div className="flex flex-wrap items-center justify-between gap-5">

                  <div className="flex items-center gap-5">

                    <div className="w-20 h-20 rounded-full bg-purple-100 flex items-center justify-center text-purple-700 shrink-0">

                      <User size={38} />

                    </div>

                    <div className="min-w-0">

                      <h2 className="text-xl font-semibold break-words">
                        {userInfo.name || "User"}
                      </h2>

                      <p className="text-gray-500 text-sm mt-1 break-all">
                        {userInfo.email}
                      </p>

                      <div className="flex flex-wrap gap-2 mt-3">

                        {/* Role Badge */}

                        <span
                          className={`inline-flex items-center gap-1 text-xs font-semibold px-3 py-1 rounded-full ${
                            isAdmin
                              ? "bg-purple-100 text-purple-700"
                              : "bg-blue-100 text-blue-700"
                          }`}
                        >

                          {isAdmin ? (
                            <ShieldCheck size={14} />
                          ) : (
                            <User size={14} />
                          )}

                          {role}

                        </span>

                        {/* Account Status */}

                        <span
                          className={`inline-flex items-center gap-1 text-xs font-semibold px-3 py-1 rounded-full ${
                            userInfo.isActive === true
                              ? "bg-green-100 text-green-700"
                              : "bg-gray-100 text-gray-600"
                          }`}
                        >

                          <CheckCircle size={14} />

                          {userInfo.isActive === true
                            ? "Active Account"
                            : userInfo.isActive === false
                            ? "Inactive Account"
                            : "Status Unavailable"}

                        </span>

                      </div>

                    </div>

                  </div>

                  {/* Organization Name */}

                  <div className="flex items-center gap-3 bg-purple-50 border border-purple-100 rounded-xl px-5 py-4">

                    <Building2
                      size={25}
                      className="text-purple-700"
                    />

                    <div>

                      <p className="text-xs text-gray-500">
                        Organization
                      </p>

                      <p className="font-semibold text-purple-800 mt-1">
                        {organizationName}
                      </p>

                    </div>

                  </div>

                </div>

              </div>

              {/* Personal Information */}

              <div className="bg-white rounded-xl border border-gray-200 p-6">

                <div className="flex items-center gap-3 mb-6">

                  <div className="bg-purple-100 text-purple-700 p-3 rounded-lg">

                    <User size={22} />

                  </div>

                  <div>

                    <h2 className="font-semibold text-lg">
                      Personal Information
                    </h2>

                    <p className="text-sm text-gray-500">
                      Update your personal account details.
                    </p>

                  </div>

                </div>

                {profileError && (

                  <div className="bg-red-50 text-red-600 border border-red-200 rounded-lg p-3 mb-4 text-sm">
                    {profileError}
                  </div>

                )}

                {profileSuccess && (

                  <div className="bg-green-50 text-green-700 border border-green-200 rounded-lg p-3 mb-4 text-sm">
                    {profileSuccess}
                  </div>

                )}

                <form
                  onSubmit={updateProfile}
                  className="space-y-5"
                >

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

                    {/* Full Name */}

                    <div>

                      <label className="block text-sm font-medium mb-2">
                        Full Name
                      </label>

                      <div className="relative">

                        <User
                          size={18}
                          className="absolute left-3 top-4 text-gray-400"
                        />

                        <input
                          type="text"
                          required
                          disabled={busy}
                          autoComplete="name"
                          value={profile.name}
                          onChange={(e) =>
                            setProfile((prev) => ({
                              ...prev,
                              name: e.target.value,
                            }))
                          }
                          className={`${inputClass} pl-10`}
                          placeholder="Enter full name"
                        />

                      </div>

                    </div>

                    {/* Email Address */}

                    <div>

                      <label className="block text-sm font-medium mb-2">
                        Email Address
                      </label>

                      <div className="relative">

                        <Mail
                          size={18}
                          className="absolute left-3 top-4 text-gray-400"
                        />

                        <input
                          type="email"
                          required
                          disabled={busy}
                          autoComplete="email"
                          value={profile.email}
                          onChange={(e) =>
                            setProfile((prev) => ({
                              ...prev,
                              email: e.target.value,
                            }))
                          }
                          className={`${inputClass} pl-10`}
                          placeholder="Enter email address"
                        />

                      </div>

                    </div>

                  </div>

                  {/* Email Change Verification */}

                  {emailChanged && (

                    <div>

                      <label className="block text-sm font-medium mb-2">
                        Confirm Current Password
                      </label>

                      <div className="relative">

                        <input
                          type={
                            visible.profilePassword
                              ? "text"
                              : "password"
                          }
                          required
                          disabled={busy}
                          autoComplete="current-password"
                          value={profile.currentPassword}
                          onChange={(e) =>
                            setProfile((prev) => ({
                              ...prev,
                              currentPassword:
                                e.target.value,
                            }))
                          }
                          className={`${inputClass} pr-12`}
                          placeholder="Enter current password"
                        />

                        <button
                          type="button"
                          aria-label={
                            visible.profilePassword
                              ? "Hide password"
                              : "Show password"
                          }
                          onClick={() =>
                            toggleVisibility(
                              "profilePassword"
                            )
                          }
                          className="absolute right-4 top-3.5 text-gray-500 cursor-pointer"
                        >

                          {visible.profilePassword ? (
                            <EyeOff size={20} />
                          ) : (
                            <Eye size={20} />
                          )}

                        </button>

                      </div>

                      <div className="bg-orange-50 border border-orange-200 text-orange-700 rounded-lg p-3 text-sm mt-3">

                        Password verification is required
                        to change your email. You will need
                        to login again using your new email.

                      </div>

                    </div>

                  )}

                  <div className="flex justify-end">

                    <button
                      type="submit"
                      disabled={busy || !userInfo}
                      className="flex items-center gap-2 bg-[#700ba8] hover:bg-purple-800 text-white px-5 py-3 rounded-lg cursor-pointer disabled:opacity-50"
                    >

                      <Save size={18} />

                      {savingProfile
                        ? "Saving..."
                        : "Save Changes"}

                    </button>

                  </div>

                </form>

              </div>

              {/* Organization Information */}

              <div className="bg-white rounded-xl border border-gray-200 p-6">

                <div className="flex items-center gap-3 mb-6">

                  <div className="bg-purple-100 text-purple-700 p-3 rounded-lg">

                    <Building2 size={22} />

                  </div>

                  <div>

                    <h2 className="font-semibold text-lg">
                      Organization Information
                    </h2>

                    <p className="text-sm text-gray-500">
                      View your organization and assigned
                      account permissions.
                    </p>

                  </div>

                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

                  {/* Organization Name */}

                  <div>

                    <label className="block text-sm font-medium mb-2">
                      Organization Name
                    </label>

                    <input
                      type="text"
                      readOnly
                      value={organizationName}
                      className={readOnlyClass}
                    />

                  </div>

                  {/* Organization Code */}

                  <div>

                    <label className="block text-sm font-medium mb-2">
                      Organization Code
                    </label>

                    <input
                      type="text"
                      readOnly
                      value={organizationCode}
                      className={readOnlyClass}
                    />

                  </div>

                  {/* Account Role */}

                  <div>

                    <label className="block text-sm font-medium mb-2">
                      Account Role
                    </label>

                    <input
                      type="text"
                      readOnly
                      value={role}
                      className={readOnlyClass}
                    />

                  </div>

                  {/* Account Status */}

                  <div>

                    <label className="block text-sm font-medium mb-2">
                      Account Status
                    </label>

                    <input
                      type="text"
                      readOnly
                      value={
                        userInfo.isActive === true
                          ? "Active"
                          : userInfo.isActive === false
                          ? "Inactive"
                          : "Unavailable"
                      }
                      className={readOnlyClass}
                    />

                  </div>

                </div>

                {/* Role Permissions Information */}

                <div className="flex items-start gap-3 bg-purple-50 border border-purple-100 rounded-lg p-4 mt-5">

                  <ShieldCheck
                    size={22}
                    className="text-purple-700 shrink-0"
                  />

                  <div>

                    <h3 className="text-sm font-semibold text-purple-800">

                      {isAdmin
                        ? "Administrator Permissions"
                        : "Employee Permissions"}

                    </h3>

                    <p className="text-sm text-purple-700 mt-2">

                      {isAdmin
                        ? "You can manage organization records, employees, sales approvals and refund confirmations."
                        : "You can manage your own assigned account records. Sales approvals and refund confirmations require administrator authorization."}

                    </p>

                    <p className="text-xs text-gray-500 mt-3">
                      Role and organization details cannot
                      be changed from personal settings.
                    </p>

                  </div>

                </div>

                {/* Admin User Management */}

                {isAdmin && (

                  <div className="flex flex-wrap items-center justify-between gap-4 border border-gray-200 rounded-xl p-4 mt-5">

                    <div className="flex items-center gap-3">

                      <div className="bg-purple-100 text-purple-700 rounded-lg p-3">

                        <Users size={22} />

                      </div>

                      <div>

                        <h3 className="font-semibold text-sm">
                          User Management
                        </h3>

                        <p className="text-xs text-gray-500 mt-1">
                          Create, edit and manage employee accounts.
                        </p>

                      </div>

                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        navigate("/user-management")
                      }
                      className="flex items-center gap-2 bg-purple-700 hover:bg-purple-800 text-white text-sm px-4 py-2.5 rounded-lg cursor-pointer"
                    >

                      Manage Users

                      <ArrowRight size={17} />

                    </button>

                  </div>

                )}

              </div>

              {/* Change Password */}

              <div
                id="change-password"
                className="bg-white rounded-xl border border-gray-200 p-6 scroll-mt-6"
              >

                <div className="flex items-center gap-3 mb-6">

                  <div className="bg-purple-100 text-purple-700 p-3 rounded-lg">

                    <Lock size={22} />

                  </div>

                  <div>

                    <h2 className="font-semibold text-lg">
                      Change Password
                    </h2>

                    <p className="text-sm text-gray-500">
                      Keep your account secure.
                    </p>

                  </div>

                </div>

                {passwordError && (

                  <div className="bg-red-50 text-red-600 border border-red-200 rounded-lg p-3 mb-4 text-sm">
                    {passwordError}
                  </div>

                )}

                {passwordSuccess && (

                  <div className="bg-green-50 text-green-700 border border-green-200 rounded-lg p-3 mb-4 text-sm">
                    {passwordSuccess}
                  </div>

                )}

                <form
                  onSubmit={changePassword}
                  className="space-y-5"
                >

                  {[
                    [
                      "currentPassword",
                      "Current Password",
                    ],
                    [
                      "newPassword",
                      "New Password",
                    ],
                    [
                      "confirmPassword",
                      "Confirm New Password",
                    ],
                  ].map(([key, label]) => (

                    <div key={key}>

                      <label className="block text-sm font-medium mb-2">
                        {label}
                      </label>

                      <div className="relative">

                        <input
                          type={
                            visible[key]
                              ? "text"
                              : "password"
                          }
                          required
                          disabled={busy}
                          minLength={
                            key === "currentPassword"
                              ? undefined
                              : 8
                          }
                          autoComplete={
                            key === "currentPassword"
                              ? "current-password"
                              : "new-password"
                          }
                          value={passwords[key]}
                          onChange={(e) =>
                            setPasswords((prev) => ({
                              ...prev,
                              [key]: e.target.value,
                            }))
                          }
                          placeholder={`Enter ${label.toLowerCase()}`}
                          className={`${inputClass} pr-12`}
                        />

                        <button
                          type="button"
                          aria-label={
                            visible[key]
                              ? "Hide password"
                              : "Show password"
                          }
                          onClick={() =>
                            toggleVisibility(key)
                          }
                          className="absolute right-4 top-3.5 text-gray-500 cursor-pointer"
                        >

                          {visible[key] ? (
                            <EyeOff size={20} />
                          ) : (
                            <Eye size={20} />
                          )}

                        </button>

                      </div>

                    </div>

                  ))}

                  {/* Password Security Information */}

                  <div className="bg-purple-50 text-purple-700 rounded-lg p-4 text-sm flex items-start gap-3">

                    <Shield
                      size={20}
                      className="shrink-0"
                    />

                    <div>

                      <p className="font-semibold mb-2">
                        Password Requirements
                      </p>

                      <ul className="list-disc pl-4 space-y-1">

                        <li>
                          Minimum 8 characters.
                        </li>

                        <li>
                          Maximum 72 bytes.
                        </li>

                        <li>
                          Must be different from your
                          current password.
                        </li>

                        <li>
                          New password and confirmation
                          must match.
                        </li>

                      </ul>

                    </div>

                  </div>

                  <div className="bg-orange-50 border border-orange-200 text-orange-700 rounded-lg p-3 text-sm">

                    After changing your password,
                    your current session will be cleared
                    and you will need to login again.

                  </div>

                  <div className="flex justify-end">

                    <button
                      type="submit"
                      disabled={busy || !userInfo}
                      className="flex items-center gap-2 bg-[#700ba8] hover:bg-purple-800 text-white px-5 py-3 rounded-lg cursor-pointer disabled:opacity-50"
                    >

                      <Lock size={18} />

                      {savingPassword
                        ? "Updating..."
                        : "Update Password"}

                    </button>

                  </div>

                </form>

              </div>

              {/* Account Information */}

              <div className="bg-white rounded-xl border border-gray-200 p-6">

                <div className="flex items-center gap-3 mb-6">

                  <div className="bg-purple-100 text-purple-700 p-3 rounded-lg">

                    <ShieldCheck size={22} />

                  </div>

                  <div>

                    <h2 className="text-lg font-semibold">
                      Account Information
                    </h2>

                    <p className="text-sm text-gray-500">
                      Account details and security information.
                    </p>

                  </div>

                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

                  {/* Account Created */}

                  <div className="bg-gray-50 rounded-lg p-4">

                    <p className="text-sm text-gray-500">
                      Account Created
                    </p>

                    <p className="font-medium mt-2">

                      {userInfo.createdAt
                        ? new Date(
                            userInfo.createdAt
                          ).toLocaleDateString("en-IN")
                        : "-"}

                    </p>

                  </div>

                  {/* Last Updated */}

                  <div className="bg-gray-50 rounded-lg p-4">

                    <p className="text-sm text-gray-500">
                      Last Updated
                    </p>

                    <p className="font-medium mt-2">

                      {userInfo.updatedAt
                        ? new Date(
                            userInfo.updatedAt
                          ).toLocaleString("en-IN")
                        : "-"}

                    </p>

                  </div>

                  {/* Authentication */}

                  <div className="bg-gray-50 rounded-lg p-4">

                    <p className="text-sm text-gray-500">
                      Authentication
                    </p>

                    <p className="font-medium text-green-700 mt-2">
                      JWT Protected
                    </p>

                  </div>

                  {/* Access Control */}

                  <div className="bg-gray-50 rounded-lg p-4">

                    <p className="text-sm text-gray-500">
                      Access Control
                    </p>

                    <p className="font-medium text-purple-700 mt-2">
                      Role-Based Access Control
                    </p>

                  </div>

                  {/* Data Access */}

                  <div className="bg-gray-50 rounded-lg p-4">

                    <p className="text-sm text-gray-500">
                      Data Access Scope
                    </p>

                    <p className="font-medium mt-2">

                      {isAdmin
                        ? "Organization Records"
                        : "Personal Records"}

                    </p>

                  </div>

                  {/* Session Type */}

                  <div className="bg-gray-50 rounded-lg p-4">

                    <p className="text-sm text-gray-500">
                      Session Type
                    </p>

                    <p className="font-medium mt-2">

                      {sessionStorage.getItem("token")
                        ? "Current Browser Session"
                        : localStorage.getItem("token")
                        ? "Remember Me Session"
                        : "No Active Session"}

                    </p>

                  </div>

                </div>

              </div>

            </div>

          )}

        </main>
        <PageFooter />

      </div>

    </div>
  );
}