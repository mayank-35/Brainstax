
import { useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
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
} from "lucide-react";

const API_URL = `${import.meta.env.VITE_API_URL}/api/auth`;

const getAuthConfig = () => ({
  headers: {
    Authorization: `Bearer ${
      localStorage.getItem("token") ||
      sessionStorage.getItem("token")
    }`,
  },
});

const inputClass =
  "w-full border border-gray-300 rounded-lg px-4 py-3 outline-none focus:border-purple-700 focus:ring-1 focus:ring-purple-700";

export default function Settings() {
  const { hash, key: locationKey } = useLocation();

  const [profile, setProfile] = useState({
    name: "",
    email: "",
    currentPassword: "",
  });

  const [originalEmail, setOriginalEmail] = useState("");

  const [passwords, setPasswords] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });

  const [visible, setVisible] = useState({});
  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const [profileError, setProfileError] = useState("");
  const [profileSuccess, setProfileSuccess] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [passwordSuccess, setPasswordSuccess] = useState("");

  const [userInfo, setUserInfo] = useState(null);

  // Automatic scroll to Change Password section
  useEffect(() => {
    if (!loading && hash === "#change-password") {
      const section = document.getElementById(
        "change-password"
      );

      section?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }
  }, [hash, loading, locationKey]);

  // Fetch logged-in user profile
  useEffect(() => {
    async function fetchProfile() {
      try {
        const response = await axios.get(
          `${API_URL}/profile`,
          getAuthConfig()
        );

        const user = response.data.user;

        setUserInfo(user);
        setOriginalEmail(user.email);

        setProfile({
          name: user.name,
          email: user.email,
          currentPassword: "",
        });
      } catch (err) {
        setProfileError(
          err.response?.data?.message ||
            "Unable to fetch profile."
        );
      } finally {
        setLoading(false);
      }
    }

    fetchProfile();
  }, []);

  const emailChanged =
    profile.email.trim().toLowerCase() !== originalEmail;

  function toggleVisibility(key) {
    setVisible((old) => ({
      ...old,
      [key]: !old[key],
    }));
  }

  // Update profile
  async function updateProfile(e) {
    e.preventDefault();

    setProfileError("");
    setProfileSuccess("");

    if (!profile.name.trim() || !profile.email.trim()) {
      setProfileError("Name and email are required.");
      return;
    }

    if (emailChanged && !profile.currentPassword) {
      setProfileError(
        "Current password is required to change email."
      );
      return;
    }

    setSavingProfile(true);

    try {
      const response = await axios.put(
        `${API_URL}/profile`,
        profile,
        getAuthConfig()
      );

      const updatedUser = response.data.user;

      setUserInfo(updatedUser);
      setOriginalEmail(updatedUser.email);

      setProfile({
        name: updatedUser.name,
        email: updatedUser.email,
        currentPassword: "",
      });

      // Update stored user information
      const storage = localStorage.getItem("token")
        ? localStorage
        : sessionStorage;

      storage.setItem(
        "user",
        JSON.stringify(updatedUser)
      );

      // Automatically update Navbar
      window.dispatchEvent(new Event("userUpdated"));

      setProfileSuccess("Profile updated successfully.");
    } catch (err) {
      setProfileError(
        err.response?.data?.message ||
          "Unable to update profile."
      );
    } finally {
      setSavingProfile(false);
    }
  }

  // Change password
  async function changePassword(e) {
    e.preventDefault();

    setPasswordError("");
    setPasswordSuccess("");

    if (passwords.newPassword.length < 8) {
      setPasswordError(
        "New password must contain at least 8 characters."
      );
      return;
    }

    if (
      passwords.newPassword !== passwords.confirmPassword
    ) {
      setPasswordError("New passwords do not match.");
      return;
    }

    if (
      passwords.currentPassword === passwords.newPassword
    ) {
      setPasswordError(
        "New password must be different from current password."
      );
      return;
    }

    setSavingPassword(true);

    try {
      const response = await axios.put(
        `${API_URL}/change-password`,
        passwords,
        getAuthConfig()
      );

      setPasswordSuccess(response.data.message);

      setPasswords({
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
      });

      setVisible({});
    } catch (err) {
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

      <div className="flex-1 min-w-0">

        <Navbar />

        <main className="p-6">

          {/* Page Heading */}

          <div className="mb-6">

            <h1 className="text-2xl font-semibold">
              Settings
            </h1>

            <p className="text-sm text-gray-500 mt-2">
              Manage your profile and account security.
            </p>

          </div>

          {loading ? (

            <div className="bg-white rounded-xl p-10 text-center text-purple-700">
              Loading profile...
            </div>

          ) : (

            <div className="max-w-5xl space-y-6">

              {/* Profile Card */}

              <div className="bg-white rounded-xl border border-gray-200 p-6">

                <div className="flex items-center gap-5">

                  <div className="w-20 h-20 rounded-full bg-purple-100 flex items-center justify-center text-purple-700">
                    <User size={38} />
                  </div>

                  <div>

                    <h2 className="text-xl font-semibold">
                      {userInfo?.name || "User"}
                    </h2>

                    <p className="text-gray-500 text-sm mt-1">
                      {userInfo?.email}
                    </p>

                    <span className="inline-block bg-purple-100 text-purple-700 text-xs px-3 py-1 rounded-full mt-2">
                      Account Profile
                    </span>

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

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">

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
                          value={profile.name}
                          onChange={(e) =>
                            setProfile({
                              ...profile,
                              name: e.target.value,
                            })
                          }
                          className={`${inputClass} pl-10`}
                          placeholder="Enter full name"
                        />

                      </div>

                    </div>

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
                          value={profile.email}
                          onChange={(e) =>
                            setProfile({
                              ...profile,
                              email: e.target.value,
                            })
                          }
                          className={`${inputClass} pl-10`}
                          placeholder="Enter email address"
                        />

                      </div>

                    </div>

                  </div>

                  {emailChanged && (

                    <div>

                      <label className="block text-sm font-medium mb-2">
                        Confirm Current Password
                      </label>

                      <input
                        type="password"
                        required
                        autoComplete="current-password"
                        value={profile.currentPassword}
                        onChange={(e) =>
                          setProfile({
                            ...profile,
                            currentPassword: e.target.value,
                          })
                        }
                        className={inputClass}
                        placeholder="Enter current password"
                      />

                      <p className="text-xs text-orange-600 mt-2">
                        Password verification is required
                        to change your email.
                      </p>

                    </div>

                  )}

                  <div className="flex justify-end">

                    <button
                      type="submit"
                      disabled={savingProfile || !userInfo}
                      className="flex items-center gap-2 bg-[#700ba8] text-white px-5 py-3 rounded-lg cursor-pointer disabled:opacity-50"
                    >

                      <Save size={18} />

                      {savingProfile
                        ? "Saving..."
                        : "Save Changes"}

                    </button>

                  </div>

                </form>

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
                          autoComplete={
                            key === "currentPassword"
                              ? "current-password"
                              : "new-password"
                          }
                          value={passwords[key]}
                          onChange={(e) =>
                            setPasswords({
                              ...passwords,
                              [key]: e.target.value,
                            })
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

                  <div className="bg-purple-50 text-purple-700 rounded-lg p-4 text-sm flex items-center gap-3">

                    <Shield size={20} />

                    Your new password must contain at
                    least 8 characters.

                  </div>

                  <div className="flex justify-end">

                    <button
                      type="submit"
                      disabled={savingPassword || !userInfo}
                      className="flex items-center gap-2 bg-[#700ba8] text-white px-5 py-3 rounded-lg cursor-pointer disabled:opacity-50"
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

                <h2 className="text-lg font-semibold mb-5">
                  Account Information
                </h2>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">

                  <div>

                    <p className="text-sm text-gray-500">
                      Account Created
                    </p>

                    <p className="font-medium mt-2">
                      {userInfo?.createdAt
                        ? new Date(
                            userInfo.createdAt
                          ).toLocaleDateString("en-IN")
                        : "-"}
                    </p>

                  </div>

                  <div>

                    <p className="text-sm text-gray-500">
                      Authentication
                    </p>

                    <p className="font-medium text-green-700 mt-2">
                      JWT Protected
                    </p>

                  </div>

                </div>

              </div>

            </div>

          )}

        </main>

      </div>

    </div>
  );
}
