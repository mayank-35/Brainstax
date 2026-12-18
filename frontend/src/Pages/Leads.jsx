import ModalFrame from "../components/ModalFrame";
import "../workspace.css";
import "./Leads.css";
import {CustomerPicker} from "./Companies";

import { useState, useEffect, useCallback, useRef } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";

import { ArrowDown, ArrowRight, ArrowUp, Building2, CalendarDays, ChevronDown, Circle,
  CircleUserRound, Ellipsis, ListFilter, MapPin, Phone, Plus, Pencil, Trash2, X } from "lucide-react";
import {apiRoot,auth as getAuthConfig,button,input,money,useRecord} from "../components/recordApi";

const API_URL=apiRoot+"/leads";
const stages=["Open","Qualified","Proposal","Negotiation","Won","Lost"];
const day=value=>value?.slice(0,10)||"";
const columns = {
  name: "Lead Name", company: "Company & Contact", status: "Status",
  leadType: "Type", location: "City", source: "Source", createdAt: "Date Created",
  followUp: "Follow Up Date", closingDate: "Closing Date", salespersonName: "Assigned To", value: "Value",
};
const sortOptions = { ...columns, priority: "Priority" };
const dateFormat = new Intl.DateTimeFormat("en-US", {
  month: "short", day: "numeric", year: "numeric", timeZone: "UTC",
});
const showDate = value => value && Number.isFinite(Date.parse(value)) ? dateFormat.format(new Date(value)) : "—";
const amount = value => Number(value).toLocaleString("en-IN", {
  style: "currency", currency: "INR", minimumFractionDigits: 0, maximumFractionDigits: 2,
});
const filterItems = [
  ["company", "Company", Building2], ["status", "Status", Circle],
  ["leadType", "Type", Circle], ["location", "City", MapPin],
  ["source", "Source", Circle], ["dates", "Date Range", CalendarDays],
  ["value", "Value", Circle],
];

function LeadFilters({ leads, filters, setFilters, status, setStatus, kind, setKind,
  search, setSearch, reset, dueCount, sort, direction, setSort }) {
  const [panel, setPanel] = useState("");
  const bar = useRef(null);
  const trigger = useRef(null);
  useEffect(() => {
    if (!panel) return;
    const dismiss = event => {
      if (!bar.current?.contains(event.target)) setPanel("");
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [panel]);

  const active = {
    ...filters, leadType: kind !== "All", status: status !== "All",
    dates: filters.from || filters.to, value: filters.min || filters.max,
  };
  const count = [search.trim(), ...filterItems.map(([key]) => active[key]),
    filters.priority, filters.salespersonName, filters.due].filter(Boolean).length;
  const update = (key, value) => setFilters(previous => ({ ...previous, [key]: value }));
  const toggle = (key, event) => {
    trigger.current = event.currentTarget;
    setPanel(panel === key ? "" : key);
  };
  const close = () => {
    setPanel("");
    trigger.current?.focus();
  };
  const visible = key => panel === "all" || panel === key;
  return (
    <div className="lead-filters" ref={bar}
      onKeyDown={event => { if (panel && event.key === "Escape") close(); }}
      onBlur={event => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setPanel("");
      }}>
      <button type="button" className="lead-filter-toggle" aria-expanded={panel === "all"}
        onClick={event => toggle("all", event)}>
        <ListFilter size={18}/> Filters
        {count > 0 && <span className="lead-filter-count">{count}</span>}
      </button>
      <label className="lead-search">
        <CircleUserRound size={13}/>
        <input type="search" aria-label="Search leads, contacts or products"
          placeholder="Search leads, contacts or products" value={search}
          onFocus={() => setPanel("")} onChange={event => setSearch(event.target.value)} />
        <span>Lead Name</span>
      </label>
      {filterItems.map(([key, label, Icon]) => (
        <button type="button" key={key} aria-expanded={panel === key}
          className={active[key] ? "has-filter" : ""}
          onClick={event => toggle(key, event)}>
          <Icon size={Icon === Circle ? 10 : 14}/>{label}
        </button>
      ))}
      {count > 0 && !panel && <button type="button" onClick={reset}><X size={14}/>Clear filters</button>}
      {panel && (
        <section aria-label="Lead filters" className="lead-filter-panel">
          {visible("status") && (
            <label>Lead status
              <select value={status} onChange={event => setStatus(event.target.value)}>
                <option value="All">All active</option>
                {stages.map(stage => <option key={stage}>{stage}</option>)}
                <option value="Inactive">Deactivated</option>
              </select>
            </label>
          )}
          {visible("leadType") && (
            <label>Lead category
              <select value={kind} onChange={event => setKind(event.target.value)}>
                <option value="All">All types</option><option>Sales</option><option>Rental</option>
              </select>
            </label>
          )}
          {["company", "location", "source", "priority", "salespersonName"].filter(visible).map(key => (
            <label key={key}>{key === "company" ? "Company" : sortOptions[key]}
              <select value={filters[key] || ""} onChange={event => update(key, event.target.value)}>
                <option value="">All</option>
                {[...new Set(leads.map(lead => lead[key]).filter(Boolean))].sort().map(value =>
                  <option key={value}>{value}</option>)}
              </select>
            </label>
          ))}
          {[["dates","from","Created from"],["dates","to","Created through"],
            ["value","min","Minimum value"],["value","max","Maximum value"]]
            .filter(([group]) => visible(group)).map(([group, key, label]) => (
              <label key={key}>{label}
                <input type={group === "dates" ? "date" : "number"} step={group === "value" ? "any" : undefined}
                  value={filters[key] || ""} onChange={event => update(key, event.target.value)} />
              </label>
            ))}
          {panel === "all" && <>
            <label className="hidden md:block">Sort by
              <select value={sort} onChange={event => setSort([event.target.value, direction])}>
                {Object.entries(sortOptions).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>
            <button className={button+" hidden md:block"} onClick={() => setSort([sort, -direction])}>
              {direction > 0 ? "Ascending" : "Descending"}
            </button>
            <button className={button} aria-pressed={!!filters.due}
              onClick={() => { setStatus("All"); update("due", !filters.due); }}>
              {filters.due ? "Show all reminders" : "Due reminders"} ({dueCount})
            </button>
          </>}
          <div className="col-span-full flex flex-wrap justify-end gap-2">
            <button className={button} onClick={reset}>Clear filters</button>
            <button className="rounded-lg bg-purple-800 px-4 py-2 text-white" onClick={close}>Done</button>
          </div>
        </section>
      )}
    </div>
  );
}

function LeadRow({ lead, open, edit, actions }) {
  const phone = String(lead.phone || "").replace(/[\s().-]/g, "");
  const canCall = /^\+?\d{3,15}$/.test(phone);
  const follow = lead.followUp && new Date(lead.followUp);
  const editable = lead.active && lead.nextStatuses?.length > 0;
  return (
    <tr className="grid grid-cols-2 items-center gap-3 p-4 md:table-row">
      <td>
        <button className="lead-link" title={lead.name} onClick={open}>{lead.name}</button>
        <small className="block md:hidden">{lead.priority} priority</small>
      </td>
      <td>
        <strong className="block truncate" title={lead.company}>{lead.company}</strong>
        <small className="block truncate" title={lead.phone}>{lead.phone}</small>
      </td>
      <td>
        <span className="lead-status" data-status={lead.active ? lead.status : "Deactivated"}>
          {lead.active ? lead.status : "Deactivated"}
          {editable && <>
            <ChevronDown size={10}/>
            <select aria-label={"Change status for " + lead.name} value={lead.status}
              onChange={event => edit(lead, event.target.value)}>
              {[lead.status, ...lead.nextStatuses].map(stage => <option key={stage}>{stage}</option>)}
            </select>
          </>}
        </span>
      </td>
      <td>{lead.leadType}</td>
      <td title={lead.location}>{lead.location}</td>
      <td title={lead.source}>{lead.source || "—"}</td>
      <td><span className="md:hidden">Created </span>{showDate(lead.createdAt)}</td>
      <td title={follow?.toLocaleString()} className={lead.due ? "text-red-700" : ""}>
        <span className="md:hidden">Follow-up </span>
        {follow ? follow.toLocaleDateString("en-US", {month:"short", day:"numeric", year:"numeric"}) : "—"}
        {lead.due && <small className="block">Reminder due</small>}
      </td>
      <td><span className="md:hidden">Closing </span>{showDate(lead.closingDate)}</td>
      <td title={lead.salespersonName}>{lead.salespersonName || "Unassigned"}</td>
      <td className="lead-amount" title={money(lead.value)}>{amount(lead.value)}</td>
      <td>
        <div className="lead-actions">
          {canCall && <a className="lead-phone" href={"tel:" + phone} title={lead.phone}
            aria-label={"Call " + lead.name}><Phone size={11}/></a>}
          <button aria-label={"Actions for " + lead.name} title="Lead actions" onClick={actions}>
            <Ellipsis size={17}/>
          </button>
        </div>
      </td>
    </tr>
  );
}

const emptyForm = {
  name: "",
  company: "",
  email: "",
  phone: "",
  location: "",
  value: "",
  status: "Open",leadType:"Sales",priority:"Medium",source:"",
};

export default function Leads() {
  const navigate = useNavigate();

  const [leads, setLeads] = useState([]);
  const {record:companies}=useRecord("/companies?view=picker","companies");
  const [filters,setFilters]=useState({});
  const [[sort,direction],setSort]=useState(["createdAt",-1]);
  const [now,setNow]=useState(()=>Date.now());
  useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),30000);return ()=>clearInterval(timer);},[]);
  const [search, setSearch] = useState("");
  const [kind,setKind]=useState("All");
  const [status, setStatus] = useState("All");
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [actionId, setActionId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const handleError=useCallback((err,message)=>{
    if (err.response?.status === 401) {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      sessionStorage.removeItem("token");
      sessionStorage.removeItem("user");

      navigate("/", { replace: true });
      return;
    }

    setError(err.response?.data?.message || message);
  },[navigate]);

  // Fetch Leads and Converted Orders
  useEffect(()=>{
    const controller=new AbortController();
    const config={...getAuthConfig(),signal:controller.signal};
    axios.get(API_URL,config)
      .then(({data})=>{if(!controller.signal.aborted)setLeads(data.leads);})
      .catch(err=>{if(!controller.signal.aborted)handleError(err,"Failed to fetch leads.");})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return ()=>controller.abort();
  },[handleError]);

  const getDisplayId = (lead) =>
    `LD-${lead._id.slice(-6).toUpperCase()}`;

  const current=leads.find(l=>l._id===editingId);
  const rows=leads.map(l=>{
    const events=l.events.filter(e=>!e.completedAt&&!e.cancelledAt).sort((a,b)=>a.start.localeCompare(b.start));
    const due=l.active&&!["Won","Lost"].includes(l.status)&&events.some(e=>Date.parse(e.remindAt||e.start)<=now);
    return {...l,followUp:events[0]?.start,due};
  });
  const filteredLeads=rows.filter(l=>{
    const text=[getDisplayId(l),l.name,l.company,l.phone,l.email,l.source,l.location,l.salespersonName,l.lostReason,...l.products.flatMap(p=>[p.sku,p.name])].join(" ");
    return text.toLowerCase().includes(search.trim().toLowerCase()) &&
      (kind==="All"||l.leadType===kind) &&
      (status==="Inactive"?!l.active:l.active&&(status==="All"||status===l.status)) &&
      ["priority","location","source","salespersonName","company"].every(key=>!filters[key]||l[key]===filters[key]) &&
      (!filters.from||day(l.createdAt)>=filters.from)&&(!filters.to||day(l.createdAt)<=filters.to)&&
      (!filters.min||l.value>=Number(filters.min))&&(!filters.max||l.value<=Number(filters.max))&&
      (!filters.due||l.due);
  }).sort((a,b)=>direction*(sort==="value"?a.value-b.value:String(a[sort]||"").localeCompare(String(b[sort]||""),"en",{numeric:true,sensitivity:"base"})));
  const reset=()=>{setFilters({});setSearch("");setKind("All");setStatus("All");};
  const selected = rows.find(row => row._id === actionId);

  // Add Lead
  function addLead() {
    setForm({ ...emptyForm,leadType:kind==="Rental"?"Rental":"Sales" });
    setEditingId(null);
    setError("");
    setShowModal(true);
  }

  // Edit Lead
  function editLead(lead, status = lead.status) {
    setForm({
      customerId:lead.customerId,companyId:lead.companyId,closingDate:day(lead.closingDate),expectedUpdatedAt:lead.updatedAt,
      name: lead.name,
      company: lead.company,
      email: lead.email,
      phone: lead.phone,
      location: lead.location,
      value: lead.value,
      status, leadType:lead.leadType||"Sales",priority:lead.priority||"Medium",source:lead.source||"",
    });

    setEditingId(lead._id);
    setError("");
    setShowModal(true);
  }

  // Convert Won Lead to Sales Order
  function convertLead(lead) {
    if (lead.status !== "Won") {
      setError("Only won leads can be converted.");
      return;
    }

    if (lead.orders.length) {
      setError("This lead is already converted.");
      return;
    }

    navigate("/sales-orders", {
      state: {
        convertLead: lead,
      },
    });
  }

  // Delete Lead
  async function deleteLead(id) {
    if (
      !window.confirm(
        "Are you sure you want to delete this lead?"
      )
    ) {
      return;
    }

    setError("");

    try {
      await axios.delete(
        `${API_URL}/${id}`,
        getAuthConfig()
      );

      setLeads((old) =>
        old.filter((lead) => lead._id !== id)
      );
    } catch (err) {
      handleError(err, "Failed to delete lead.");
    }
  }

  // Save Lead
  async function saveLead(e) {
    e.preventDefault();

    setSaving(true);
    setError("");

    const updatedLead = {
      ...form,
      value: Number(form.value),
    };

    try {
      if (editingId) {
        const response = await axios.put(
          `${API_URL}/${editingId}`,
          updatedLead,
          getAuthConfig()
        );

        setLeads((old) =>
          old.map((lead) =>
            lead._id === editingId
              ? response.data.lead
              : lead
          )
        );
      } else {
        const response = await axios.post(
          API_URL,
          updatedLead,
          getAuthConfig()
        );

        setLeads((old) => [
          response.data.lead,
          ...old,
        ]);
      }

      setShowModal(false);
      setForm({ ...emptyForm });
      setEditingId(null);
    } catch (err) {
      handleError(err, "Failed to save lead.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex min-h-screen bg-[#f4f5f9]">

      <Sidebar />

      <div className="flex min-w-0 flex-1 flex-col">

        <Navbar />

        <main className="crm-page leads-page">

          <div className="lead-heading">
            <h1>Leads Management</h1>
            <button
              onClick={addLead}
              disabled={loading}
              className="lead-add disabled:opacity-50"
            >
              <Plus size={18} />
              Add Lead
            </button>

          </div>

          {/* Error Message */}

          {error && !showModal && (

            <div className="flex justify-between items-center bg-red-50 border border-red-200 text-red-600 p-3 rounded-lg mb-5">

              {error}

              <button onClick={() => setError("")}>
                <X size={18} />
              </button>

            </div>

          )}

          <LeadFilters leads={leads} filters={filters} setFilters={setFilters}
            status={status} setStatus={setStatus} kind={kind} setKind={setKind}
            search={search} setSearch={setSearch} reset={reset}
            dueCount={rows.filter(lead => lead.due).length}
            sort={sort} direction={direction} setSort={setSort} />

          <div className="lead-table" role="region" aria-label="Leads" tabIndex={0}>
            <div className="flex flex-wrap gap-2 p-3 md:hidden">
              <select aria-label="Sort leads by" className={input+" min-w-0 flex-1"} value={sort}
                onChange={event => setSort([event.target.value, direction])}>
                {Object.entries(sortOptions).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
              </select>
              <button className={button} onClick={() => setSort([sort, -direction])}>
                {direction > 0 ? "Ascending" : "Descending"}
              </button>
            </div>
            <table className="block w-full text-left md:table">
              <thead className="hidden md:table-header-group">
                <tr>
                  {Object.entries(columns).map(([key, label]) => (
                    <th key={key} aria-sort={sort === key ? (direction > 0 ? "ascending" : "descending") : "none"}>
                      <button onClick={() => setSort([key, sort === key ? -direction : 1])}>
                        {label}
                        {sort === key && (direction > 0 ? <ArrowUp size={13}/> : <ArrowDown size={13}/>)}
                      </button>
                    </th>
                  ))}
                  <th><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="block md:table-row-group">
                {filteredLeads.map(lead => (
                  <LeadRow key={lead._id} lead={lead} edit={editLead}
                    open={() => navigate("/leads/" + lead._id)}
                    actions={() => setActionId(lead._id)} />
                ))}
              </tbody>
            </table>
            {!filteredLeads.length && <p role="status" className="p-5 text-center text-sm text-gray-500">
              {loading ? "Loading leads..." : "No matching leads"}
            </p>}
          </div>
          {!loading && <LeadSummary rows={filteredLeads} now={now} />}
        </main>

        <footer className="lead-footer">
          <span>© Brainstax {new Date().getFullYear()} | All Rights Reserved</span>
          <span className="text-[#6a0dad]">Terms &amp; Conditions | Privacy Policy</span>
        </footer>
      </div>

      {selected && (
        <ModalFrame label="Lead actions" onDismiss={() => setActionId(null)}>
          <div className="max-w-md space-y-4 rounded-xl bg-white p-5">
            <div className="flex items-center justify-between gap-3">
              <h2>{selected.name}</h2>
              <button aria-label="Close" onClick={() => setActionId(null)}><X size={18}/></button>
            </div>
            <p>{getDisplayId(selected)} · {selected.priority} priority · {selected.status}</p>
            <p>{selected.company} · {selected.phone}</p>
            {selected.followUp && <p>Follow-up · {new Date(selected.followUp).toLocaleString()}</p>}
            <div className="flex flex-wrap items-center gap-2">
              <button className={button} onClick={() => navigate("/leads/" + selected._id)}>View details</button>
              {selected.active && <button className={button+" flex items-center gap-2"}
                onClick={() => { setActionId(null); editLead(selected); }}><Pencil size={14}/>Edit</button>}
              {selected.active && selected.status === "Won" && selected.leadType === "Sales" && !selected.orders.length &&
                <button className={button} onClick={() => convertLead(selected)}>Create order</button>}
              {selected.orders.length ? <span>Converted</span> : !selected.quotations.length &&
                <button className="flex items-center gap-2 rounded-lg border border-red-200 p-2 text-red-700"
                  onClick={() => { setActionId(null); deleteLead(selected._id); }}><Trash2 size={14}/>Delete</button>}
            </div>
          </div>
        </ModalFrame>
      )}

      {showModal && (

        <ModalFrame label="Lead details" onDismiss={() => setShowModal(false)} busy={saving}>

          <div className="bg-white rounded-xl w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto">

            <div className="flex justify-between items-center mb-6">

              <h2 className="text-xl font-semibold">
                {editingId
                  ? "Edit Lead"
                  : "Add New Lead"}
              </h2>

              <button
                onClick={() => setShowModal(false)}
                disabled={saving}
                aria-label="Close"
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
              onSubmit={saveLead}
              className="lead-fields space-y-3"
            >

              <label>Lead type<select className="block w-full rounded-lg border p-2" value={form.leadType} onChange={e=>setForm({...form,leadType:e.target.value})}><option>Sales</option><option>Rental</option></select></label>
                  <CustomerPicker value={form.customerId} locked={!!leads.find(l=>l._id===editingId)?.customerId}
                    onSelect={c=>setForm({...form,customerId:c?._id,...(c?{name:c.name,company:c.company,email:c.email,phone:c.phone,location:c.city}:{})})}/>
                  {!form.customerId && <label className="block">Linked company<select className={input} value={form.companyId||""} disabled={!!current?.companyId} onChange={e=>{
                    const c=companies.find(c=>c._id===e.target.value);
                    setForm({...form,companyId:c?._id,company:c?.name||"",location:c?.city||form.location});
                  }}><option value="">Use company name</option>{companies?.filter(c=>c.active||c._id===form.companyId).map(c=><option value={c._id} key={c._id}>{c.name}</option>)}</select></label>}
                  <label className="block">Closing date<input type="date" className={input} value={form.closingDate||""} onChange={e=>setForm({...form,closingDate:e.target.value})}/></label>
                  <label>Priority<select className="block w-full rounded-lg border p-2" value={form.priority} onChange={e=>setForm({...form,priority:e.target.value})}><option>Low</option><option>Medium</option><option>High</option></select></label>
                  <label>Source<input className="block w-full rounded-lg border p-2" maxLength={100} value={form.source} onChange={e=>setForm({...form,source:e.target.value})}/></label>
                  {[
                    ["name", "Full Name", "text"],
                ["company", "Company Name", "text"],
                ["email", "Email Address", "email"],
                ["phone", "Phone Number", "tel"],
                ["location", "Location", "text"],
                ["value", "Lead Value (₹)", "number"],
              ].map(([key, label, type]) => (

                <div key={key}>

                  <label htmlFor={"lead-" + key} className="block font-medium">
                    {label}
                  </label>

                  <input
                    id={"lead-" + key}
                    readOnly={key==="company" && !!(form.customerId||form.companyId)}
                    type={type}
                    min={
                      type === "number"
                        ? 0
                        : undefined
                    }
                    step={
                      type === "number"
                        ? "0.01"
                        : undefined
                    }
                    required
                    value={form[key]}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        [key]: e.target.value,
                      })
                    }
                    className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:border-purple-700"
                  />

                </div>

              ))}

              <div>

                <label className="block text-sm font-medium mb-2">
                  Lead Status
                </label>

                <select aria-label="Change lead status" className={input} value={form.status} disabled={!current?.nextStatuses.length} onChange={e=>setForm({...form,status:e.target.value})}>
                  {[current?.status||"Open",...(current?.nextStatuses||[])].map(s=><option key={s}>{s}</option>)}
                </select>
                {form.status==="Lost"&&current?.status!=="Lost"&&<label>Lost reason<textarea required className={input} name="lostReason" maxLength={1000} onChange={e=>setForm({...form,lostReason:e.target.value})}/></label>}
              </div>
              <div className="flex justify-end gap-3 pt-4">

                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setShowModal(false)}
                  className="border border-gray-300 px-5 py-2 rounded-lg"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="bg-[#700ba8] text-white px-5 py-2 rounded-lg disabled:opacity-50"
                >
                  {saving
                    ? "Saving..."
                    : editingId
                      ? "Update Lead"
                      : "Save Lead"}
                </button>

              </div>

            </form>

          </div>

        </ModalFrame>

      )}

    </div>
  );
}

function LeadSummary({ rows, now }) {
  const cities = new Map();
  const sources = new Map();
  const ages = new Map(["0–7 Days", "8–15 Days", "16–30 Days"].map(label => [label, { label, count: 0, won: 0 }]));
  let total = 0;
  for (const lead of rows) {
    total += Number(lead.value);
    if (lead.source) sources.set(lead.source, (sources.get(lead.source) || 0) + 1);
    const city = lead.location?.trim() || "Unspecified";
    const key = city.toLowerCase();
    if (!cities.has(key)) cities.set(key, {label: city, count: 0, won: 0});
    const days = Math.floor((now - Date.parse(lead.createdAt)) / 86400000);
    const bucket = !(days >= 0) ? "Unknown" : days <= 7 ? "0–7 Days" :
      days <= 15 ? "8–15 Days" : days <= 30 ? "16–30 Days" : "31+ Days";
    if (!ages.has(bucket)) ages.set(bucket, {label: bucket, count: 0, won: 0});
    for (const group of [cities.get(key), ages.get(bucket)]) {
      group.count++;
      if (lead.status === "Won") group.won++;
    }
  }
  const [source, count] = [...sources].sort((a, b) => b[1] - a[1])[0] || [];
  const metrics = [
    ["Total Leads", rows.length],
    ["Total Value", amount(total)],
    ["Top Source", source ? source + " (" + Math.round(count * 100 / rows.length) + "% of Leads)" : "—"],
  ];
  return (
    <>
      <div className="mt-3 grid gap-3 md:grid-cols-3">
        {metrics.map(([title, value]) => (
          <div key={title} className="lead-metric">
            <p>{title} <ArrowRight size={12}/></p>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      {!!rows.length && (
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <Breakdown title="Top City" total={rows.length}
            entries={[...cities.values()].sort((a, b) => b.count - a.count)} />
          <Breakdown title="Lead Ageing" total={rows.length} entries={[...ages.values()]} />
        </div>
      )}
    </>
  );
}

function Breakdown({ title, total, entries }) {
  return (
    <section className="lead-breakdown">
      <h2>{title}</h2>
      <div className="lead-bars" tabIndex={entries.length > 3 ? 0 : undefined}>
        {entries.map(({label, count, won}) => {
          const share = count * 100 / total;
          return (
            <div key={label}>
              <div className="flex flex-wrap items-center justify-between gap-x-2">
                <strong>{label}</strong>
                <small>{count} {count === 1 ? "Lead" : "Leads"} · {won} Won</small>
              </div>
              <div className="lead-track">
                <div style={{width: share + "%"}}>
                  <span>{Number(share.toFixed(1))}%</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
