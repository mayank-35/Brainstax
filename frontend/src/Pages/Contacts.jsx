
import { useState, useEffect } from "react";
import axios from "axios";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";

import {
  Plus,
  Search,
  Pencil,
  Trash2,
  X,
  Users,
  UserCheck,
  Building2,
  UserPlus,
} from "lucide-react";

const API_URL = `${import.meta.env.VITE_API_URL}/api/contacts`;

const getAuthConfig = () => ({
  headers: {
    Authorization: `Bearer ${
      localStorage.getItem("token") ||
      sessionStorage.getItem("token")
    }`,
  },
});

const emptyForm = {
  name: "",
  company: "",
  email: "",
  phone: "",
  designation: "",
  city: "",
  address: "",
  type: "Customer",
  status: "Active",
};

const contactId = (id) =>
  `CT-${id.slice(-6).toUpperCase()}`;

export default function Contacts() {
  const [contacts, setContacts] = useState([]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Fetch Contacts from MongoDB
  async function fetchContacts() {
    setLoading(true);
    setError("");

    try {
      const response = await axios.get(
        API_URL,
        getAuthConfig()
      );

      setContacts(response.data.contacts);
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Failed to fetch contacts."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchContacts();
  }, []);

  // Search and Filter
  const filteredContacts = contacts.filter((contact) => {
    const matchesSearch = [
      contactId(contact._id),
      contact.name,
      contact.company,
      contact.email,
      contact.phone,
      contact.city,
      contact.designation,
    ].some((value) =>
      String(value || "")
        .toLowerCase()
        .includes(search.toLowerCase())
    );

    return (
      matchesSearch &&
      (filter === "All" || contact.type === filter)
    );
  });

  // Open Add Contact Modal
  function addContact() {
    setForm({ ...emptyForm });
    setEditingId(null);
    setError("");
    setShowModal(true);
  }

  // Open Edit Contact Modal
  function editContact(contact) {
    setForm({
      name: contact.name,
      company: contact.company,
      email: contact.email,
      phone: contact.phone,
      designation: contact.designation,
      city: contact.city,
      address: contact.address || "",
      type: contact.type,
      status: contact.status,
    });

    setEditingId(contact._id);
    setError("");
    setShowModal(true);
  }

  // Delete Contact
  async function deleteContact(id) {
    if (!window.confirm("Delete this contact?")) {
      return;
    }

    setError("");

    try {
      await axios.delete(
        `${API_URL}/${id}`,
        getAuthConfig()
      );

      setContacts((old) =>
        old.filter((contact) => contact._id !== id)
      );
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Failed to delete contact."
      );
    }
  }

  // Create or Update Contact
  async function saveContact(e) {
    e.preventDefault();
    setSaving(true);
    setError("");

    try {
      if (editingId) {
        const response = await axios.put(
          `${API_URL}/${editingId}`,
          form,
          getAuthConfig()
        );

        setContacts((old) =>
          old.map((contact) =>
            contact._id === editingId
              ? response.data.contact
              : contact
          )
        );
      } else {
        const response = await axios.post(
          API_URL,
          form,
          getAuthConfig()
        );

        setContacts((old) => [
          response.data.contact,
          ...old,
        ]);
      }

      setShowModal(false);
      setForm({ ...emptyForm });
      setEditingId(null);
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Failed to save contact."
      );
    } finally {
      setSaving(false);
    }
  }

  // Dynamic Summary Cards
  const stats = [
    {
      title: "Total Contacts",
      value: contacts.length,
      icon: Users,
    },
    {
      title: "Active Contacts",
      value: contacts.filter(
        (c) => c.status === "Active"
      ).length,
      icon: UserCheck,
    },
    {
      title: "Customers",
      value: contacts.filter(
        (c) => c.type === "Customer"
      ).length,
      icon: Building2,
    },
    {
      title: "Prospects",
      value: contacts.filter(
        (c) => c.type === "Prospect"
      ).length,
      icon: UserPlus,
    },
  ];

  return (
    <div className="flex min-h-screen bg-[#f4f5f9]">

      <Sidebar />

      <div className="flex-1 min-w-0">

        <Navbar />

        <main className="p-6">

          {/* Page Heading */}

          <div className="flex flex-wrap justify-between items-center gap-4 mb-6">

            <div>
              <h1 className="text-2xl font-semibold">
                Contact Book
              </h1>

              <p className="text-sm text-gray-500 mt-2">
                Manage customers, vendors and business contacts.
              </p>
            </div>

            <button
              onClick={addContact}
              disabled={loading}
              className="flex items-center gap-2 bg-[#700ba8] text-white px-4 py-3 rounded-lg cursor-pointer disabled:opacity-50"
            >
              <Plus size={18} />
              Add Contact
            </button>

          </div>

          {/* Error Message */}

          {error && !showModal && (
            <div className="bg-red-50 border border-red-200 text-red-600 p-3 rounded-lg mb-5">
              {error}
            </div>
          )}

          {/* Summary Cards */}

          <div className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-6">

            {stats.map(({ title, value, icon: Icon }) => (

              <div
                key={title}
                className="bg-white border border-gray-200 rounded-xl p-5"
              >

                <div className="flex justify-between items-center">

                  <p className="text-sm text-gray-500">
                    {title}
                  </p>

                  <div className="bg-purple-100 text-purple-700 p-2 rounded-lg">
                    <Icon size={20} />
                  </div>

                </div>

                <h2 className="text-3xl font-semibold text-purple-800 mt-3">
                  {loading ? "..." : value}
                </h2>

              </div>

            ))}

          </div>

          {/* Contacts Table */}

          <div className="bg-white rounded-xl border border-gray-200">

            <div className="flex flex-wrap justify-between items-center gap-4 p-5">

              <h2 className="font-semibold">
                All Contacts
              </h2>

              <div className="flex flex-wrap gap-3">

                <div className="flex items-center gap-2 border border-gray-300 rounded-lg px-3 py-2">

                  <Search
                    size={18}
                    className="text-gray-400"
                  />

                  <input
                    value={search}
                    onChange={(e) =>
                      setSearch(e.target.value)
                    }
                    placeholder="Search contacts..."
                    className="outline-none text-sm"
                  />

                </div>

                <select
                  value={filter}
                  onChange={(e) =>
                    setFilter(e.target.value)
                  }
                  className="border border-gray-300 rounded-lg px-3 py-2 text-sm"
                >
                  <option value="All">All Types</option>
                  <option>Customer</option>
                  <option>Vendor</option>
                  <option>Prospect</option>
                </select>

              </div>

            </div>

            <div className="overflow-x-auto">

              <table className="w-full text-sm text-left whitespace-nowrap">

                <thead className="bg-purple-50 text-gray-600">

                  <tr>

                    {[
                      "Contact ID",
                      "Contact Name",
                      "Company",
                      "Email",
                      "Phone",
                      "City",
                      "Type",
                      "Status",
                      "Actions",
                    ].map((heading) => (

                      <th
                        key={heading}
                        className="px-4 py-4 font-medium"
                      >
                        {heading}
                      </th>

                    ))}

                  </tr>

                </thead>

                <tbody>

                  {loading ? (

                    <tr>
                      <td
                        colSpan={9}
                        className="text-center p-10 text-purple-700"
                      >
                        Loading contacts...
                      </td>
                    </tr>

                  ) : (

                    filteredContacts.map((contact) => (

                      <tr
                        key={contact._id}
                        className="border-b border-gray-100 hover:bg-gray-50"
                      >

                        <td
                          className="px-4 py-4 text-purple-700"
                          title={contact._id}
                        >
                          {contactId(contact._id)}
                        </td>

                        <td className="px-4 py-4">

                          <div className="flex items-center gap-3">

                            <div className="w-10 h-10 bg-purple-100 text-purple-700 rounded-full flex items-center justify-center font-semibold">

                              {contact.name
                                .split(" ")
                                .filter(Boolean)
                                .slice(0, 2)
                                .map((word) => word[0])
                                .join("")
                                .toUpperCase()}

                            </div>

                            <div>

                              <p className="font-medium">
                                {contact.name}
                              </p>

                              <p className="text-xs text-gray-400 mt-1">
                                {contact.designation}
                              </p>

                            </div>

                          </div>

                        </td>

                        <td className="px-4 py-4">
                          {contact.company}
                        </td>

                        <td className="px-4 py-4">
                          {contact.email}
                        </td>

                        <td className="px-4 py-4">
                          {contact.phone}
                        </td>

                        <td className="px-4 py-4">
                          {contact.city}
                        </td>

                        <td className="px-4 py-4">

                          <span className="bg-purple-100 text-purple-700 px-3 py-1 rounded-full text-xs">
                            {contact.type}
                          </span>

                        </td>

                        <td className="px-4 py-4">

                          <span
                            className={`px-3 py-1 rounded-full text-xs ${
                              contact.status === "Active"
                                ? "bg-green-100 text-green-700"
                                : "bg-red-100 text-red-700"
                            }`}
                          >
                            {contact.status}
                          </span>

                        </td>

                        <td className="px-4 py-4">

                          <div className="flex gap-3">

                            <button
                              onClick={() =>
                                editContact(contact)
                              }
                              className="text-purple-700 cursor-pointer"
                              title="Edit Contact"
                            >
                              <Pencil size={17} />
                            </button>

                            <button
                              onClick={() =>
                                deleteContact(contact._id)
                              }
                              className="text-red-500 cursor-pointer"
                              title="Delete Contact"
                            >
                              <Trash2 size={17} />
                            </button>

                          </div>

                        </td>

                      </tr>

                    ))

                  )}

                  {!loading &&
                    !error &&
                    filteredContacts.length === 0 && (

                    <tr>

                      <td
                        colSpan={9}
                        className="text-center p-10 text-gray-400"
                      >
                        No contacts found.
                      </td>

                    </tr>

                  )}

                </tbody>

              </table>

            </div>

            <div className="p-4 text-sm text-gray-500">
              Showing {filteredContacts.length} of{" "}
              {contacts.length} contacts
            </div>

          </div>

        </main>

      </div>

      {/* Add / Edit Contact Modal */}

      {showModal && (

        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">

          <div className="bg-white rounded-xl w-full max-w-xl p-6 max-h-[90vh] overflow-y-auto">

            <div className="flex justify-between items-center mb-6">

              <h2 className="text-xl font-semibold">
                {editingId
                  ? "Edit Contact"
                  : "Add New Contact"}
              </h2>

              <button
                onClick={() => setShowModal(false)}
                disabled={saving}
                aria-label="Close"
                className="cursor-pointer"
              >
                <X size={22} />
              </button>

            </div>

            {error && (
              <div className="bg-red-50 border border-red-200 text-red-600 p-3 rounded-lg mb-4 text-sm">
                {error}
              </div>
            )}

            <form
              onSubmit={saveContact}
              className="space-y-4"
            >

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

                {[
                  ["name", "Full Name", "text"],
                  ["company", "Company Name", "text"],
                  ["email", "Email Address", "email"],
                  ["phone", "Phone Number", "tel"],
                  ["designation", "Designation", "text"],
                  ["city", "City", "text"],
                ].map(([key, label, type]) => (

                  <div key={key}>

                    <label className="block text-sm font-medium mb-2">
                      {label}
                    </label>

                    <input
                      type={type}
                      required
                      value={form[key]}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          [key]: e.target.value,
                        })
                      }
                      className="w-full border border-gray-300 rounded-lg p-3 outline-none focus:border-purple-700"
                    />

                  </div>

                ))}

              </div>

              <div>

                <label className="block text-sm font-medium mb-2">
                  Address
                </label>

                <textarea
                  rows={3}
                  value={form.address}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      address: e.target.value,
                    })
                  }
                  className="w-full border border-gray-300 rounded-lg p-3 outline-none focus:border-purple-700"
                />

              </div>

              <div className="grid grid-cols-2 gap-4">

                <div>

                  <label className="block text-sm font-medium mb-2">
                    Contact Type
                  </label>

                  <select
                    value={form.type}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        type: e.target.value,
                      })
                    }
                    className="w-full border border-gray-300 rounded-lg p-3"
                  >
                    <option>Customer</option>
                    <option>Vendor</option>
                    <option>Prospect</option>
                  </select>

                </div>

                <div>

                  <label className="block text-sm font-medium mb-2">
                    Status
                  </label>

                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        status: e.target.value,
                      })
                    }
                    className="w-full border border-gray-300 rounded-lg p-3"
                  >
                    <option>Active</option>
                    <option>Inactive</option>
                  </select>

                </div>

              </div>

              <div className="flex justify-end gap-3 pt-4">

                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setShowModal(false)}
                  className="border border-gray-300 px-5 py-2 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="bg-[#700ba8] text-white px-5 py-2 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {saving
                    ? "Saving..."
                    : editingId
                    ? "Update Contact"
                    : "Save Contact"}
                </button>

              </div>

            </form>

          </div>

        </div>

      )}

    </div>
  );
}
