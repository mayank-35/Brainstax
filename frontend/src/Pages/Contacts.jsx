import { PageFooter } from "../components/WorkspaceUI";
import ModalFrame from "../components/ModalFrame";
import "../workspace.css";
import { useState, useEffect, useRef } from "react";
import {useRecord} from "../components/recordApi";
import { Link,useNavigate,useOutletContext } from "react-router-dom";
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
  RefreshCw,
  AlertCircle,
  CheckCircle,
} from "lucide-react";

// ========================================
// API CONFIGURATION
// ========================================

const BASE_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:5000"
)
  .replace(/\/+$/, "")
  .replace(/\/api$/, "");

const API_URL = `${BASE_URL}/api/contacts`;

const getAuthConfig = () => ({
  headers: {
    Authorization: `Bearer ${
      sessionStorage.getItem("token") ||
      localStorage.getItem("token")
    }`,
  },
});

// ========================================
// DEFAULT FORM
// ========================================

const emptyForm = {
  name: "",
  company: "",companyId:"",
  email: "",
  phone: "",
  designation: "",
  city: "",
  address: "",
  type: "Customer",
  status: "Active",
};

const contactId = (id) =>
  `CT-${String(id || "").slice(-6).toUpperCase()}`;

const inputClass =
  "w-full border border-gray-300 rounded-lg p-3 outline-none focus:border-purple-700 disabled:bg-gray-100";

export default function Contacts() {
  const navigate=useNavigate();
  const {record:companies}=useRecord("/companies?view=picker","companies");
  const { user } = useOutletContext() || {};

  const isAdmin = user?.role === "Admin";

  const [contacts, setContacts] = useState([]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);

  const [form, setForm] = useState({
    ...emptyForm,
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const savingRef = useRef(false);
  const deletingRef = useRef(false);

  // ========================================
  // FETCH CONTACTS
  // ========================================

  const [refresh,setRefresh]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    const {signal}=controller;
    axios.get(API_URL,{...getAuthConfig(),signal})
      .then(({data})=>{
        if(!signal.aborted)setContacts(Array.isArray(data.contacts)?data.contacts:[]);
      })
      .catch(err=>{
        if(signal.aborted)return;
        setContacts([]);
        setError(err.response?.data?.message||"Failed to fetch contacts.");
      })
      .finally(()=>{if(!signal.aborted)setLoading(false);});
    return ()=>controller.abort();
  },[refresh]);

  // ========================================
  // SEARCH AND FILTER
  // ========================================

  const [sort,setSort]=useState("createdAt");
  const [ascending,setAscending]=useState(false);
  const filteredContacts = contacts.filter((contact) => {
    const matchesSearch = [
      contactId(contact._id),
      contact.name,
      contact.company,
      contact.email,
      contact.phone,
      contact.city,
      contact.designation,
      contact.type,
      contact.status,
    ].some((value) =>
      String(value || "")
        .toLowerCase()
        .includes(search.trim().toLowerCase())
    );

    const matchesType =
      filter === "All" || contact.type === filter;

    const matchesStatus =
      statusFilter === "All" ||
      contact.status === statusFilter;

    return (
      matchesSearch &&
      matchesType &&
      matchesStatus
    );
  }).sort((a,b)=>(ascending?1:-1)*String(a[sort]||"").localeCompare(String(b[sort]||""),"en",{numeric:true,sensitivity:"base"}));

  // ========================================
  // ADD CONTACT
  // ========================================

  function addContact() {
    if (savingRef.current || deletingRef.current) return;

    setForm({ ...emptyForm });
    setEditingId(null);
    setError("");
    setSuccess("");
    setShowModal(true);
  }

  // ========================================
  // EDIT CONTACT
  // ========================================

  function editContact(contact) {
    if (savingRef.current || deletingRef.current) return;

    setForm({
      name: contact.name || "",
      company: contact.company || "",companyId:contact.companyId||"",
      email: contact.email || "",
      phone: contact.phone || "",
      designation: contact.designation || "",
      city: contact.city || "",
      address: contact.address || "",
      type: contact.type || "Customer",
      status: contact.status || "Active",
    });

    setEditingId(contact._id);
    setError("");
    setSuccess("");
    setShowModal(true);
  }

  // ========================================
  useEffect(()=>{
    const params=new URLSearchParams(window.location.search);
    if(loading || !companies || (!params.has("company") && !params.has("edit")))return;
    const timer=setTimeout(()=>{
      const contact=contacts.find(c=>c._id===params.get("edit"));
      const company=companies.find(c=>c.active && c._id===params.get("company"));
      if(contact) editContact(contact);
      if(company){
        addContact();
        setForm({...emptyForm,companyId:company._id,company:company.name,city:company.city||"",address:company.billingAddress||""});
      }
      navigate("/contacts",{replace:true});
    },0);
    return ()=>clearTimeout(timer);
  },[contacts,companies,loading,navigate]);
  // CLOSE MODAL
  // ========================================

  function closeModal() {
    if (savingRef.current) return;

    setShowModal(false);
    setEditingId(null);
    setForm({ ...emptyForm });
    setError("");
  }

  // ========================================
  // HANDLE FORM CHANGE
  // ========================================

  function handleChange(e) {
    if (savingRef.current) return;

    const { name, value } = e.target;

    setForm((old) => ({
      ...old,
      [name]: value,
    }));
  }

  // ========================================
  // DELETE CONTACT
  // ========================================

  async function deleteContact(contact) {
    if (
      deletingRef.current ||
      savingRef.current ||
      loading
    ) {
      return;
    }

    if (
      !window.confirm(
        `Are you sure you want to delete ${contact.name}?`
      )
    ) {
      return;
    }

    deletingRef.current = true;

    setDeletingId(contact._id);
    setError("");
    setSuccess("");

    try {
      await axios.delete(
        `${API_URL}/${contact._id}`,
        getAuthConfig()
      );

      setContacts((old) =>
        old.filter(
          (item) => item._id !== contact._id
        )
      );

      setSuccess("Contact deleted successfully.");
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Failed to delete contact."
      );

      if ([401, 403].includes(err.response?.status)) {
        setContacts([]);
      }
    } finally {
      deletingRef.current = false;
      setDeletingId(null);
    }
  }

  // ========================================
  // CREATE OR UPDATE CONTACT
  // ========================================

  async function saveContact(e) {
    e.preventDefault();

    if (savingRef.current || deletingRef.current) return;

    setError("");
    setSuccess("");

    const payload = {
      name: form.name.trim(),
      company: form.company.trim(),companyId:form.companyId||null,
      email: form.email.trim().toLowerCase(),
      phone: form.phone.trim(),
      designation: form.designation.trim(),
      city: form.city.trim(),
      address: form.address.trim(),
      type: form.type,
      status: form.status,
    };

    // Required field validation

    if (
      !payload.name ||
      !payload.company ||
      !payload.email ||
      !payload.phone ||
      !payload.designation ||
      !payload.city
    ) {
      setError("Please fill all required fields.");
      return;
    }

    // Email validation

    const emailRegex =
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailRegex.test(payload.email)) {
      setError("Please enter a valid email address.");
      return;
    }

    // Contact type validation

    if (
      !["Customer", "Vendor", "Prospect"].includes(
        payload.type
      )
    ) {
      setError("Invalid contact type.");
      return;
    }

    // Contact status validation

    if (
      !["Active", "Inactive"].includes(payload.status)
    ) {
      setError("Invalid contact status.");
      return;
    }

    savingRef.current = true;
    setSaving(true);

    try {
      if (editingId) {
        const response = await axios.put(
          `${API_URL}/${editingId}`,
          payload,
          getAuthConfig()
        );

        setContacts((old) =>
          old.map((contact) =>
            contact._id === editingId
              ? response.data.contact
              : contact
          )
        );

        setSuccess("Contact updated successfully.");
      } else {
        const response = await axios.post(
          API_URL,
          payload,
          getAuthConfig()
        );

        setContacts((old) => [
          response.data.contact,
          ...old,
        ]);

        setSuccess("Contact created successfully.");
      }

      setShowModal(false);
      setForm({ ...emptyForm });
      setEditingId(null);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Failed to save contact."
      );

      if ([401, 403].includes(err.response?.status)) {
        setContacts([]);
        setShowModal(false);
        setEditingId(null);
        setForm({ ...emptyForm });
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  // ========================================
  // SUMMARY CARDS
  // ========================================

  const stats = [
    {
      title: "Total Contacts",
      value: contacts.length,
      icon: Users,
    },
    {
      title: "Active Contacts",
      value: contacts.filter(
        (contact) => contact.status === "Active"
      ).length,
      icon: UserCheck,
    },
    {
      title: "Customers",
      value: contacts.filter(
        (contact) => contact.type === "Customer"
      ).length,
      icon: Building2,
    },
    {
      title: "Prospects",
      value: contacts.filter(
        (contact) => contact.type === "Prospect"
      ).length,
      icon: UserPlus,
    },
  ];

  return (
    <div className="flex min-h-screen bg-[#f4f5f9]">

      <Sidebar />

      <div className="crm-surface flex-1 min-w-0">

        <Navbar />

        <main className="crm-page transaction-list p-6">

          {/* PAGE HEADING */}

          <div className="flex flex-wrap justify-between items-center gap-4 mb-6">

            <div>

              <h1 className="text-2xl font-semibold text-gray-800">
                Contact Book
              </h1>

              <p className="text-sm text-gray-500 mt-2">
                {isAdmin
                  ? "Manage all organization customers, vendors and business contacts."
                  : "Manage your customers, vendors and business contacts."}
              </p>

            </div>

            <div className="flex items-center gap-3">

              <button
                onClick={() => {setLoading(true);setError("");setRefresh(n=>n+1);}}
                disabled={
                  loading ||
                  saving ||
                  Boolean(deletingId)
                }
                title="Refresh Contacts"
                className="flex items-center gap-2 bg-white border border-gray-300 text-gray-700 px-4 py-3 rounded-lg cursor-pointer disabled:opacity-50"
              >
                <RefreshCw
                  size={18}
                  className={loading ? "animate-spin" : ""}
                />

                Refresh

              </button>

              <button
                onClick={addContact}
                disabled={
                  loading ||
                  saving ||
                  Boolean(deletingId)
                }
                className="flex items-center gap-2 bg-[#700ba8] hover:bg-purple-900 text-white px-4 py-3 rounded-lg cursor-pointer disabled:opacity-50"
              >

                <Plus size={18} />

                Add Contact

              </button>

            </div>

          </div>

          {/* ERROR MESSAGE */}

          {error && !showModal && (
            <div className="flex items-center justify-between gap-3 bg-red-50 border border-red-200 text-red-700 p-4 rounded-lg mb-5">

              <div className="flex items-center gap-2">

                <AlertCircle size={19} />

                <span>{error}</span>

              </div>

              <button
                onClick={() => setError("")}
                aria-label="Dismiss error"
                className="cursor-pointer"
              >
                <X size={18} />
              </button>

            </div>
          )}

          {/* SUCCESS MESSAGE */}

          {success && (
            <div className="flex items-center justify-between gap-3 bg-green-50 border border-green-200 text-green-700 p-4 rounded-lg mb-5">

              <div className="flex items-center gap-2">

                <CheckCircle size={19} />

                <span>{success}</span>

              </div>

              <button
                onClick={() => setSuccess("")}
                aria-label="Dismiss success message"
                className="cursor-pointer"
              >
                <X size={18} />
              </button>

            </div>
          )}

          {/* SUMMARY CARDS */}


          {/* CONTACTS TABLE */}

          <div className="bg-white rounded-xl border border-gray-200">

            <div className="flex flex-wrap justify-between items-center gap-4 p-5">

              <div>

                <h2 className="font-semibold text-gray-800">

                  {isAdmin ? "All Contacts" : "My Contacts"}

                </h2>

                <p className="text-xs text-gray-500 mt-1">

                  {isAdmin
                    ? "Organization contacts"
                    : "Contacts created by you"}

                </p>

              </div>

              <div className="flex flex-wrap gap-3">

                {/* SEARCH */}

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

                <select aria-label="Sort contacts" value={sort} onChange={e=>{setSort(e.target.value);setAscending(e.target.value!=="createdAt");}} className="rounded-lg border border-gray-300 px-3 text-sm">
                  {Object.entries({createdAt:"Created",name:"Name",company:"Company",city:"City",email:"Email",designation:"Designation"}).map(([k,v])=><option key={k} value={k}>{v}</option>)}
                </select>
                <button className="text-sm text-purple-700" onClick={()=>setAscending(!ascending)}>{ascending?"Ascending":"Descending"}</button>
                {/* TYPE FILTER */}

                <select
                  value={filter}
                  onChange={(e) =>
                    setFilter(e.target.value)
                  }
                  className="border border-gray-300 rounded-lg px-3 py-2 text-sm"
                >

                  <option value="All">
                    All Types
                  </option>

                  <option value="Customer">
                    Customer
                  </option>

                  <option value="Vendor">
                    Vendor
                  </option>

                  <option value="Prospect">
                    Prospect
                  </option>

                </select>

                {/* STATUS FILTER */}

                <select
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value)
                  }
                  className="border border-gray-300 rounded-lg px-3 py-2 text-sm"
                >

                  <option value="All">
                    All Status
                  </option>

                  <option value="Active">
                    Active
                  </option>

                  <option value="Inactive">
                    Inactive
                  </option>

                </select>

              </div>

            </div>

            {/* TABLE */}

            <div className="crm-table directory-table" tabIndex={0} aria-label="Contact book" role="region">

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

                  ) : filteredContacts.length === 0 ? (

                    <tr>

                      <td
                        colSpan={9}
                        className="text-center p-12 text-gray-400"
                      >

                        <Users
                          size={38}
                          className="mx-auto mb-3"
                        />

                        {error
                          ? "Unable to display contacts."
                          : "No contacts found."}

                      </td>

                    </tr>

                  ) : (

                    filteredContacts.map((contact) => (

                      <tr
                        key={contact._id}
                        className="border-b border-gray-100 hover:bg-gray-50"
                      >

                        {/* CONTACT ID */}

                        <td
                          className="px-4 py-4 text-purple-700 font-medium"
                          title={contact._id}
                        >

                          {contactId(contact._id)}

                        </td>

                        {/* CONTACT NAME */}

                        <td className="px-4 py-4">

                          <div className="flex items-center gap-3">

                            <div className="w-10 h-10 bg-purple-100 text-purple-700 rounded-full flex items-center justify-center font-semibold">

                              {String(contact.name || "")
                                .split(" ")
                                .filter(Boolean)
                                .slice(0, 2)
                                .map((word) => word[0])
                                .join("")
                                .toUpperCase()}

                            </div>

                            <div>

                              <p className="font-medium text-gray-800">

                                <Link to={"/contacts/"+contact._id} className="text-purple-700 hover:underline">{contact.name}</Link>

                              </p>

                              <p className="text-xs text-gray-400 mt-1">

                                {contact.designation}

                              </p>

                            </div>

                          </div>

                        </td>

                        {/* COMPANY */}

                        <td className="px-4 py-4">

                          {contact.company}

                        </td>

                        {/* EMAIL */}

                        <td className="px-4 py-4">

                          {contact.email}

                        </td>

                        {/* PHONE */}

                        <td className="px-4 py-4">

                          {contact.phone}

                        </td>

                        {/* CITY */}

                        <td className="px-4 py-4">

                          {contact.city}

                        </td>

                        {/* CONTACT TYPE */}

                        <td className="px-4 py-4">

                          <span className="bg-purple-100 text-purple-700 px-3 py-1 rounded-full text-xs font-medium">

                            {contact.type}

                          </span>

                        </td>

                        {/* CONTACT STATUS */}

                        <td className="px-4 py-4">

                          <span
                            className={`px-3 py-1 rounded-full text-xs font-medium ${
                              contact.status === "Active"
                                ? "bg-green-100 text-green-700"
                                : "bg-red-100 text-red-700"
                            }`}
                          >

                            {contact.status}

                          </span>

                        </td>

                        {/* ACTIONS */}

                        <td className="px-4 py-4">

                          <div className="flex items-center gap-3">

                            <button
                              onClick={() =>
                                editContact(contact)
                              }
                              disabled={
                                saving ||
                                Boolean(deletingId)
                              }
                              className="text-purple-700 hover:text-purple-900 cursor-pointer disabled:opacity-50"
                              title="Edit Contact"
                            >

                              <Pencil size={17} />

                            </button>

                            <button
                              onClick={() =>
                                deleteContact(contact)
                              }
                              disabled={
                                saving ||
                                Boolean(deletingId)
                              }
                              className="text-red-500 hover:text-red-700 cursor-pointer disabled:opacity-50"
                              title="Delete Contact"
                            >

                              {deletingId === contact._id ? (

                                <RefreshCw
                                  size={17}
                                  className="animate-spin"
                                />

                              ) : (

                                <Trash2 size={17} />

                              )}

                            </button>

                          </div>

                        </td>

                      </tr>

                    ))

                  )}

                </tbody>

              </table>

            </div>

            {/* TABLE FOOTER */}

            <div className="border-t border-gray-100 p-4 text-sm text-gray-500">

              Showing {filteredContacts.length} of{" "}
              {contacts.length} contacts

            </div>

          </div>

        <div className="order-totals grid grid-cols-2 xl:grid-cols-4 gap-3 mb-3">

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
        </main>
        <PageFooter />

      </div>

      {/* ======================================== */}
      {/* ADD / EDIT CONTACT MODAL */}
      {/* ======================================== */}

      {showModal && (

        <ModalFrame label="Contact details" onDismiss={closeModal} busy={saving}>

          <div className="bg-white rounded-xl w-full max-w-xl p-5 max-h-[90vh] overflow-y-auto">

            {/* MODAL HEADER */}

            <div className="flex justify-between items-center mb-6">

              <div>

                <h2 className="text-xl font-semibold text-gray-800">

                  {editingId
                    ? "Edit Contact"
                    : "Add New Contact"}

                </h2>

                <p className="text-sm text-gray-500 mt-1">

                  {editingId
                    ? "Update contact information."
                    : "Enter the new contact details."}

                </p>

              </div>

              <button
                onClick={closeModal}
                disabled={saving}
                aria-label="Close"
                className="text-gray-500 hover:text-gray-800 cursor-pointer disabled:opacity-50"
              >

                <X size={22} />

              </button>

            </div>

            {/* FORM ERROR */}

            {error && (

              <div className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-700 p-3 rounded-lg mb-4 text-sm">

                <AlertCircle
                  size={18}
                  className="shrink-0"
                />

                {error}

              </div>

            )}

            {/* CONTACT FORM */}

            <form
              onSubmit={saveContact}
              className="space-y-4"
            >

              <label className="block text-sm">Linked company
                <select className={inputClass} value={form.companyId} onChange={e=>{
                  const company=companies?.find(c=>c._id===e.target.value);
                  setForm({...form,companyId:e.target.value,company:company?.name||form.company,
                    city:form.city||company?.city||"",address:form.address||company?.billingAddress||""});
                }}>
                  <option value="">Unlinked company name</option>
                  {companies?.filter(c=>c.active || c._id===form.companyId).map(c=><option key={c._id} value={c._id}>{c.name}</option>)}
                </select>
              </label>
              {/* REQUIRED FIELDS */}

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

                    <label
                      htmlFor={`contact-${key}`}
                      className="block text-sm font-medium mb-2"
                    >

                      {label} *

                    </label>

                    <input
                      id={`contact-${key}`}
                      name={key}
                      readOnly={key==="company" && !!form.companyId}
                      type={type}
                      required
                      disabled={saving}
                      value={form[key]}
                      onChange={handleChange}
                      className={inputClass}
                    />

                  </div>

                ))}

              </div>

              {/* ADDRESS */}

              <div>

                <label
                  htmlFor="contact-address"
                  className="block text-sm font-medium mb-2"
                >

                  Address

                </label>

                <textarea
                  id="contact-address"
                  name="address"
                  rows={3}
                  disabled={saving}
                  value={form.address}
                  onChange={handleChange}
                  className={inputClass}
                  placeholder="Enter contact address"
                />

              </div>

              {/* TYPE AND STATUS */}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

                <div>

                  <label
                    htmlFor="contact-type"
                    className="block text-sm font-medium mb-2"
                  >

                    Contact Type

                  </label>

                  <select
                    id="contact-type"
                    name="type"
                    value={form.type}
                    disabled={saving}
                    onChange={handleChange}
                    className={inputClass}
                  >

                    <option value="Customer">
                      Customer
                    </option>

                    <option value="Vendor">
                      Vendor
                    </option>

                    <option value="Prospect">
                      Prospect
                    </option>

                  </select>

                </div>

                <div>

                  <label
                    htmlFor="contact-status"
                    className="block text-sm font-medium mb-2"
                  >

                    Status

                  </label>

                  <select
                    id="contact-status"
                    name="status"
                    value={form.status}
                    disabled={saving}
                    onChange={handleChange}
                    className={inputClass}
                  >

                    <option value="Active">
                      Active
                    </option>

                    <option value="Inactive">
                      Inactive
                    </option>

                  </select>

                </div>

              </div>

              {/* FORM BUTTONS */}

              <div className="flex justify-end gap-3 pt-4">

                <button
                  type="button"
                  disabled={saving}
                  onClick={closeModal}
                  className="border border-gray-300 px-5 py-2 rounded-lg cursor-pointer disabled:opacity-50"
                >

                  Cancel

                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="flex items-center gap-2 bg-[#700ba8] hover:bg-purple-900 text-white px-5 py-2 rounded-lg cursor-pointer disabled:opacity-50"
                >

                  {saving && (
                    <RefreshCw
                      size={16}
                      className="animate-spin"
                    />
                  )}

                  {saving
                    ? "Saving..."
                    : editingId
                    ? "Update Contact"
                    : "Save Contact"}

                </button>

              </div>

            </form>

          </div>

        </ModalFrame>

      )}

    </div>
  );
}
