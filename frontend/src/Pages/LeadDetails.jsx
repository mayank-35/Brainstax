import { CalendarDays, Circle, CircleDot, MapPin, Phone, UserRound, Clock, Globe } from "lucide-react";
import RecordLayout from "../components/RecordLayout";
import {useEffect,useState} from "react";
import {Link,useParams,useOutletContext} from "react-router-dom";
import axios from "axios";
import {apiRoot,auth,button,input,money,useRecord} from "../components/recordApi";
import {Shell,Tabs,Collaboration,Popup} from "../components/RecordView";
import ProductCatalog from "../components/ProductCatalog";

const when=value=>value?new Date(value).toLocaleString():"-";
function localTime(value){
  if(!value)return "";
  const d=new Date(value);
  return new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
}
function Assignment(){
  const {record:users,error}=useRecord("/quotations/assignees","users");
  return <>
    <label>Salesperson<select name="salesperson" required className={input}>
      <option value="">{error||"Select salesperson"}</option>
      {users?.map(u=><option key={u._id} value={u._id}>{u.name} - {u.email}</option>)}
    </select></label>
    <label>Assignment reason<textarea required name="reason" className={input} maxLength={500}/></label>
    <p>Assignment leaves record ownership and access unchanged.</p>
  </>;
}

export default function LeadDetails(){
  const { id } = useParams();
  return <RecordPage key={id} id={id} />;
}

function RecordPage({ id }) {
  const admin=useOutletContext()?.user?.role==="Admin";
  const {record:r,error,reload}=useRecord("/leads/"+id,"lead");
  const [tab,setTab]=useState("Overview");
  const [draft,setDraft]=useState(null);
  const [busy,setBusy]=useState(false);
  const [failure,setFailure]=useState("");
  const [now,setNow]=useState(()=>Date.now());
  useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),30000);return ()=>clearInterval(timer);},[]);
  const url=apiRoot+"/leads/"+id;
  if(!r)return <Shell><p className="p-6">{error||"Loading lead..."}</p></Shell>;
  const rental=r.leadType==="Rental";
  const ongoing=r.active&&!["Lost","Won"].includes(r.status);
  const quote=r.quotations.find(q=>q.status!=="Cancelled");
  const events=[...r.events].sort((a,b)=>a.start.localeCompare(b.start));
  const pending=events.filter(v=>!v.completedAt&&!v.cancelledAt);
  const due=v=>ongoing&&Date.parse(v.remindAt||v.start)<=now;
  const action=draft?.action;
  const event=draft?.item;
  const titles={event:"Create Event",followUp:"Schedule follow-up",reschedule:"Reschedule",complete:"Complete event",cancelEvent:"Cancel event",
    call:"Log Call",product:"Add Product",quantity:"Edit quantity",remove:"Remove Product",assign:"Assign salesperson",status:"Change status",
    toggle:r.active?"Deactivate lead":"Reactivate lead"};
  function open(action,item){setFailure("");setDraft({action,item});}
  async function save(e){
    e.preventDefault();
    const data=Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    try{
      data.expectedUpdatedAt=r.updatedAt;
      if(action==="toggle"||action==="status"){
        if(action==="toggle")data.active=!r.active;
        await axios.put(url,data,auth());
      }else{
        for(const key of ["start","end","remindAt","date"])if(data[key])data[key]=new Date(data[key]).toISOString();
        if(data.quantity)data.quantity=Number(data.quantity);
        if(action==="call")data.duration=Number(data.duration||0);
        if(["product","quantity","remove"].includes(action))data.productId=event.productId||event._id;
        else if(event)data.eventId=event._id;
        await axios.post(url+"/actions",{...data,action},auth());
      }
      setDraft(null);reload();
    }catch(err){setFailure(err.response?.data?.message||"Could not save changes");}
    finally{setBusy(false);}
  }
  return <Shell><RecordLayout path="/leads"><main className="crm-page">
    <div className="record-actions flex flex-wrap items-center gap-2">
      <Link className="mr-auto text-purple-700" to="/leads">Leads Management</Link>
      {r.active&&admin&&<button className={button} onClick={()=>open("assign")}>Assign salesperson</button>}
      {r.nextStatuses.length>0&&<button className={button} onClick={()=>open("status")}>Change status</button>}
      <button className={button} onClick={()=>open("toggle")}>{titles.toggle}</button>
      {r.active&&<button className={button} onClick={()=>open("call")}>Log Call</button>}
      {quote?<Link className={button} to={"/quotations/"+quote._id}>View quotation</Link>:
        ongoing&&!r.orders.length&&<Link className="rounded-lg bg-purple-800 px-4 py-2 text-white" to={rental?"/quotations?type=rental":"/quotations"} state={{leadId:id}}>Create {r.leadType} quotation</Link>}
    </div>
    <div className="record-header grid gap-5 md:grid-cols-3 [&>div]:space-y-2">
      <div><p className="inline-flex rounded-full bg-purple-50 px-2 py-1 text-xs text-purple-700">{r.active?r.status:"Deactivated"} &middot; {r.leadType}</p>
        <h1 className="text-xl font-semibold text-[#6a0dad]">{r.linkedCompany?<Link to={"/companies/"+r.linkedCompany._id}>{r.linkedCompany.name}</Link>:r.company}</h1>
        <p><MapPin size={14}/>{r.location} &middot; {r.priority} priority</p><p><UserRound size={14}/>Assigned to {r.salespersonName||"Unassigned"}</p>
        {r.lostReason&&<p className="text-red-700">Lost &middot; {r.lostReason}</p>}</div>
      <div><b>{r.linkedContact?<Link className="text-purple-700" to={"/contacts/"+r.linkedContact._id}>{r.name}</Link>:r.name}</b>
        <p><Phone size={14}/>{r.phone}</p><a className="text-purple-700" href={"mailto:"+encodeURIComponent(r.email)}>{r.email}</a>
        {r.linkedCompany&&<p>Billing address<br/>{r.linkedCompany.billingAddress||"-"}</p>}</div>
      <div><b>{money(r.value)}</b><p><Globe size={14}/>Source &middot; {r.source||"-"}</p><p><CalendarDays size={14}/>Created {when(r.createdAt)}</p>
        <p><CalendarDays size={14}/>Closing date &middot; {r.closingDate?.slice(0,10)||"-"}</p><p><Clock size={14}/>Next event &middot; {when(pending[0]?.start)}</p></div>
    </div>
    {pending.some(due)&&<div role="status" className="rounded-lg bg-amber-50 p-3 text-amber-900">Reminders due &middot; {pending.filter(due).map(v=>v.title).join(", ")}</div>}
    <section className="record-body overflow-auto bg-white">
      <Tabs names={["Overview","Activity","Status History","Products","Calls","Notes","Attachments"]} tab={tab} setTab={setTab}/>
      <Collaboration tab={tab} setTab={setTab} record={r} api={apiRoot+"/leads"} reload={reload}/>
      {tab==="Status History"&&<Collaboration tab="Activity" record={{activityHistory:r.activityHistory.filter(a=>["Status","Created","Deactivated","Reactivated"].includes(a.action))}}/>}
      {tab==="Overview"&&<>
        <h2 className="font-semibold">Lead Status</h2>
        <ol className="record-stage">
          {["Open", "Qualified", "Proposal", "Negotiation", r.status === "Lost" ? "Lost" : "Won"].map(stage => (
            <li key={stage} aria-current={stage === r.status ? "step" : undefined}>
              {stage === r.status ? <CircleDot size={18}/> : <Circle size={14}/>}
              {stage}
            </li>
          ))}
        </ol>
        <div className="mb-4 flex flex-wrap items-center gap-3"><b className="mr-auto">Events and follow-ups</b>
          {ongoing&&<><button className={button} onClick={()=>open("followUp")}>Schedule follow-up</button>
          <button className={button} onClick={()=>open("event")}>Create Event</button></>}</div>
        {!events.length&&<p>No scheduled events.</p>}
        {events.map(v=><div key={v._id} className="flex flex-wrap items-center gap-3 border-b border-gray-100 py-4">
          <div className="mr-auto"><small>{v.kind==="followUp"?"Follow-up":"Event"} &middot; {v.byName}</small>
            <b className="block">{v.title}</b><p>{when(v.start)} to {when(v.end)}</p>
            {v.remindAt&&<p>Reminder &middot; {when(v.remindAt)}</p>}</div>
          {v.completedAt?"Completed":v.cancelledAt?"Cancelled":<>
            {v.link&&<a className="text-purple-700" href={v.link} target="_blank" rel="noreferrer">Join meeting</a>}
            {ongoing&&<button className={button} onClick={()=>open("reschedule",v)}>Reschedule</button>}
            {r.active&&<><button className={button} onClick={()=>open("complete",v)}>Complete</button>
              <button className={button} onClick={()=>open("cancelEvent",v)}>Cancel event</button></>}
          </>}
        </div>)}
        <h3 className="my-4 font-semibold">Quotations and orders</h3>
        {!r.quotations.length&&!r.orders.length&&<p>No linked documents.</p>}
        {r.quotations.map(q=><Link key={q._id} className="block py-1 text-purple-700" to={"/quotations/"+q._id}>{q.quotationType} quotation {q._id.slice(-6)} &middot; {q.status} &middot; {money(q.totalAmount)}</Link>)}
        {r.orders.map(o=><Link key={o._id} className="block py-1 text-purple-700" to={"/"+o.kind.toLowerCase()+"-orders/"+o._id}>{o.kind} order {o._id.slice(-6)} &middot; {o.status}</Link>)}
      </>}
      {tab==="Products"&&<>
        {ongoing&&<ProductCatalog rental={rental} api={apiRoot+"/products"} auth={auth} pick={p=>open("product",p)}/>}
        {!r.products.length&&<p className="p-4">No products selected.</p>}
        {r.products.map(p=><div key={p._id} className="flex flex-wrap items-center gap-4 border-b border-gray-100 p-4">
          <b className="mr-auto">{p.sku} &middot; {p.name}</b><span>{p.quantity} &times; {money(p.price)}{rental?" / day":""} &middot; GST {p.taxRate}%</span>
          {ongoing&&<><button className={button} onClick={()=>open("quantity",p)}>Edit quantity</button>
            <button className="text-red-600" onClick={()=>open("remove",p)}>Remove</button></>}</div>)}
      </>}
      {tab==="Calls"&&<table className="w-full text-left text-xs [&_td]:p-3 [&_th]:p-3">
        <thead className="text-purple-700"><tr>{["Number","Direction","Outcome","Duration","Date and time","Recorded by","Notes"].map(h=><th key={h}>{h}</th>)}</tr></thead>
        <tbody>{[...r.calls].sort((a,b)=>b.date.localeCompare(a.date)).map(c=><tr key={c._id}>
          <td>{c.number||r.phone}</td><td>{c.direction||"-"}</td><td>{c.outcome}</td><td>{c.duration==null?"-":c.duration+" s"}</td>
          <td>{when(c.date)}</td><td>{c.byName||"-"}</td><td>{c.remark}</td></tr>)}
          {!r.calls.length&&<tr><td colSpan={7}>No calls logged.</td></tr>}</tbody></table>}
    </section>
    {draft&&<Popup title={titles[action]} close={()=>setDraft(null)} submit={save} busy={busy} error={failure}>
      {action==="assign"&&<Assignment/>}
      {action==="status"&&<>
        <label>New status<select className={input} name="status" required value={draft.status||""} onChange={e=>setDraft({...draft,status:e.target.value})}>
          <option value="">Choose status</option>{r.nextStatuses.map(s=><option key={s}>{s}</option>)}</select></label>
        {draft.status==="Lost"&&<label>Lost reason<textarea required name="lostReason" maxLength={1000} className={input}/></label>}
      </>}
      {action==="toggle"&&<p>{titles.toggle} for {r.name}?</p>}
      {event?.name||event?.title}
      {["product","quantity"].includes(action)&&<label>Quantity<input type="number" name="quantity" className={input} min="1" required defaultValue={event.quantity||1}/></label>}
      {["event","followUp","reschedule"].includes(action)&&<>
        <label>From<input className={input} type="datetime-local" name="start" required defaultValue={localTime(event?.start)}/></label>
        <label>To<input className={input} type="datetime-local" name="end" required defaultValue={localTime(event?.end)}/></label>
        <label>Remind me at<input className={input} type="datetime-local" name="remindAt" defaultValue={localTime(event?.remindAt)}/></label>
        <small>In-app reminders appear at the selected time or when the event starts.</small>
        <label>Meeting link<input className={input} type="url" name="link" defaultValue={event?.link}/></label>
        <label>Description<textarea className={input} name="title" required maxLength={500} defaultValue={event?.title}/></label>
      </>}
      {action==="call"&&<>
        <p>Manually log a call with {r.phone}.</p>
        <label>Call time<input type="datetime-local" className={input} name="date" required defaultValue={localTime(now)}/></label>
        <label>Direction<select className={input} name="direction"><option>Outgoing</option><option>Incoming</option></select></label>
        <label>Outcome<select className={input} name="outcome">{["Connected","Missed","Busy","No answer"].map(v=><option key={v}>{v}</option>)}</select></label>
        <label>Duration in seconds<input className={input} name="duration" type="number" min="0" max="86400"/></label>
        <label>Call notes<textarea className={input} name="remark" maxLength={2000}/></label></>}
    </Popup>}
  </main></RecordLayout></Shell>;
}
