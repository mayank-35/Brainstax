import { PageFooter } from "../components/WorkspaceUI";
import ModalFrame from "../components/ModalFrame";
import "../workspace.css";
import useSalesPricing,{rentalDays} from "../components/useSalesPricing";
import ProductCatalog from "../components/ProductCatalog";

import { useState, useEffect, useEffectEvent, useRef } from "react";
import { useNavigate, useLocation, useOutletContext } from "react-router-dom";
import axios from "axios";

import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";

import {
  Plus,
  Search,
  Send,
  CheckCircle,
  XCircle,
  Pencil,
  Trash2,
  X,
  Eye,
  Hash, MapPin, CalendarDays, Circle, Landmark, ListFilter,
  ArrowDownUp,
  RefreshCw,
  Users,
  UserRound,
  Building2,
  ArrowLeft,
  Check,
} from "lucide-react";

// ========================================
// API CONFIGURATION
// ========================================

const BASE_URL = (
  import.meta.env.VITE_API_URL ||
  "http://localhost:5000"
)
  .replace(/\/+$/, "")
  .replace(/\/api$/, "");

const API = `${BASE_URL}/api/quotations`;
const LEADS_API = `${BASE_URL}/api/leads`;
const CUSTOMERS_API = `${API}/customers`;
const ASSIGNEES_API = `${API}/assignees`;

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

const emptyForm = () => ({
  leadId: "",
  customerId: "",

  customer: "",
  company: "",
  email: "",
  phone: "",
  city: "",

  project: "",
  entity: "",
  assignedTo: "",

  billingAddress: "",
  shippingAddress: "",

  items: [
    {
      product: "",
      quantity: "",
      price: "",
    },
  ],

  freight: 0, freightMode: "One way", freightGST: "",
  gst: 18,

  validUntil: "",
  followUpDate: "",
  closingDate: "",

  notes: "",
});

const emptyFilters = () => ({
  quote: "",
  company: "",
  contact: "",
  city: "",
  entity: "",
  periodFrom:"",periodTo:"",
  start: "",
  end: "",
});

const money = (value) =>
  Number(value || 0).toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
  });

const dateText = (value) =>
  value && !Number.isNaN(new Date(value).getTime())
    ? new Date(value).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";

const dateInput = (value) =>
  value ? String(value).slice(0, 10) : "";

const getId = (value) =>
  typeof value === "object"
    ? value?._id || ""
    : value || "";

const quoteNumber = (q) =>
  `${q.quotationType==="Rental"?"RQ":"QT"}-${String(q._id).slice(-6).toUpperCase()}`;

const includes = (value, query) =>
  String(value ?? "")
    .toLowerCase()
    .includes(String(query ?? "").trim().toLowerCase());

const statusColors = {
  Draft: "bg-gray-100 text-gray-700",
  Sent: "bg-blue-100 text-blue-700",
  Approved: "bg-green-100 text-green-700",
  Rejected: "bg-red-100 text-red-700",
  Converted: "bg-purple-100 text-purple-700",
};

const inputClass =
  "w-full border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-[#6a0dad] focus:ring-1 focus:ring-purple-200 disabled:bg-gray-100";

const primaryButton =
  "flex items-center justify-center gap-2 bg-[#6a0dad] hover:bg-purple-900 text-white px-4 py-2.5 rounded-lg text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed";

const secondaryButton =
  "px-4 py-2.5 border border-gray-300 rounded-lg text-sm hover:bg-gray-50 disabled:opacity-50";

function Field({
  label,
  value,
  onChange,
  type = "text",
  required = false,
  readOnly = false,
  placeholder = "",
  maxLength,
}) {
  return (
    <label className="block">
      <span className="block text-sm font-medium text-gray-700 mb-1.5">
        {label}
        {required && (
          <span className="text-red-500 ml-1">*</span>
        )}
      </span>

      <input
        type={type}
        value={value ?? ""}
        onChange={(e) => onChange?.(e.target.value)}
        required={required}
        readOnly={readOnly}
        placeholder={placeholder}
        maxLength={maxLength}
        className={`${inputClass} ${
          readOnly ? "bg-gray-50 text-gray-600" : ""
        }`}
      />
    </label>
  );
}

// ========================================
// MAIN COMPONENT
// ========================================

export default function Quotations() {
  const navigate = useNavigate();
  const location = useLocation();
  const rental = new URLSearchParams(location.search).get("type")==="rental";
  const kind = rental ? "Rental" : "Sales";
  const [revision, setRevision] = useState(null);
  const [review, setReview] = useState(false);
  const [reason, setReason] = useState("");
  const opened = useRef(null);

  const { user } = useOutletContext() || {};

  const isAdmin = user?.role === "Admin";

  const currentUserId = user?._id || user?.id || "";

  const requestLock = useRef(false);

  // ========================================
  // STATES
  // ========================================

  const [quotations, setQuotations] = useState([]);
  const [leads, setLeads] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [assignees, setAssignees] = useState([]);

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");
  const [showFilters, setShowFilters] = useState(false);
  const [fields, setFields] = useState(emptyFilters());

  const [sort, setSort] = useState({
    key: "createdAt",
    asc: false,
  });

  const [showCustomerModal, setShowCustomerModal] =
    useState(false);

  const [showModal, setShowModal] = useState(false);

  const [sourceType, setSourceType] =
    useState("Customer");

  const [customerSearch, setCustomerSearch] =
    useState("");

  const [selectedSourceId, setSelectedSourceId] =
    useState("");

  const [editingId, setEditingId] = useState(null);

  const [form, setForm] = useState(emptyForm());

  const [loading, setLoading] = useState(true);
  const [sourceLoading, setSourceLoading] =
    useState(false);

  const [sourceError, setSourceError] = useState("");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // ========================================
  // FETCH QUOTATIONS
  // ========================================

  const fetchData = async signal => {
    try {
      const [quotationRes, leadRes] =
        await Promise.all([
          axios.get(API, {...getAuthConfig(), signal}),
          axios.get(LEADS_API, {...getAuthConfig(), signal}),
        ]);

      setQuotations(
        quotationRes.data.quotations || []
      );

      setLeads(leadRes.data.leads || []);
    } catch (err) {
      if (signal?.aborted) return;
      setQuotations([]);
      setLeads([]);

      setError(
        err.response?.data?.message ||
          "Unable to load quotations"
      );
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  };

  // ========================================
  // FETCH CUSTOMERS AND ASSIGNEES
  // ========================================

  const fetchSources = async () => {
    try {
      setSourceLoading(true);
      setSourceError("");

      const [customerRes, assigneeRes, leadRes] =
        await Promise.all([
          axios.get(
            CUSTOMERS_API,
            getAuthConfig()
          ),

          axios.get(
            ASSIGNEES_API,
            getAuthConfig()
          ),

          axios.get(
            LEADS_API,
            getAuthConfig()
          ),
        ]);

      setCustomers(
        customerRes.data.customers || []
      );

      setAssignees(
        assigneeRes.data.users || []
      );

      setLeads(
        leadRes.data.leads || []
      );

      return true;
    } catch (err) {
      setCustomers([]);
      setAssignees([]);
      setLeads([]);

      setSourceError(
        err.response?.data?.message ||
          "Unable to load customers and users"
      );

      return false;
    } finally {
      setSourceLoading(false);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => fetchData(controller.signal), 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, []);

  // ========================================
  // FORM HELPERS
  // ========================================

  const changeForm = (key, value) => {
    setForm((prev) => ({
      ...prev,
      [key]: value,
    }));
  };

  const changeField = (key, value) => {
    setFields((prev) => ({
      ...prev,
      [key]: value,
    }));
  };

  const resetFilters = () => {
    setSearch("");
    setFilter("All");
    setFields(emptyFilters());
  };

  // ========================================
  // AUTOMATIC GST CALCULATION
  // ========================================

  // Wait for a complete row before asking the server to price it. Zero is valid.
  const readyForPreview = form.items?.length > 0 &&
    form.items.every(item => item.price != null && item.price !== "" && Number(item.quantity) > 0);
  const pricing = useSalesPricing(form, showModal && readyForPreview, BASE_URL, getAuthConfig, rental);
  const days=rentalDays(form.rentalStart,form.rentalEnd);
  const subtotal = pricing?.subtotal;
  const gstAmount = pricing?.gstAmount;
  const total = pricing?.totalAmount;

  // ========================================
  // PRODUCT MANAGEMENT
  // ========================================

  const updateItem = (index, field, value) => {
    setForm((prev) => ({
      ...prev,

      items: prev.items.map((item, i) =>
        i === index
          ? { ...item, [field]: value }
          : item
      ),
    }));
  };

  const addItem = () => {
    if (form.items.length >= 100) return;

    setForm((prev) => ({
      ...prev,

      items: [
        ...prev.items,
        {
          product: "",
          quantity: "",
          price: "",
        },
      ],
    }));
  };

  const removeItem = (index) => {
    setForm((prev) => ({
      ...prev,

      items:
        prev.items.length > 1
          ? prev.items.filter((_, i) => i !== index)
          : prev.items,
    }));
  };

  // ========================================
  // OPEN CUSTOMER SELECTION
  // ========================================

  const openAddModal = async () => {
    setEditingId(null);
    setRevision(null);
    setForm(emptyForm());

    setError("");
    setSuccess("");
    setSourceError("");

    setSourceType("Customer");
    setCustomerSearch("");
    setSelectedSourceId("");

    setShowModal(false);
    setShowCustomerModal(true);

    await fetchSources();
  };

  const availableSources =
    sourceType === "Customer"
      ? customers
      : leads.filter(
          (lead) => lead.active!==false && !["Lost","Won"].includes(lead.status) && lead.leadType===kind && !lead.orders?.length && !lead.quotations?.some(q=>q.status!=="Cancelled") && (!lead.customerId || customers.some(c=>c._id===lead.customerId))
        );

  const filteredSources =
    availableSources.filter((item) =>
      [
        item.name,
        item.company,
        item.email,
        item.phone,
        item.city,
        item.location,
      ].some((value) =>
        includes(value, customerSearch)
      )
    );

  const selectedSource =
    availableSources.find(
      (item) => item._id === selectedSourceId
    );

  // ========================================
  // CREATE QUOTATION AFTER CUSTOMER SELECTION
  // ========================================

  const continueToQuotation = () => {
    if (!selectedSource || sourceLoading) {
      setSourceError(
        "Please select a customer or lead"
      );
      return;
    }

    const linked=sourceType==="Lead" && customers.find(c=>c._id===selectedSource.customerId);
    const source=linked?{...selectedSource,company:linked.company,billingAddress:linked.billingAddress,shippingAddress:linked.shippingAddress}:selectedSource;

    setForm({
      ...emptyForm(),

      leadId:
        sourceType === "Lead"
          ? source._id
          : "",

      customerId:
        sourceType === "Customer"
          ? source._id
          : "",

      ...(sourceType==="Lead" && source.leadType===kind && source.products?.length && {
        items:source.products.map(p=>({product:p.name,productId:p.productId,sku:p.sku,price:p.price,quantity:p.quantity,taxRate:p.taxRate}))
      }),
      customer: source.name || "",
      company: source.company || "",
      email: source.email || "",
      phone: source.phone || "",

      city:
        source.city ||
        source.location ||
        "",

      billingAddress: source.billingAddress || source.address || "",
      shippingAddress: source.shippingAddress || source.address || "",

      assignedTo: currentUserId,
    });

    setError("");
    setShowCustomerModal(false);
    setShowModal(true);
  };

  // ========================================
  // EDIT EXISTING QUOTATION
  // ========================================

  const cityOf = q => q.city || leads.find(lead => lead._id === getId(q.leadId))?.location || "";

  const openEditModal = async (quotation, action = "edit") => {
    setRevision(action === "revise" ? quotation : null);
    setReason("");
    setReview(false);
    setEditingId(quotation._id);

    setForm({
      ...emptyForm(),

      leadId: getId(quotation.leadId),
      customerId: getId(quotation.customerId),

      customer: quotation.customer || "",
      company: quotation.company || "",
      email: quotation.email || "",
      phone: quotation.phone || "",

      city: cityOf(quotation),

      project: quotation.project || "",
      entity: quotation.entity || "",

      assignedTo: getId(quotation.assignedTo),

      billingAddress:
        quotation.billingAddress || "",

      shippingAddress:
        quotation.shippingAddress || "",

      items: (quotation.items || []).map(
        (item) => ({
          ...item,
          product: item.product,
          quantity: String(item.quantity ?? ""),
          price: String(item.price ?? ""),
        })
      ),

      freight:quotation.freight ?? 0, freightMode:quotation.freightMode || "One way", freightGST:quotation.freightGST ?? "",
      rentalStart:dateInput(quotation.rentalStart),rentalEnd:dateInput(quotation.rentalEnd),
      gst: quotation.gst ?? 18,

      validUntil: dateInput(
        quotation.validUntil
      ),

      followUpDate: dateInput(
        quotation.followUpDate
      ),

      closingDate: dateInput(
        quotation.closingDate
      ),

      notes: quotation.notes || "",
    });

    setError("");
    setSuccess("");
    setSourceError("");

    setShowCustomerModal(false);
    setShowModal(true);

    if (action === "product" && quotation.items.length < 100) {
      setForm(prev => ({ ...prev, items: [...prev.items, { product: "", quantity: "", price: "" }] }));
    }
    await fetchSources();
  };

  const openRequestedQuote = useEffectEvent(() => {
    const { quoteId, action, leadId } = location.state || {};
    if(leadId && !loading && opened.current!==location.key){
      opened.current=location.key;
      setSourceType("Lead");
      setSelectedSourceId(leadId);
      setShowCustomerModal(true);
      fetchSources();
      navigate(location.pathname+location.search,{replace:true,state:null});
      return;
    }
    if (!quoteId || loading || opened.current === location.key) return;
    opened.current = location.key;
    const quote = quotations.find(q => q._id === quoteId);
    if (quote && ["Draft", "Rejected"].includes(quote.status)) openEditModal(quote, action);
    else setError("Quotation unavailable or no longer editable.");
    navigate(location.pathname+location.search, { replace: true, state: null });
  });
  useEffect(() => {
    if ((!location.state?.quoteId && !location.state?.leadId) || loading) return;
    const timer = setTimeout(() => openRequestedQuote(), 0);
    return () => clearTimeout(timer);
  }, [location, loading, quotations]);

  // ========================================
  // CLOSE MODALS
  // ========================================

  const closeModal = () => {
    if (saving) return;

    setShowModal(false);
    setShowCustomerModal(false);
    setEditingId(null);
    setRevision(null);

    setError("");
    setSourceError("");
    setForm(emptyForm());
  };

  const backToCustomers = () => {
    if (saving || editingId) return;

    setError("");
    setShowModal(false);
    setShowCustomerModal(true);
  };

  // ========================================
  // SAVE QUOTATION
  // ========================================

  const saveQuotation = async (e) => {
    e.preventDefault();

    if (requestLock.current) return;

    setError("");
    setSuccess("");

    if (
      !form.leadId &&
      !form.customerId
    ) {
      setError(
        "Please select a customer or lead"
      );
      return;
    }

    if (form.leadId && form.customerId) {
      setError(
        "Select only one quotation source"
      );
      return;
    }

    if (
      !form.items.length ||
      form.items.length > 100
    ) {
      setError(
        "Please add between 1 and 100 products"
      );
      return;
    }

    for (const item of form.items) {
      if (
        !item.product.trim() ||
        item.product.trim().length > 500
      ) {
        setError(
          "Please enter a valid product name"
        );
        return;
      }

      if (
        String(item.quantity).trim() === "" ||
        !Number.isSafeInteger(
          Number(item.quantity)
        ) ||
        Number(item.quantity) < 1
      ) {
        setError(
          "Quantity must be a positive whole number"
        );
        return;
      }

      if (
        String(item.price).trim() === "" ||
        !Number.isFinite(Number(item.price)) ||
        Number(item.price) < 0 ||
        !Number.isFinite(
          Number(item.quantity) *
            Number(item.price)
        )
      ) {
        setError(
          "Please enter a valid unit price"
        );
        return;
      }
    }

    if (!form.validUntil) {
      setError(
        "Please select quotation validity date"
      );
      return;
    }

    if (
      ![0, 5, 12, 18, 28, 40].includes(
        Number(form.gst)
      )
    ) {
      setError("Invalid GST rate");
      return;
    }

    if (!Number.isFinite(total)) {
      setError("Invalid quotation total");
      return;
    }

    if (revision && !review) {
      setReview(true);
      return;
    }
    if (revision && !reason.trim()) return;
    requestLock.current = true;
    setSaving(true);

    try {
      const payload = {
        leadId: form.leadId || null,
        customerId: form.customerId || null,

        quotationType: kind,
        ...(rental && {rentalStart:form.rentalStart,rentalEnd:form.rentalEnd}),

        city: form.city.trim(),

        project: form.project.trim(),
        entity: form.entity.trim(),

        billingAddress:
          form.billingAddress.trim(),

        shippingAddress:
          form.shippingAddress.trim(),

        items: form.items.map((item) => ({
          productId:item.productId, discountType:item.discountType || "percent", discount:item.discount || 0,
          product: item.product.trim(),
          quantity: Number(item.quantity),
          price: Number(item.price),
        })),

        freight:form.freight || 0, freightMode:form.freightMode,
        freightGST:Number(form.freightGST === "" ? form.gst : form.freightGST),
        gst: Number(form.gst),

        validUntil: form.validUntil,

        followUpDate:
          form.followUpDate || null,

        closingDate:
          form.closingDate || null,

        notes: form.notes.trim(),
      };

      // Employees cannot assign other users.
      // Preserve existing assignment during edits.

      if (isAdmin || !editingId) {
        payload.assignedTo =
          form.assignedTo || null;
      }

      if (editingId) {
        if(rental)payload.expectedUpdatedAt=quotations.find(q=>q._id===editingId)?.updatedAt;
        if (revision) Object.assign(payload, {
          revisionReason: reason.trim(),
          expectedRevision: revision.revisionNumber ?? 0,
          expectedUpdatedAt: revision.updatedAt,
        });
        await axios.put(
          `${API}/${editingId}`,
          payload,
          getAuthConfig()
        );
      } else {
        const created=await axios.post(
          API,
          payload,
          getAuthConfig()
        );
        if(form.leadId){navigate("/quotations/"+created.data.quotation._id);return;}
      }

      if (revision) { navigate("/quotations/" + editingId); return; }
      setSuccess(
        editingId
          ? "Quotation updated successfully"
          : "Quotation created successfully"
      );

      setShowModal(false);
      setShowCustomerModal(false);

      setForm(emptyForm());
      setEditingId(null);
      setRevision(null);

      setLoading(true);
      await fetchData();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to save quotation"
      );
    } finally {
      setReview(false);
      requestLock.current = false;
      setSaving(false);
    }
  };

  // ========================================
  // UPDATE QUOTATION STATUS
  // ========================================

  const updateStatus = async (id, status) => {
    if (requestLock.current) return;

    if (
      ["Approved", "Rejected"].includes(status) &&
      !isAdmin
    ) {
      setSuccess("");
      setError(
        "Only administrators can approve or reject quotations."
      );
      return;
    }

    if (
      !window.confirm(
        `Mark quotation as ${status}?`
      )
    ) {
      return;
    }

    requestLock.current = true;

    try {
      setError("");
      setSuccess("");
      setSaving(true);

      await axios.patch(
        `${API}/${id}/status`,
        {status,...(rental && {expectedUpdatedAt:quotations.find(q=>q._id===id)?.updatedAt})},
        getAuthConfig()
      );

      setSuccess(
        `Quotation marked as ${status}`
      );

      setLoading(true);
      await fetchData();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to update quotation status"
      );
    } finally {
      requestLock.current = false;
      setSaving(false);
    }
  };

  // ========================================
  // DELETE QUOTATION
  // ========================================

  const deleteQuotation = async (id) => {
    if (requestLock.current) return;

    if (
      !window.confirm(
        "Delete this quotation?"
      )
    ) {
      return;
    }

    requestLock.current = true;

    try {
      setError("");
      setSuccess("");
      setSaving(true);

      await axios.delete(
        `${API}/${id}`,
        getAuthConfig()
      );

      setSuccess(
        "Quotation deleted successfully"
      );

      setLoading(true);
      await fetchData();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to delete quotation"
      );
    } finally {
      requestLock.current = false;
      setSaving(false);
    }
  };

  const viewQuotation = (id) => {
    navigate(`/quotations/${id}`);
  };

  // ========================================
  // SEARCH, FILTER AND SORT
  // ========================================


  const activeFilters =
    Object.values(fields).filter(Boolean).length +
    Number(filter !== "All") +
    Number(Boolean(search.trim()));

  const filteredQuotations = quotations
    .filter((q) => {
      const date = dateInput(q.createdAt);

      return (
        (q.quotationType || "Sales") === kind &&
        (!rental || (
          (!fields.periodFrom || dateInput(q.rentalEnd)>=fields.periodFrom) &&
          (!fields.periodTo || dateInput(q.rentalStart)<=fields.periodTo) &&
          (!fields.periodFrom || !fields.periodTo || fields.periodFrom<=fields.periodTo)
        )) &&

        [
          quoteNumber(q),
          q.customer,
          q.company,
          q.entity,
          cityOf(q),
          ...(rental?[q.email,q.phone,q.project,q.assignedTo?.name]:[]),
          ...(q.items || []).map(item=>rental?[item.product,item.sku,item.hsn].join(" "):item.product),
        ].some((value) =>
          includes(value, search)
        ) &&

        includes(
          quoteNumber(q),
          fields.quote
        ) &&

        includes(
          q.company,
          fields.company
        ) &&

        includes(
          q.customer,
          fields.contact
        ) &&

        includes(
          cityOf(q),
          fields.city
        ) &&

        includes(
          q.entity,
          fields.entity
        ) &&

        (
          filter === "All" ||
          q.status === filter
        ) &&

        (
          !fields.start ||
          (date && date >= fields.start)
        ) &&

        (
          !fields.end ||
          (date && date <= fields.end)
        )
      );
    })
    .sort((a, b) => {
      const value = (q) => {
        if (sort.key === "quote") {
          return quoteNumber(q);
        }

        if (sort.key === "totalAmount") {
          return Number(q.totalAmount || 0);
        }

        if(sort.key==="assignedTo")return q.assignedTo?.name?.toLowerCase()||"";
        if(sort.key==="city")return String(cityOf(q)||"").toLowerCase();
        if(sort.key==="days")return rentalDays(q.rentalStart,q.rentalEnd);
        const text=String(q[sort.key]||"");
        return rental?text.toLowerCase():text;
      };

      const x = value(a);
      const y = value(b);

      return (
        (x > y ? 1 : x < y ? -1 : 0) *
        (sort.asc ? 1 : -1)
      );
    });

  const toggleSort = (key) => {
    setSort((prev) => ({
      key,
      asc:
        prev.key === key
          ? !prev.asc
          : true,
    }));
  };

  // ========================================
  // QUOTATION STATISTICS
  // ========================================

  const totalValue =
    filteredQuotations.reduce(
      (sum, q) =>
        sum + Number(q.totalAmount || 0),
      0
    );

  const ageing = [
    [0, 7],
    [8, 15],
    [16, 30],
    [31, Infinity],
  ].map(([min, max]) => {
    const count =
      filteredQuotations.filter((q) => {
        const days = Math.floor(
          (
            Date.now() -
            new Date(q.createdAt).getTime()
          ) / 86400000
        );

        return (
          q.createdAt &&
          days >= min &&
          days <= max
        );
      }).length;

    return {
      label:
        max === Infinity
          ? "31+ Days"
          : `${min}–${max} Days`,

      count,

      percent:
        filteredQuotations.length
          ? Math.round(
              count /
                filteredQuotations.length *
                100
            )
          : 0,
    };
  });

  // ========================================
  // PAGE UI
  // ========================================

  return (
    <div className="flex min-h-screen bg-[#f5f6fa]">

      <Sidebar />

      <div className="crm-surface flex-1 min-w-0">

        <Navbar />

        <main
          className="crm-page"
          style={{
            fontFamily:
              '"Source Sans Pro", "Source Sans 3", sans-serif',
          }}
        >

          {/* Page Heading */}

          <div className="flex flex-wrap justify-between items-center gap-4 mb-6">

            <div className="mr-auto flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-bold text-gray-800">
                Quotations
              </h1>

              <button className="flex items-center gap-2 text-xs text-gray-600" role="switch" aria-checked={rental}
              onClick={()=>{resetFilters();setSort({key:"createdAt",asc:false});navigate(rental?"/quotations":"/quotations?type=rental");}}>
              Sales Quotations <span className={"flex w-7 rounded-full p-0.5 "+(rental?"justify-end bg-purple-700":"bg-gray-300")}><span className="size-3 rounded-full bg-white"/></span> Rental Quotations
            </button>
            </div>

          {isAdmin && <ProductCatalog rental={rental} api={BASE_URL + "/api/products"} auth={getAuthConfig}/>}
            <button
              type="button"
              onClick={openAddModal}
              disabled={saving || loading || sourceLoading}
              className={primaryButton}
            >
              <Plus size={18} />
              New {kind} Quote
            </button>

          </div>

          {/* Messages */}

          {error &&
            !showModal &&
            !showCustomerModal && (
              <div className="bg-red-100 text-red-700 p-3 rounded-lg mb-4">
                {error}
              </div>
            )}

          {success && (
            <div className="bg-green-100 text-green-700 p-3 rounded-lg mb-4">
              {success}
            </div>
          )}

          {/* Filters Toolbar */}

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 mb-4 text-[13px] text-[#434e62]">

            <button
              type="button"
              onClick={() =>
                setShowFilters((v) => !v)
              }
              aria-expanded={showFilters} className="record-filter-button"
            >
              <ListFilter size={17} />

              Filters

              {activeFilters > 0 && (
                <span className="absolute -top-2 -right-2 bg-red-600 text-white rounded-full px-1.5 text-xs">
                  {activeFilters}
                </span>
              )}
            </button>

            {[
              ["Quote Number", Hash], ["Company", Building2], ["Contact", UserRound],
              ["City", MapPin], ["Date Range", CalendarDays], ["Entity", Landmark], ["Status", Circle],
            ].map(([label, Icon]) => (
              <button
                key={label}
                type="button"
                onClick={() =>
                  setShowFilters(true)
                }
                className="flex items-center gap-2 hover:text-[#6a0dad]"
              >
                <Icon size={13}/>{label}
              </button>
            ))}

            <button
              type="button"
              onClick={fetchData}
              disabled={loading || saving}
              className="ml-auto flex gap-2 items-center disabled:opacity-50"
            >
              <RefreshCw
                size={16}
                className={
                  loading ? "animate-spin" : ""
                }
              />

              Refresh
            </button>

          </div>

          {/* Advanced Filters */}

          {showFilters && (
            <div className="bg-white border border-[#dadee6] rounded-lg p-4 mb-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">

              {rental && fields.periodFrom && fields.periodTo && fields.periodFrom>fields.periodTo && <p role="alert">Rental window end must be on or after its start.</p>}
              <Field
                label="Search products or quotes"
                value={search}
                onChange={setSearch}
              />

              {[
                ["quote", "Quote Number"],
                ["company", "Company"],
                ["contact", "Contact"],
                ["city", "City"],
                ["entity", "Entity"],
                ["start", "Created From"],
                ["end", "Created To"],
                ...(rental?[["periodFrom","Rental window start"],["periodTo","Rental window end"]]:[]),
              ].map(([key, label]) => (
                <Field
                  key={key}
                  label={label}
                  type={
                    ["start","end","periodFrom","periodTo"].includes(key)
                      ? "date"
                      : "text"
                  }
                  value={fields[key]}
                  onChange={(value) =>
                    changeField(key, value)
                  }
                />
              ))}

              <label>
                <span className="block text-sm mb-1.5">
                  Status
                </span>

                <select
                  className={inputClass}
                  value={filter}
                  onChange={(e) =>
                    setFilter(e.target.value)
                  }
                >
                  {[
                    "All",
                    "Draft",
                    "Sent",
                    "Approved",
                    "Rejected",
                    "Converted", "Cancelled",
                  ].map((value) => (
                    <option key={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                onClick={resetFilters}
                className="text-[#6a0dad] text-sm text-left self-end py-2"
              >
                Reset Filters
              </button>

            </div>
          )}

          {/* Quotation Table */}

          <div className="crm-table directory-table">

            <div className="overflow-x-auto">

              <table className="w-full text-sm text-left">

                <thead className="bg-white">
                  <tr>

                    {[
                      ["Quote Number", "quote"],
                      ["Customer & Company", rental?"customer":null],
                      ["Status", rental?"status":null],
                      ["City", rental?"city":null],
                      ["Created On", "createdAt"],
                      ["Follow Up Date", "followUpDate"],
                      ["Closing Date", "closingDate"],
                      ...(rental?[["Rental From","rentalStart"],["Rental To","rentalEnd"],["Days","days"]]:[]),
                      ["Valid Until", "validUntil"],
                      ["Assigned To", rental?"assignedTo":null],
                      ["Value", "totalAmount"],
                      ["Entity", rental?"entity":null],
                      ["Actions", null],
                    ].map(([heading, key]) => (
                      <th
                        key={heading}
                        aria-sort={key===sort.key?(sort.asc?"ascending":"descending"):"none"}
                        className="px-3 py-3 whitespace-nowrap text-xs font-semibold text-[#6a0dad] border-b border-[#53009080]"
                      >
                        {key ? (
                          <button
                            type="button"
                            className="flex items-center gap-1"
                            onClick={() =>
                              toggleSort(key)
                            }
                          >
                            {heading}

                            <ArrowDownUp size={13} />
                          </button>
                        ) : (
                          heading
                        )}
                      </th>
                    ))}

                  </tr>
                </thead>

                <tbody>

                  {loading ? (
                    <tr>
                      <td
                        colSpan={rental?15:12}
                        className="text-center p-10"
                      >
                        Loading quotations...
                      </td>
                    </tr>
                  ) : filteredQuotations.length === 0 ? (
                    <tr>
                      <td
                        colSpan={rental?15:12}
                        className="text-center p-10 text-gray-500"
                      >
                        No quotations found
                      </td>
                    </tr>
                  ) : (
                    filteredQuotations.map((q) => (
                      <tr
                        key={q._id}
                        className="border-t border-gray-100 hover:bg-gray-50"
                      >

                        <td className="px-3 py-3">

                          <button
                            type="button"
                            onClick={() =>
                              viewQuotation(q._id)
                            }
                            className="font-semibold text-purple-700 hover:underline whitespace-nowrap"
                          >
                            {quoteNumber(q)}
                          </button>

                        </td>

                        <td className="px-3 py-3">

                          <div className="font-semibold whitespace-nowrap">
                            {q.customer}
                          </div>

                          <div className="text-xs text-gray-500">
                            {q.company || "—"}
                          </div>

                        </td>

                        <td className="px-3 py-3">

                          <span
                            className={`border border-current rounded-full px-2 py-0.5 text-xs whitespace-nowrap ${
                              statusColors[q.status] || ""
                            }`}
                          >
                            {q.status}
                          </span>

                        </td>

                        <td className="px-3 py-3">
                          {cityOf(q) || "—"}
                        </td>

                        <td className="px-3 py-3 whitespace-nowrap">
                          {dateText(q.createdAt)}
                        </td>

                        <td className="px-3 py-3 whitespace-nowrap">
                          {dateText(q.followUpDate)}
                        </td>

                        <td className="px-3 py-3 whitespace-nowrap">
                          {dateText(q.closingDate)}
                        </td>

                        <td className="px-3 py-3 whitespace-nowrap">
                          {rental?dateText(q.rentalStart):dateText(q.validUntil)}
                        </td>
                        {rental && <>
                          <td className="whitespace-nowrap p-3">{dateText(q.rentalEnd)}</td>
                          <td className="p-3">{rentalDays(q.rentalStart,q.rentalEnd)}</td>
                          <td className="whitespace-nowrap p-3">{dateText(q.validUntil)}</td>
                        </>}


                        <td className="px-3 py-3 whitespace-nowrap">
                          {q.assignedTo?.name || "—"}
                        </td>

                        <td className="px-3 py-3 whitespace-nowrap text-[#6a0dad] font-medium">
                          {money(q.totalAmount)}
                        </td>

                        <td className="px-3 py-3">
                          {q.entity || "—"}
                        </td>

                        {/* Actions */}

                        <td className="px-3 py-3">

                          <div className="flex items-center gap-3">

                            <button
                              type="button"
                              title="View Quotation"
                              aria-label="View Quotation"
                              onClick={() =>
                                viewQuotation(q._id)
                              }
                              className="text-purple-700 hover:text-purple-900"
                            >
                              <Eye size={19} />
                            </button>

                            {["Draft", "Rejected"].includes(
                              q.status
                            ) && (
                              <>
                                <button
                                  type="button"
                                  disabled={saving || sourceLoading}
                                  title="Edit Quotation"
                                  aria-label="Edit Quotation"
                                  onClick={() =>
                                    openEditModal(q)
                                  }
                                  className="text-blue-600"
                                >
                                  <Pencil size={17} />
                                </button>

                                <button
                                  type="button"
                                  disabled={saving}
                                  title="Delete Quotation"
                                  aria-label="Delete Quotation"
                                  onClick={() =>
                                    deleteQuotation(q._id)
                                  }
                                  className="text-red-600"
                                >
                                  <Trash2 size={17} />
                                </button>
                              </>
                            )}

                            {q.status === "Draft" && (
                              <button
                                type="button"
                                disabled={saving}
                                title="Mark as Sent"
                                aria-label="Mark as Sent"
                                onClick={() =>
                                  updateStatus(
                                    q._id,
                                    "Sent"
                                  )
                                }
                                className="text-purple-700"
                              >
                                <Send size={17} />
                              </button>
                            )}

                            {q.status === "Sent" &&
                              isAdmin && (
                                <>
                                  <button
                                    type="button"
                                    disabled={saving}
                                    title="Approve"
                                    aria-label="Approve"
                                    onClick={() =>
                                      updateStatus(
                                        q._id,
                                        "Approved"
                                      )
                                    }
                                    className="text-green-600"
                                  >
                                    <CheckCircle size={19} />
                                  </button>

                                  <button
                                    type="button"
                                    disabled={saving}
                                    title="Reject"
                                    aria-label="Reject"
                                    onClick={() =>
                                      updateStatus(
                                        q._id,
                                        "Rejected"
                                      )
                                    }
                                    className="text-red-600"
                                  >
                                    <XCircle size={19} />
                                  </button>
                                </>
                              )}

                            {q.status === "Sent" &&
                              !isAdmin && (
                                <span className="text-xs text-amber-600 whitespace-nowrap">
                                  Awaiting Approval
                                </span>
                              )}

                            {[
                              "Approved",
                              "Converted", "Cancelled",
                            ].includes(q.status) && (
                              <span className="text-xs text-gray-400">
                                Locked
                              </span>
                            )}

                          </div>

                        </td>

                      </tr>
                    ))
                  )}

                </tbody>

              </table>

            </div>

          </div>

          {/* Summary Cards */}

          <div className="grid lg:grid-cols-2 gap-3 mt-3">

            <div className="grid gap-3">

              <div className="bg-white rounded-xl border border-gray-300 px-6 py-4">

                <p className="text-sm text-gray-500">
                  Total Value
                </p>

                <p className="mt-3 text-xl font-medium">
                  {money(totalValue)}
                </p>

                <p className="text-xs text-[#6a0dad] mt-2">
                  Matching quotations
                </p>

              </div>

              <div className="bg-white rounded-xl border border-gray-300 px-6 py-4">

                <p className="text-sm text-gray-500">
                  Total Quotes
                </p>

                <p className="mt-3 text-xl font-medium">
                  {filteredQuotations.length}
                </p>

                <p className="text-xs text-[#6a0dad] mt-2">
                  Of {quotations.length} accessible quotations
                </p>

              </div>

            </div>

            <div className="bg-white rounded-xl border border-gray-300 px-6 py-4">

              <h2 className="font-semibold text-sm mb-5">
                Quote Ageing
              </h2>

              {ageing.map((item) => (
                <div
                  key={item.label}
                  className="mb-4"
                >

                  <div className="flex justify-between text-xs mb-2">

                    <span>{item.label}</span>

                    <span className="text-gray-500">
                      {item.count} quotes · {item.percent}%
                    </span>

                  </div>

                  <div className="h-3.5 rounded-full bg-[#e3cef0] overflow-hidden">

                    <div
                      className="h-full bg-linear-to-r from-[#6a0dad] to-[#873bc4]"
                      style={{
                        width: `${item.percent}%`,
                      }}
                    />

                  </div>

                </div>
              ))}

            </div>

          </div>

        </main>
        <PageFooter />

      </div>

      {/* ========================================
          SELECT CUSTOMER MODAL
      ======================================== */}

      {showCustomerModal && (
        <ModalFrame label="Select customer" onDismiss={closeModal} busy={saving}>

          <div
            aria-labelledby="customer-modal-title"
            className="bg-white w-full max-w-[530px] rounded-2xl shadow-xl overflow-hidden"
          >

            {/* Modal Heading */}

            <div className="flex items-center justify-between px-6 py-5 border-b">

              <h2
                id="customer-modal-title"
                className="text-xl font-semibold text-gray-800"
              >
                Select Customer
              </h2>

              <button
                type="button"
                aria-label="Close customer selection"
                onClick={closeModal}
                className="text-gray-500 hover:text-gray-800"
              >
                <X size={22} />
              </button>

            </div>

            <div className="p-6">

              {/* Customer and Lead Tabs */}

              <div className="flex gap-2 mb-5">

                {[
                  ["Customer", Users, "Customers"],
                  ["Lead", UserRound, "Existing Leads"],
                ].map(([type, Icon, label]) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => {
                      setSourceType(type);
                      setSelectedSourceId("");
                      setCustomerSearch("");
                    }}
                    className={`flex flex-1 items-center justify-center gap-2 border rounded-lg py-2.5 text-sm ${
                      sourceType === type
                        ? "bg-purple-50 border-[#6a0dad] text-[#6a0dad]"
                        : "border-gray-200 text-gray-600"
                    }`}
                  >
                    <Icon size={17} />
                    {label}
                  </button>
                ))}

              </div>

              {/* Search */}

              <div className="relative mb-4">

                <Search
                  size={18}
                  className="absolute left-3 top-3 text-gray-400"
                />

                <input
                  type="search"
                  autoFocus
                  placeholder={
                    sourceType === "Customer"
                      ? "Search Customer"
                      : "Search Lead"
                  }
                  value={customerSearch}
                  onChange={(e) =>
                    setCustomerSearch(e.target.value)
                  }
                  className={`${inputClass} pl-10 py-3`}
                />

              </div>

              {sourceError && (
                <div className="bg-red-50 text-red-700 text-sm p-3 rounded-lg mb-3">

                  {sourceError}

                  <button
                    type="button"
                    onClick={fetchSources}
                    disabled={sourceLoading}
                    className="block underline mt-2"
                  >
                    Retry
                  </button>

                </div>
              )}

              {/* Customer List */}

              <div className="max-h-[330px] min-h-[140px] overflow-y-auto space-y-2">

                {sourceLoading ? (
                  <div className="py-12 text-center text-gray-500 text-sm">
                    Loading customers and leads...
                  </div>
                ) : filteredSources.length === 0 ? (
                  <div className="py-10 text-center">

                    <Users
                      size={32}
                      className="mx-auto mb-3 text-gray-300"
                    />

                    <p className="text-sm text-gray-500">
                      No matching {sourceType.toLowerCase()}s found
                    </p>

                    {sourceType === "Customer" && (
                      <button
                        type="button"
                        onClick={() =>
                          navigate("/contacts")
                        }
                        className="text-sm text-[#6a0dad] mt-3 hover:underline"
                      >
                        Add a customer in Contacts
                      </button>
                    )}

                  </div>
                ) : (
                  filteredSources.map((item) => (
                    <button
                      key={item._id}
                      type="button"
                      onClick={() =>
                        setSelectedSourceId(item._id)
                      }
                      className={`w-full flex items-center gap-3 text-left p-3 border rounded-xl transition ${
                        selectedSourceId === item._id
                          ? "border-[#6a0dad] bg-purple-50"
                          : "border-gray-200 hover:border-purple-300"
                      }`}
                    >

                      <div className="w-11 h-11 rounded-full bg-purple-100 text-[#6a0dad] flex items-center justify-center font-semibold shrink-0">
                        {(item.name || "C")
                          .charAt(0)
                          .toUpperCase()}
                      </div>

                      <div className="flex-1 min-w-0">

                        <p className="font-semibold text-sm text-gray-800">
                          {item.name}
                        </p>

                        <p className="text-xs text-gray-500 truncate">
                          {item.company || "Individual"}
                        </p>

                        <p className="text-xs text-gray-400 truncate mt-1">
                          {item.email || item.phone || ""}
                          {(item.city || item.location)
                            ? ` · ${item.city || item.location}`
                            : ""}
                        </p>

                      </div>

                      {selectedSourceId === item._id && (
                        <div className="w-6 h-6 bg-[#6a0dad] rounded-full flex items-center justify-center text-white shrink-0">
                          <Check size={15} />
                        </div>
                      )}

                    </button>
                  ))
                )}

              </div>

            </div>

            {/* Modal Footer */}

            <div className="flex justify-end gap-3 border-t px-6 py-4">

              <button
                type="button"
                onClick={closeModal}
                className={secondaryButton}
              >
                Close
              </button>

              <button
                type="button"
                onClick={continueToQuotation}
                disabled={
                  !selectedSource ||
                  sourceLoading ||
                  Boolean(sourceError)
                }
                className={primaryButton}
              >
                Create
              </button>

            </div>

          </div>

        </ModalFrame>
      )}

      {/* ========================================
          CREATE / EDIT QUOTATION MODAL
      ======================================== */}

      {showModal && (
        <ModalFrame label="Quotation" onDismiss={closeModal} busy={saving} wide>

          <div
            aria-labelledby="quotation-modal-title"
            className="crm-wide bg-white w-full max-w-5xl rounded-2xl shadow-xl max-h-[94vh] overflow-y-auto"
          >

            {/* Header */}

            <div className="sticky top-0 z-10 bg-white flex items-center justify-between px-6 py-5 border-b">

              <div className="flex items-center gap-3">

                {!editingId && (
                  <button
                    type="button"
                    onClick={backToCustomers}
                    disabled={saving}
                    aria-label="Back to customer selection"
                    className="text-gray-500 hover:text-[#6a0dad]"
                  >
                    <ArrowLeft size={21} />
                  </button>
                )}

                <div>

                  <h2
                    id="quotation-modal-title"
                    className="text-xl font-bold text-gray-800"
                  >
                    {editingId
                      ? "Edit "+kind+" Quotation"
                      : "New "+kind+" Quote"}
                  </h2>

                  <p className="text-sm text-gray-500 mt-1">
                    Manage quotation details and products
                  </p>

                </div>

              </div>

              <button
                type="button"
                onClick={closeModal}
                disabled={saving}
                aria-label="Close quotation form"
              >
                <X size={22} />
              </button>

            </div>

            {review && revision && (
              <dialog ref={el => { if (el && !el.open) el.showModal(); }}
                onCancel={e => { e.preventDefault(); if (!saving) setReview(false); }}
                className="crm-popup m-auto w-[min(94vw,540px)] rounded-xl bg-white backdrop:bg-black/35">
                <h2 className="border-b border-purple-400 p-5 text-lg text-purple-700">Revise Quote</h2>
                <form onSubmit={saveQuotation} className="grid grid-cols-[30%_1fr] items-center gap-2 p-5 text-xs">
                  {[
                    ["Revision No.", "R" + ((revision.revisionNumber ?? 0) + 1)],
                    ["Date of revision", new Date().toLocaleDateString("en-IN")],
                    ["Time of revision", new Date().toLocaleTimeString([], {hour:"2-digit", minute:"2-digit"})],
                    ["Revised by", user?.name || "Current user"],
                    ["Previous Value", money(revision.totalAmount)],
                    ["New Value", money(total)]
                  ].map(([label,value]) => <label key={label} className="contents">
                    <span className="font-semibold">{label}</span>
                    <input className="rounded-lg border border-gray-200 p-3 text-gray-600" readOnly value={value}/>
                  </label>)}
                  <label htmlFor="reason" className="self-start pt-3 font-semibold">Reason for revision</label>
                  <textarea id="reason" required maxLength={1000} rows={4} value={reason}
                    onChange={e => setReason(e.target.value)} className="rounded-lg border border-gray-200 p-3"/>
                  <div className="col-span-2 mt-7 flex justify-end gap-2">
                    <button type="button" disabled={saving} onClick={() => setReview(false)}
                      className="rounded-lg border border-purple-700 px-8 text-purple-700">Close</button>
                    <button disabled={saving || !reason.trim()} className={primaryButton}>{saving ? "Saving…" : "Update"}</button>
                  </div>
                </form>
              </dialog>
            )}
            <form onSubmit={saveQuotation}>

              <fieldset
                disabled={saving}
                className="p-6 space-y-6"
              >

                {error && (
                  <div
                    role="alert"
                    className="bg-red-100 text-red-700 p-3 rounded-lg"
                  >
                    {error}
                  </div>
                )}

                {sourceError && (
                  <div className="bg-red-50 text-red-700 p-3 rounded-lg text-sm">

                    {sourceError}

                    <button
                      type="button"
                      onClick={fetchSources}
                      disabled={sourceLoading}
                      className="ml-3 underline"
                    >
                      Retry
                    </button>

                  </div>
                )}

                {/* Customer Summary */}

                <div className="flex items-center justify-between flex-wrap gap-3 p-4 bg-purple-50 border border-purple-100 rounded-xl">

                  <div className="flex items-center gap-3">

                    <div className="w-12 h-12 rounded-xl bg-white text-[#6a0dad] flex items-center justify-center">
                      <Building2 size={24} />
                    </div>

                    <div>

                      <p className="font-semibold text-gray-800">
                        {form.customer}
                      </p>

                      <p className="text-sm text-gray-500">
                        {form.company || "Individual"}
                      </p>

                    </div>

                  </div>

                  <span className="text-xs text-[#6a0dad] bg-white border border-purple-200 px-3 py-1 rounded-full">
                    {form.customerId
                      ? "Customer"
                      : "Existing Lead"}
                  </span>

                </div>

                {/* Customer Information */}

                <section className="border border-gray-200 rounded-xl p-5">

                  <h3 className="font-semibold text-gray-800 mb-4">
                    Customer Information
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">

                    <Field
                      label="Customer Name"
                      value={form.customer}
                      readOnly
                    />

                    <Field
                      label="Company"
                      value={form.company}
                      readOnly
                    />

                    <Field
                      label="Email"
                      value={form.email}
                      readOnly
                    />

                    <Field
                      label="Phone"
                      value={form.phone}
                      readOnly
                    />

                    <Field
                      label="City"
                      value={form.city}
                      maxLength={200}
                      onChange={(value) =>
                        changeForm("city", value)
                      }
                    />

                  </div>

                </section>

                {/* Quotation Information */}

                <section className="border border-gray-200 rounded-xl p-5">

                  <h3 className="font-semibold text-gray-800 mb-4">
                    Quotation Information
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">

                    <Field
                      label="Project"
                      value={form.project}
                      placeholder="Enter project name"
                      maxLength={200}
                      onChange={(value) =>
                        changeForm("project", value)
                      }
                    />

                    <Field
                      label="Entity"
                      value={form.entity}
                      placeholder="Enter entity"
                      maxLength={200}
                      onChange={(value) =>
                        changeForm("entity", value)
                      }
                    />

                    <label>

                      <span className="block text-sm font-medium text-gray-700 mb-1.5">
                        Assigned To
                      </span>

                      <select
                        value={form.assignedTo}
                        disabled={
                          sourceLoading ||
                          (!isAdmin && Boolean(editingId))
                        }
                        onChange={(e) =>
                          changeForm(
                            "assignedTo",
                            e.target.value
                          )
                        }
                        className={inputClass}
                      >

                        <option value="">
                          Unassigned
                        </option>

                        {form.assignedTo &&
                          !assignees.some(
                            (item) =>
                              item._id === form.assignedTo
                          ) && (
                            <option value={form.assignedTo}>
                              Existing assignee
                            </option>
                          )}

                        {assignees.map((item) => (
                          <option
                            key={item._id}
                            value={item._id}
                          >
                            {item.name} ({item.role})
                          </option>
                        ))}

                      </select>

                    </label>
                    {rental && <>
                      <Field label="Rental From" type="date" required value={form.rentalStart || ""} onChange={v=>changeForm("rentalStart",v)}/>
                      <Field label="Rental To" type="date" required value={form.rentalEnd || ""} onChange={v=>changeForm("rentalEnd",v)}/>
                      <p className="self-end rounded-lg bg-purple-50 p-3 text-sm text-purple-800">{days?days+" billable day"+(days===1?"":"s")+" (inclusive)":form.rentalStart&&form.rentalEnd?"Rental To must be on or after Rental From":"Select both rental dates"}</p>
                    </>}

                    <Field
                      label="Valid Until"
                      type="date"
                      required
                      value={form.validUntil}
                      onChange={(value) =>
                        changeForm(
                          "validUntil",
                          value
                        )
                      }
                    />

                    <Field
                      label="Follow Up Date"
                      type="date"
                      value={form.followUpDate}
                      onChange={(value) =>
                        changeForm(
                          "followUpDate",
                          value
                        )
                      }
                    />

                    <Field
                      label="Closing Date"
                      type="date"
                      value={form.closingDate}
                      onChange={(value) =>
                        changeForm(
                          "closingDate",
                          value
                        )
                      }
                    />

                  </div>

                </section>

                {/* Address Information */}

                <section className="border border-gray-200 rounded-xl p-5">

                  <div className="flex flex-wrap items-center justify-between gap-2 mb-4">

                    <h3 className="font-semibold text-gray-800">
                      Address Information
                    </h3>

                    <button
                      type="button"
                      onClick={() =>
                        changeForm(
                          "shippingAddress",
                          form.billingAddress
                        )
                      }
                      className="text-sm text-[#6a0dad] hover:underline"
                    >
                      Copy Billing to Shipping
                    </button>

                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

                    <label>

                      <span className="block text-sm font-medium text-gray-700 mb-2">
                        Billing Address
                      </span>

                      <textarea
                        rows={3}
                        maxLength={2000}
                        value={form.billingAddress}
                        onChange={(e) =>
                          changeForm(
                            "billingAddress",
                            e.target.value
                          )
                        }
                        className={inputClass}
                        placeholder="Enter billing address"
                      />

                    </label>

                    <label>

                      <span className="block text-sm font-medium text-gray-700 mb-2">
                        Shipping Address
                      </span>

                      <textarea
                        rows={3}
                        maxLength={2000}
                        value={form.shippingAddress}
                        onChange={(e) =>
                          changeForm(
                            "shippingAddress",
                            e.target.value
                          )
                        }
                        className={inputClass}
                        placeholder="Enter shipping address"
                      />

                    </label>

                  </div>

                </section>

                {/* Product Information */}

                <section className="border border-gray-200 rounded-xl overflow-hidden">

                  <div className="flex flex-wrap justify-between items-center gap-2 p-5">

                    <h3 className="font-semibold text-gray-800">
                      Quotation Products
                    </h3>

                    <ProductCatalog rental={rental} api={BASE_URL + "/api/products"} auth={getAuthConfig} pick={p => {
                      setForm(prev => {
                        const items = [...prev.items];
                        const index = items.findIndex(i=>!i.product.trim());
                        if (index < 0 && items.length >= 100) return prev;
                        items[index < 0 ? items.length : index] = {
                          product:p.name,productId:p._id,sku:p.sku,unit:p.unit,hsn:p.hsn,
                          price:String(rental?p.rentalPrice:p.sellingPrice),quantity:"1",taxRate:p.gst
                        };
                        return {...prev,items};
                      });
                    }}/>
                    <button
                      type="button"
                      onClick={addItem}
                      disabled={form.items.length >= 100}
                      className="flex items-center gap-1 text-sm text-[#6a0dad] font-semibold disabled:opacity-50"
                    >
                      <Plus size={17} />
                      Add Product
                    </button>

                  </div>

                  <div className="overflow-x-auto">

                    <table className="w-full min-w-[650px] text-sm">

                      <thead className="bg-purple-50 text-[#6a0dad]">

                        <tr>

                          <th className="p-3 text-left">
                            #
                          </th>

                          <th className="p-3 text-left">
                            Product Name
                          </th>

                          <th className="p-3 text-left">
                            Quantity
                          </th>

                          <th className="p-3 text-left">
                            {rental?"Daily rate":"Unit Price"}
                          </th>

                          <th className="p-3 text-left">Discount</th>
                          <th className="p-3 text-right">
                            Amount
                          </th>

                          <th className="p-3 text-center">
                            Action
                          </th>

                        </tr>

                      </thead>

                      <tbody>

                        {form.items.map((item, index) => (
                          <tr
                            key={index}
                            className="border-t border-gray-100"
                          >

                            <td className="p-3 text-gray-500">
                              {index + 1}
                            </td>

                            <td className="p-3 min-w-[220px]">

                              <input
                                  readOnly={Boolean(item.productId)}
                                type="text"
                                required
                                maxLength={500}
                                aria-label={`Product ${index + 1}`}
                                placeholder="Enter product name"
                                value={item.product}
                                onChange={(e) =>
                                  updateItem(
                                    index,
                                    "product",
                                    e.target.value
                                  )
                                }
                                className={inputClass}
                              />
                                {item.productId && <div className="mt-1 text-xs text-purple-700">{item.sku} · {item.unit} · GST {item.taxRate}%
                                  <button type="button" className="ml-2 underline" onClick={()=>setForm(prev=>({...prev,items:prev.items.map((line,i)=>i===index?{product:"",price:"",quantity:"1"}:line)}))}>Clear</button></div>}

                            </td>

                            <td className="p-3 w-28">

                              <input
                                type="number"
                                required
                                min="1"
                                step="1"
                                aria-label={`Quantity ${index + 1}`}
                                placeholder="Qty"
                                value={item.quantity}
                                onChange={(e) =>
                                  updateItem(
                                    index,
                                    "quantity",
                                    e.target.value
                                  )
                                }
                                className={inputClass}
                              />

                            </td>

                            <td className="p-3 w-36">

                              <input
                                type="number"
                                required
                                min="0"
                                step="0.01"
                                aria-label={`Unit price ${index + 1}`}
                                placeholder="Price"
                                value={item.price}
                                onChange={(e) =>
                                  updateItem(
                                    index,
                                    "price",
                                    e.target.value
                                  )
                                }
                                className={inputClass}
                              />

                            </td>

                              <td className="min-w-40 p-3">
                                <div className="flex gap-1">
                                  <select aria-label="Discount type" value={item.discountType||"percent"} onChange={e=>updateItem(index,"discountType",e.target.value)}>
                                    <option value="percent">%</option><option value="fixed">₹</option>
                                  </select>
                                  <input type="number" aria-label="Line discount" min="0" step="0.01" max={item.discountType==="fixed"?undefined:100} className={inputClass}
                                    value={item.discount ?? 0} onChange={e=>updateItem(index,"discount",e.target.value)}/>
                                </div>
                              </td>
                              <td className="p-3 text-right font-medium whitespace-nowrap">
                                {pricing?.lines ? money(pricing.lines[index].base/100) : "—"}

                            </td>

                            <td className="p-3 text-center">

                              <button
                                type="button"
                                disabled={form.items.length === 1}
                                aria-label={`Remove product ${index + 1}`}
                                onClick={() =>
                                  removeItem(index)
                                }
                                className="text-red-600 disabled:opacity-30"
                              >
                                <Trash2 size={17} />
                              </button>

                            </td>

                          </tr>
                        ))}

                      </tbody>

                    </table>

                  </div>



                </section>

                {/* Notes and Pricing */}

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">

                  <section className="border border-gray-200 rounded-xl p-5">

                    <h3 className="font-semibold text-gray-800 mb-4">
                      Notes / Terms and Conditions
                    </h3>

                    <textarea
                      rows={6}
                      maxLength={5000}
                      aria-label="Quotation notes"
                      value={form.notes}
                      onChange={(e) =>
                        changeForm(
                          "notes",
                          e.target.value
                        )
                      }
                      placeholder="Enter quotation notes..."
                      className={inputClass}
                    />

                  </section>

                  <section className="bg-purple-50 border border-purple-100 rounded-xl p-5 space-y-4">

                    <h3 className="font-semibold text-[#6a0dad]">
                      Quotation Summary
                    </h3>

                    <div className="flex justify-between text-sm">

                      <span>Subtotal</span>

                      <span className="font-medium">
                        {money(subtotal)}
                      </span>

                    </div>

                    <div className="grid grid-cols-2 items-center gap-2 text-sm">
                      <select aria-label="Freight type" className={inputClass} value={form.freightMode} onChange={e=>setForm({...form,freightMode:e.target.value})}>
                        {["One way","Two Way","FOR Basis"].map(v=><option key={v} value={v}>Freight ({v})</option>)}
                      </select>
                      <input type="number" min="0" step="0.01" aria-label="Freight amount" className={inputClass} value={form.freight} onChange={e=>setForm({...form,freight:e.target.value})}/>
                      <label htmlFor="freight-gst">Freight GST</label>
                      <select id="freight-gst" className={inputClass} value={form.freightGST} onChange={e=>setForm({...form,freightGST:e.target.value})}>
                        <option value="">Default GST</option>
                        {[0,5,12,18,28,40].map(r=><option key={r} value={r}>{r}%</option>)}
                      </select>
                    </div>
                    {rental && days>0 && <p className="text-xs text-purple-700">Quantity &times; daily rate &times; {days} billable day{days===1?"":"s"}, less line discounts. Freight is charged once.</p>}
                    {pricing?.error && <p role="alert" className="text-xs text-red-700">{pricing.error}</p>}
                    <div className="flex justify-between items-center gap-4">

                      <label
                        htmlFor="quotation-gst"
                        className="text-sm"
                      >
                        Default GST rate
                      </label>

                      <select
                        id="quotation-gst"
                        value={form.gst}
                        onChange={(e) =>
                          changeForm(
                            "gst",
                            Number(e.target.value)
                          )
                        }
                        className="bg-white border border-purple-200 rounded-lg px-3 py-2 text-sm outline-none"
                      >

                        {[0, 5, 12, 18, 28, 40].map(
                          (rate) => (
                            <option
                              key={rate}
                              value={rate}
                            >
                              {rate}%
                            </option>
                          )
                        )}

                      </select>

                    </div>

                    <div className="flex justify-between text-sm">

                      <span>
                        GST Amount
                      </span>

                      <span>
                        {money(gstAmount)}
                      </span>

                    </div>

                    <div className="border-t border-purple-200 pt-4 flex justify-between items-center text-lg font-bold text-[#6a0dad]">

                      <span>Total Amount</span>

                      <span>{pricing?.lines ? money(total) : "—"}</span>

                    </div>

                  </section>

                </div>

              </fieldset>

              {/* Form Footer */}

              <div className="sticky bottom-0 bg-white border-t px-6 py-4 flex flex-wrap justify-end gap-3">

                <button
                  type="button"
                  disabled={saving}
                  onClick={closeModal}
                  className={secondaryButton}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving || sourceLoading || !pricing?.lines}
                  className={primaryButton}
                >
                  {saving
                    ? "Saving..."
                    : editingId
                    ? revision ? "Review Revision" : "Update Quotation"
                    : "Save Quotation"}
                </button>

              </div>

            </form>

          </div>

        </ModalFrame>
      )}

    </div>
  );
}
