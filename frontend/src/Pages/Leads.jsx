import {CustomerPicker} from "./Companies";

import { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";

import {Plus, Pencil, Trash2, X} from "lucide-react";
import {apiRoot,auth as getAuthConfig,button,input,money,useRecord} from "../components/recordApi";

const API_URL=apiRoot+"/leads";
const stages=["Open","Qualified","Proposal","Negotiation","Won","Lost"];
const day=value=>value?.slice(0,10)||"";
const columns={name:"Lead name",company:"Company",status:"Status",leadType:"Type",location:"City",source:"Source",priority:"Priority",createdAt:"Created",followUp:"Follow-up",closingDate:"Closing date",salespersonName:"Assigned to",value:"Value"};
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
  const counts=key=>{
    const totals=new Map();
    for(const row of filteredLeads)if(row[key])totals.set(row[key],(totals.get(row[key])||0)+1);
    return [...totals].sort((a,b)=>b[1]-a[1])[0]?.join(" - ")||"-";
  };

  // Add Lead
  function addLead() {
    setForm({ ...emptyForm,leadType:kind==="Rental"?"Rental":"Sales" });
    setEditingId(null);
    setError("");
    setShowModal(true);
  }

  // Edit Lead
  function editLead(lead) {
    setForm({
      customerId:lead.customerId,companyId:lead.companyId,closingDate:day(lead.closingDate),expectedUpdatedAt:lead.updatedAt,
      name: lead.name,
      company: lead.company,
      email: lead.email,
      phone: lead.phone,
      location: lead.location,
      value: lead.value,
      status: lead.status, leadType:lead.leadType||"Sales",priority:lead.priority||"Medium",source:lead.source||"",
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

  const statusColors = {
    Open: "bg-blue-100 text-blue-700",
    Won: "bg-green-100 text-green-700",
    Lost: "bg-red-100 text-red-700",
  };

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
                Leads Management
              </h1>

              <p className="text-sm text-gray-500 mt-2">
                Manage sales and rental leads, follow-ups and quotations.
              </p>

            </div>

            <button
              onClick={addLead}
              disabled={loading}
              className="flex items-center gap-2 bg-[#700ba8] text-white px-4 py-2.5 rounded-lg cursor-pointer disabled:opacity-50"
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

          <div className="mb-4 flex flex-wrap items-center gap-2">
            <input className={input+" max-w-sm"} placeholder="Search leads, contacts or products" value={search} onChange={e=>setSearch(e.target.value)}/>
            <select aria-label="Lead status" className={input+" max-w-44"} value={status} onChange={e=>setStatus(e.target.value)}>
              <option value="All">All active</option>{stages.map(v=><option key={v}>{v}</option>)}<option value="Inactive">Deactivated</option>
            </select>
            <select aria-label="Lead category" className={input+" max-w-36"} value={kind} onChange={e=>setKind(e.target.value)}>
              <option value="All">All types</option><option>Sales</option><option>Rental</option>
            </select>
            <button className={button} onClick={()=>{setStatus("All");setFilters({...filters,due:!filters.due});}} aria-pressed={!!filters.due}>
              {filters.due?"Show all reminders":"Due reminders"} ({rows.filter(l=>l.due).length})</button>
            <button className={button} onClick={reset}>Clear filters</button>
          </div>
          <details className="mb-4 text-sm"><summary className="cursor-pointer text-purple-700">Advanced filters</summary>
            <div className="mt-3 grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {["company","location","source","priority","salespersonName"].map(k=><label key={k}>{columns[k]}
                <select className={input} value={filters[k]||""} onChange={e=>setFilters({...filters,[k]:e.target.value})}>
                  <option value="">All</option>{[...new Set(leads.map(l=>l[k]).filter(Boolean))].sort().map(v=><option key={v}>{v}</option>)}
                </select></label>)}
              {Object.entries({from:"Created from",to:"Created through",min:"Minimum value",max:"Maximum value"}).map(([k,label])=>
                <label key={k}>{label}<input type={["min","max"].includes(k)?"number":"date"} className={input} value={filters[k]||""} onChange={e=>setFilters({...filters,[k]:e.target.value})}/></label>)}
            </div>
          </details>
          <div className="overflow-auto rounded-xl border border-purple-200 bg-white">
            <div className="flex flex-wrap gap-2 p-3 md:hidden">
              <select aria-label="Sort leads by" className={input+" min-w-0 flex-1"} value={sort} onChange={e=>setSort([e.target.value,direction])}>
                {Object.entries(columns).map(([key,label])=><option key={key} value={key}>{label}</option>)}
              </select>
              <button className={button} onClick={()=>setSort([sort,-direction])}>{direction>0?"Ascending":"Descending"}</button>
            </div>
            <table className="block w-full text-left text-xs md:table md:whitespace-nowrap md:[&_td]:p-3 md:[&_th]:p-3">
              <thead className="hidden text-purple-700 md:table-header-group"><tr>{Object.entries(columns).map(([key,label])=><th key={key} aria-sort={sort===key?(direction>0?"ascending":"descending"):"none"}>
                <button onClick={()=>setSort([key,sort===key?-direction:1])}>{label} {sort===key?(direction>0?"\u2191":"\u2193"):""}</button>
              </th>)}<th>Actions</th></tr></thead>
              <tbody className="block md:table-row-group">{filteredLeads.map(l=><tr key={l._id} className="grid grid-cols-2 items-center gap-3 border-t border-gray-100 p-4 [overflow-wrap:anywhere] hover:bg-purple-50 md:table-row md:p-0 md:[overflow-wrap:normal]">
                <td><button className="font-semibold text-purple-700" onClick={()=>navigate("/leads/"+l._id)}>{l.name}</button><p>{getDisplayId(l)}</p></td>
                <td>{l.company}<p>{l.phone}</p></td><td><span className={"rounded-full px-2 py-1 "+(statusColors[l.status]||"bg-purple-50")}>{l.status}</span></td>
                <td>{l.leadType}</td><td>{l.location}</td><td>{l.source}</td>
                <td>{l.priority}<span className="md:hidden"> priority</span></td>
                <td><span className="md:hidden">Created </span>{day(l.createdAt)}</td>
                <td className={l.due?"text-red-700":""}><span className="md:hidden">Follow-up </span>{l.followUp?new Date(l.followUp).toLocaleString():"-"}{l.due&&<b className="block">Reminder due</b>}</td>
                <td><span className="md:hidden">Closing </span>{day(l.closingDate)}</td><td>{l.salespersonName||"Unassigned"}</td><td>{money(l.value)}</td>
                <td className="col-span-2"><div className="flex flex-wrap items-center gap-3 max-md:[&_button]:p-2">
                  {l.active && <button aria-label={"Edit "+l.name} onClick={()=>editLead(l)}><Pencil size={15}/></button>}
                  {l.active&&l.status==="Won"&&l.leadType==="Sales"&&!l.orders.length&&<button className={button} onClick={()=>convertLead(l)}>Create order</button>}
                  {l.orders.length>0?<span>Converted</span>:!l.quotations.length&&<button aria-label={"Delete "+l.name} onClick={()=>deleteLead(l._id)}><Trash2 size={15}/></button>}
                </div></td>
              </tr>)}</tbody>
            </table>
            {!filteredLeads.length&&<p className="p-5 text-sm">{loading?"Loading leads...":"No matching leads"}</p>}
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[["Total leads",filteredLeads.length],["Total value",money(filteredLeads.reduce((n,l)=>n+l.value,0))],["Top source",counts("source")],["Top city",counts("location")]].map(([k,v])=>
              <div key={k} className="rounded-xl border border-gray-200 bg-white p-4 text-sm">{k}<b className="mt-2 block">{v}</b></div>)}
          </div>
        </main>

      </div>

      {/* Add / Edit Lead Modal */}

      {showModal && (

        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">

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
              className="space-y-4"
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

                  <label className="block text-sm font-medium mb-2">
                    {label}
                  </label>

                  <input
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

        </div>

      )}

    </div>
  );
}
