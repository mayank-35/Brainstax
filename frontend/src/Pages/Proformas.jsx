import "../workspace.css";
import {useState} from "react";
import {Link,useNavigate,useOutletContext,useParams} from "react-router-dom";
import axios from "axios";
import {apiRoot,auth,button,input,money,useRecord} from "../components/recordApi";
import {Shell,Tabs,Collaboration,Popup} from "../components/RecordView";
const path="/proformas";
const number=id=>"PI-"+id.slice(-6).toUpperCase();
const day=date=>date?.slice(0,10);
const table="w-full text-left text-xs [&_th]:p-4 [&_th]:text-purple-700 [&_td]:p-4 [&_tr]:border-b [&_tr]:border-gray-200";

function Create({close,list,copy}) {
  const [type,setType]=useState(copy?.orderType||"Sales");
  const {record:orders,error}=useRecord(type==="Sales"?"/sales-orders":"/rental-orders","orders");
  const [failure,setFailure]=useState("");
  const [busy,setBusy]=useState(false);
  const navigate=useNavigate();
  async function submit(e) {
    e.preventDefault();setBusy(true);
    try{
      const {data}=await axios.post(apiRoot+path,{orderType:type,...Object.fromEntries(new FormData(e.target))},auth());
      close();
      navigate(path+"/"+data.record._id);
    } catch(err){setFailure(err.response?.data?.message || "Could not create proforma");}
    finally{setBusy(false);}
  }
  return <Popup title={copy?"Duplicate terms for another order":"New Proforma Invoice"} submit={submit} error={error||failure} busy={busy} close={close}>
    <select className={input} value={type} onChange={e=>setType(e.target.value)}><option>Sales</option><option>Rental</option></select>
    <select className={input} required name="orderId" key={type}><option value="">{orders?"Select approved order":"Loading…"}</option>
      {orders?.filter(o=>o.approvalStatus==="Approved" && o.status!=="Cancelled" && o.cancellation?.state!=="Requested" && !list.some(r=>r.orderId===o._id && r.orderType===type)).map(o=><option key={o._id} value={o._id}>{o.customer} · {o._id.slice(-6)} · {o.product}</option>)}
    </select>
    <label className="block">Due date<input type="date" className={input} required name="dueDate" defaultValue={day(copy?.dueDate)}/></label>
    <label className="block">Terms and conditions<textarea className={input} maxLength={4000} name="terms" defaultValue={copy?.terms}/></label>
  </Popup>;
}
export function Proformas(){
  const {record:list,error}=useRecord(path,"records");
  const [query,setQuery]=useState("");
  const [show,setShow]=useState(false);
  const [status,setStatus]=useState("");
  const [filters,setFilters]=useState({});
  const [sort,setSort]=useState(["createdAt",-1]);
  const columns={_id:"PI Number",customer:"Customer & Company",status:"Status",orderType:"Type",city:"City",createdAt:"Date Created",followUpDate:"Follow up date",dueDate:"Due date",owner:"Assigned to",totalAmount:"Value",entity:"Entity"};
  const rows=(list||[]).filter(r=>(!status||(status==="Finance queue"?r.status==="Approved" && r.financeAt && !r.fullyBilled:status==="Sent"?r.status==="Approved" && r.sentAt:r.status===status))
    && [number(r._id),r.customer,r.company,r.city,r.entity,r.owner,r.orderType].join(" ").toLowerCase().includes(query.trim().toLowerCase())
    && Object.entries(filters).every(([key,value])=>!value || (key==="from"?day(r.createdAt)>=value:key==="to"?day(r.createdAt)<=value:r[key]===value)))
    .sort((a,b)=>sort[1]*(sort[0]==="totalAmount"?a.totalAmount-b.totalAmount:String(a[sort[0]]??"").localeCompare(String(b[sort[0]]??""),"en",{numeric:true})) );
  const active=rows.filter(r=>r.status!=="Cancelled");
  const sum=key=>money(active.reduce((n,r)=>n+(r[key]||0),0));
  return <Shell><main className="crm-page proforma-list space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-xl font-semibold">Proforma Invoice</h1>
      <button className={button} onClick={()=>setShow(true)}>+ New Proforma Invoice</button></div>
    <div className="invoice-search">
    <div className="record-filters">
      <input aria-label="Find proforma" className={input+" sm:max-w-xs"} placeholder="Invoice, customer, company or type" value={query} onChange={e=>setQuery(e.target.value)}/>
      <select aria-label="Invoice status" className={input+" sm:max-w-44"} value={status} onChange={e=>setStatus(e.target.value)}><option value="">All statuses</option>{["Draft","Pending Approval","Approved","Rejected","Cancelled","Sent","Finance queue"].map(s=><option key={s}>{s}</option>)}</select>
      <button className={button} onClick={()=>{setFilters({});setStatus("");setQuery("");}}>Clear filters</button>
    </div>
    <details>
      <summary className="w-fit cursor-pointer rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs text-purple-800">
        Filters ({Object.values(filters).filter(Boolean).length})
      </summary>
      <div className="mt-2 grid items-end gap-2 sm:grid-cols-2 lg:grid-cols-4">
      {["company","customer","city","entity","orderType"].map(key=><select key={key} aria-label={key} className={input} value={filters[key]||""} onChange={e=>setFilters({...filters,[key]:e.target.value})}>
        <option value="">{columns[key]||"Company"}</option>
        {[...new Set(list?.map(r=>r[key]).filter(Boolean))].sort().map(v=><option key={v}>{v}</option>)}
      </select>)}
      {["from","to"].map(key=><label key={key} className="text-xs">Created {key}<input type="date" className={input} value={filters[key]||""} onChange={e=>setFilters({...filters,[key]:e.target.value})}/></label>)}
      </div>
    </details>
    </div>
    <div className="crm-table directory-table"><table className={table}>
      <thead><tr>{Object.entries(columns).map(([key,label])=><th key={key}><button className="whitespace-nowrap" onClick={()=>setSort([key,sort[0]===key?-sort[1]:1])}>{label} {sort[0]===key?(sort[1]>0?"\u2191":"\u2193"):""}</button></th>)}</tr></thead>
      <tbody>{rows.map(r=><tr key={r._id} className="hover:bg-purple-50"><td><Link className="whitespace-nowrap text-purple-700" to={path+"/"+r._id}>{number(r._id)}</Link></td>
        <td><b>{r.customer}</b><p>{r.company}</p></td><td><span className="whitespace-nowrap rounded-full border px-2 py-1 text-purple-700">{r.status}</span>{r.status==="Approved" && <p>{r.sentAt?"Sent ":""}{r.financeAt&&!r.fullyBilled?"Finance queue":""}</p>}</td>
        <td>{r.orderType}</td><td>{r.city}</td><td>{day(r.createdAt)}</td><td>{day(r.followUpDate)}</td><td>{day(r.dueDate)}</td><td>{r.owner}</td><td className="text-purple-700">{money(r.totalAmount)}</td><td>{r.entity}</td></tr>)}</tbody></table>
      {!rows.length && <p className="p-5 text-sm">{error || (list?"No matching invoices":"Loading…")}</p>}
    </div>
    <div className="order-totals grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">{[["Total Proforma Invoices",rows.length],["Active PI Value",sum("totalAmount")],["Amount Received",sum("received")],["Amount Pending",sum("pending")],["Converted to Final Invoice",active.filter(r=>r.fullyBilled).length]].map(([k,v])=><div key={k} className="rounded-lg border border-gray-200 bg-white p-4 text-sm">{k}<b className="block text-lg">{v}</b></div>)}</div>
    {show && <Create list={list||[]} close={()=>setShow(false)}/>}
  </main></Shell>;
}
export function ProformaDetails(){
  const {id}=useParams();
  return <Invoice key={id} id={id}/>;
}
function Invoice({id}){
  const user=useOutletContext()?.user;
  const admin=user?.role==="Admin";
  const {record:r,error,reload}=useRecord(path+"/"+id,"record");
  const {record:others}=useRecord(path,"records");
  const [search,setSearch]=useState("");
  const [tab,setTab]=useState("Line Items");
  const [action,setAction]=useState("");
  const [busy,setBusy]=useState(false);
  const [failure,setFailure]=useState("");
  if(!r)return <Shell><p className="p-5">{error||"Loading…"}</p></Shell>;
  const orderPath=(r.orderType==="Sales"?"/sales-orders/":"/rental-orders/")+r.orderId;
  const paid=r.received;
  const quote=r.quote||{};
  const payment=r.pending===0?"Paid":paid?"Partially paid":"Unpaid";
  const draft="mailto:"+encodeURIComponent(quote.email||"")+"?subject="+encodeURIComponent("Proforma Invoice "+number(id))+"&body="+encodeURIComponent("Dear "+r.customer+",\n\nProforma "+number(id)+" totals "+money(r.totalAmount)+". Payment is due "+day(r.dueDate)+".\n\n"+(r.terms||""));
  async function submit(e){
    e.preventDefault();setBusy(true);
    try{
      await axios.patch(apiRoot+path+"/"+id,{action,updatedAt:r.updatedAt,...Object.fromEntries(new FormData(e.target))},auth());
      setAction("");reload();
    }catch(err){setFailure(err.response?.data?.message||"Update failed");}
    finally{setBusy(false);}
  }
  const actions=!r.editable||r.status==="Cancelled"?[]:r.status==="Pending Approval"?(admin?["Approved","Rejected"]:[]):["Revise",...(r.status==="Draft"?["Edit","Submit"]:[])];
  if(r.editable && r.status==="Approved"){
    if(!r.sentAt)actions.push("Sent");
    if(!r.financeAt && !r.fullyBilled)actions.push("Finance");
  }
  if(admin && r.editable && !r.invoiced && r.status!=="Cancelled")actions.push("Cancel");
  return <Shell><div className="record-layout flex">
    <aside className="hidden w-[230px] shrink-0 border-r border-purple-100 bg-[#f5f6fa] pt-4 lg:block print:hidden">
      <input aria-label="Find invoice" className={input+" bg-white"} placeholder="Find invoice" value={search} onChange={e=>setSearch(e.target.value)}/>
      {others?.filter(i=>[number(i._id),i.company,i.customer].join(" ").toLowerCase().includes(search.toLowerCase())).map(i=>
        <Link key={i._id} to={path+"/"+i._id} onClick={()=>{setTab("Line Items");setAction("");}} className={"block border-b border-gray-100 p-4 text-xs hover:bg-purple-50 "+(i._id===id?"bg-purple-100":"")}>
          <b>{number(i._id)}</b><p>{i.company}</p>{i.status}</Link>)}
    </aside>
    <main className="crm-page min-w-0 flex-1 space-y-4 p-5 text-sm">
    <style>{'@media print {@page {size:A4;margin:12mm} body * {visibility:hidden} #invoice,#invoice * {visibility:visible} #invoice {position:absolute;inset:0;width:100%} #invoice tr{break-inside:avoid} #invoice td,#invoice th{padding:5px;overflow-wrap:anywhere} #invoice table{table-layout:fixed} #invoice section:first-child{grid-template-columns:repeat(3,minmax(0,1fr))}}'}</style>
    <div className="record-actions flex flex-wrap items-center gap-3 print:hidden"><Link to={path} className="mr-auto text-purple-700">← Proforma Invoice</Link>
      <button className={button} onClick={()=>setAction("Duplicate")}>Duplicate</button>
      {actions.map(a=><button key={a} className={button} onClick={()=>{setAction(a);setFailure("");}}>{({Edit:"Edit draft",Sent:"Mark as sent",Finance:"Send to finance",Cancel:"Cancel Proforma",Approved:"Approve",Rejected:"Reject",Revise:"Revise Proforma",Submit:"Send for approval"})[a]}</button>)}
      {r.status==="Approved" && r.editable && <><a className={button} href={draft}>Draft customer email</a><Link className={button} to={orderPath+"?billing"}>Order billing</Link></>}
      <button className={button} onClick={()=>{setTab("Line Items");requestAnimationFrame(()=>window.print());}}>Print / Save PDF</button></div>
    <article id="invoice">
    <section className="record-header grid gap-6 md:grid-cols-3 [&>div]:space-y-2">
      <div><p>Proforma Invoice</p><h1 className="text-xl font-semibold text-purple-700">{number(id)}</h1><p>{r.status} · R{r.revisions.length}</p><p>Created {day(r.createdAt)}</p><p>Due {day(r.dueDate)}</p>
        <div className="print:hidden"><p>Assigned to {r.owner}</p>{r.followUpDate && <p>Follow up {day(r.followUpDate)}</p>}
        {quote._id && <Link className="text-purple-700" to={"/quotations/"+quote._id}>Quotation {quote._id.slice(-6)} &middot; {day(quote.quotationDate)}</Link>}
        <p>Order {r.orderId.slice(-6)} &middot; {day(r.orderDate)}</p></div>
        {r.startDate && <p>Rental {day(r.startDate)} to {day(r.endDate)}</p>}<p>{r.city} {r.entity}</p></div>
      <div className="space-y-2 break-words"><b>{r.company}</b>
        {quote.billingAddress && <p>Billing address<br/>{quote.billingAddress}</p>}
        {quote.shippingAddress && <p>Shipping address<br/>{quote.shippingAddress}</p>}
        <p>{r.customer}<br/>{quote.phone} {quote.email}</p><p>{quote.project}</p><Link className="text-purple-700" to={orderPath}>{r.orderType} Order · {r.orderStatus}</Link></div>
      <div>Proforma Invoice Value<b className="block text-purple-700">{money(r.totalAmount)}</b><div className="rounded-lg bg-purple-100 p-3">{r.orderStatus?<><p>Amount received {money(paid)}</p><p>Balance pending {money(r.pending)}</p><p>{payment}</p><p>{r.fullyBilled?"Invoiced":r.invoiced?"Partially invoiced":"Not invoiced"}</p></>:"Order unavailable"}</div></div>
    </section>
    <section className="record-body overflow-auto rounded-xl bg-white p-5 print:overflow-visible print:p-0">
      <div className="print:hidden"><Tabs names={["Line Items","Activity","Attachments","Notes","Revision History","Approvals","Payments"]} tab={tab} setTab={setTab}/></div>
      <Collaboration tab={tab} setTab={setTab} record={r} api={apiRoot+path} reload={reload}/>
      {tab==="Line Items" && <>
        <table className={table}><thead><tr>{["Product","HSN","Quantity","Unit","Unit price","Discount","Subtotal"].map(h=><th key={h}>{h}</th>)}</tr></thead>
          <tbody>{r.items.map((i,k)=><tr key={k}><td>{i.product} {i.sku}</td><td>{i.hsn}</td><td>{i.quantity}</td><td>{i.unit}</td><td>{money(i.price)}</td><td>{i.discountType==="fixed"?money(i.discount):(i.discount||0)+"%"}</td><td>{money(i.base!=null?i.base/100:r.subtotal)}</td></tr>)}</tbody></table>
        <div className="mt-5 flex justify-between gap-4"><div className="min-w-0"><b>Terms &amp; Conditions</b><p className="whitespace-pre-wrap break-words">{r.terms}</p></div><div className="shrink-0 rounded-lg bg-purple-50 p-4">Subtotal {money(r.subtotal)}<p>Freight {money(r.freight)}</p><p>GST {money(r.gstAmount)}</p><b>Total {money(r.totalAmount)}</b></div></div>
      </>}
      {tab==="Approvals" && <Collaboration tab="Activity" record={{activityHistory:r.activityHistory.filter(a=>["Approved","Rejected","Submit"].includes(a.action))}}/>}
      {tab==="Revision History" && (r.revisions.length?<table className={table}>
        <thead><tr>{["Revision No.","Date and time","Revised by","Previous value","New value","Reason for revision","Previous terms"].map(h=><th key={h}>{h}</th>)}</tr></thead>
        <tbody>{r.revisions.map(i=><tr key={i.number}><td>R{i.number}</td><td>{new Date(i.date).toLocaleString()}</td><td>{i.by}</td>
          <td>{money(i.totalAmount)}</td><td>{money(r.totalAmount)}</td><td>{i.reason}</td><td>{day(i.dueDate)}<br/>{i.terms}</td></tr>)}</tbody>
      </table>:"No revisions yet.")}
      {tab==="Payments" && (r.orderStatus?<div className="space-y-3">
        <div className="grid gap-3 rounded-lg bg-purple-50 p-4 sm:grid-cols-4">
          <div>Total Amount<b className="block">{money(r.totalAmount)}</b></div>
          <div>Amount Received<b className="block">{money(paid)}</b></div>
          <div>Outstanding Amount<b className="block">{money(r.pending)}</b></div>
          <div>Due {day(r.dueDate)}<b className="block">{payment}</b></div>
        </div>
        <table className={table}><thead><tr>{["Payment Reference No.","Invoice","Date","Due Date","Received"].map(h=><th key={h}>{h}</th>)}</tr></thead>
          <tbody>{r.payments.map(i=><tr key={i.number}><td>{i.reference||"-"}</td><td>{i.number}</td><td>{day(i.paidAt)}</td><td>{day(i.dueDate||r.dueDate)}</td><td>{money(i.amount)}</td></tr>)}</tbody>
        </table>
        {!r.payments.length && <p>No payments recorded.</p>}
        <Link className="inline-block text-purple-700" to={orderPath+"?billing"}>Open order billing</Link></div>:"Order unavailable")}
    </section>
    </article>
    {action==="Duplicate" && <Create copy={r} list={others||[]} close={()=>setAction("")}/>}
    {action && action!=="Duplicate" && <Popup action={action==="Revise"?"Update":"Confirm"} title={(action==="Revise"?"Revise Proforma":action)+" · "+number(id)} close={()=>setAction("")} busy={busy} error={failure} submit={submit}>
      {action==="Sent" && <p>Confirm that you already sent this revision to the customer. This records delivery without sending an email.</p>}
      {action==="Finance" && <p>Add this approved invoice to the Finance queue filter for billing review?</p>}
      {action==="Cancel" && <p>This permanently closes the proforma. The source order remains unchanged.</p>}
      {action==="Revise" && <><p>Revision No. R{r.revisions.length+1}</p><p>Date and time of revision &middot; {new Date().toLocaleString()}</p><p>Revised by {user?.name}</p></>}
      {["Revise","Edit"].includes(action) && <><label>Due date<input required type="date" name="dueDate" defaultValue={day(r.dueDate)} className={input}/></label><label>Terms<textarea name="terms" maxLength={4000} className={input} defaultValue={r.terms}/></label></>}
      {["Rejected","Revise","Cancel"].includes(action) && <label>Reason<textarea required name="reason" maxLength={1000} className={input}/></label>}
    </Popup>}
  </main></div></Shell>;
}
