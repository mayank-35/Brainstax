import RecordLayout from "../components/RecordLayout";
import "../workspace.css";
import {useState} from "react";
import {Link,useParams,useOutletContext} from "react-router-dom";
import {jsPDF} from "jspdf";
import autoTable from "jspdf-autotable";
import {rentalDays} from "../components/useSalesPricing";
import axios from "axios";
import {apiRoot,auth,button,input,money,useRecord} from "../components/recordApi";
import {Shell,Tabs,Collaboration,Popup} from "../components/RecordView";

const api=apiRoot+"/rental-orders";
const titles={assign:"Assign salesperson",extend:"Extend return deadline",cancel:"Cancel rental order",
  movement:"Record movement",bankGuarantee:"Bank Guarantee",verification:"Background Verification",agreement:"Rental Agreement",securityInstrument:"Security Instrument",
  approval:"Approval",bill:"Add Bill",payment:"Record Payment"};
const forms={
  assign:[["salesperson","Salesperson","users"],["reason","Reason"]],
  extend:[["until","New return deadline","date"],["reason","Reason"]],
  cancel:[["reason","Cancellation reason"]],
  bankGuarantee:[["reference","External reference"],["status","External status",["Pending","Verified","Rejected","Released"]],["validUntil","Validity date","date"]],
  movement:[["quantity","Quantity","number"],["date","Movement date","date"],["challan","Challan reference","text",true],["remark","Remarks","text",true]],
  verification:[["status","Verification Status",["Pending","Verified","Failed"]],["reference","External reference"]],
  agreement:[["attachmentId","Agreement document","files"],["status","Agreement Status",["Draft","Sent","Signed"]],
    ["received","Signed copy received","date",true],["validUntil","Validity date","date"]],
  securityInstrument:[["type","Security type"],["amount","Security amount","number"],["reference","Instrument reference"],
    ["received","Date received","date"],["holder","Held by"],["deposited","Deposited","checkbox",true],
    ["returnDate","Returned date","date",true],["returned","Total returned","number",true],["remark","Remarks","text",true]],
  bill:[["number","Document ID"],["date","Invoice date","date"],["dueDate","Due date","date"],["amount","Amount","number"]],
  payment:[["reference","Reference for full payment already received"]]
};
const asDate=v=>v?.slice(0,10) || "—";
function Salespeople({value,onChange}){
  const {record:users,error}=useRecord("/quotations/assignees","users");
  return <select required className={input} value={value} onChange={e=>onChange(e.target.value)}>
    <option value="">{error||"Select salesperson"}</option>
    {users?.map(u=><option key={u._id} value={u._id}>{u.name} - {u.email}</option>)}
  </select>;
}

export default function RentalOrderDetails(){
  const { id } = useParams();
  return <RecordPage key={id} id={id} />;
}

function RecordPage({ id }) {
  const admin=useOutletContext()?.user?.role==="Admin";
  const {record:r,error,reload}=useRecord("/rental-orders/"+id,"order");
  const [tab,setTab]=useState(()=>new URLSearchParams(window.location.search).has("billing")?"Billing":"Order");
  const [draft,setDraft]=useState(null);
  const [busy,setBusy]=useState(false);
  const [failure,setFailure]=useState("");
  if(!r)return <Shell><p className="p-6">{error || "Loading rental…"}</p></Shell>;
  const days=rentalDays(r.startDate,r.endDate);
  const total=r.totalAmount ?? days*r.quantity*r.rate;
  const billed=r.invoices.reduce((n,i)=>n+Math.round(i.amount*100),0)/100;
  const unpaid=r.invoices.filter(i=>!i.reference);
  const remaining=unpaid.reduce((n,i)=>n+Math.round(i.amount*100),0)/100;
  const today=new Date().toISOString().slice(0,10);
  const dueIn=Math.floor(Date.parse(r.returnDue)/86400000)-Math.floor(Date.parse(today)/86400000);
  const overdue=unpaid.filter(i=>i.dueDate<today).reduce((n,i)=>n+i.amount,0);
  const closed=["Cancelled","Returned"].includes(r.status);
  const approved=!r.approvalStatus||r.approvalStatus==="Approved";
  const canMove=approved&&!closed;
  const lines=r.items?.length?r.items:[r];
  const orderNumber="RO-"+id.slice(-6).toUpperCase();
  const heading=["Product / SKU","HSN","Qty / unit","Daily rate","Discount","GST","Subtotal"];
  const cells=lines.map(i=>[[i.product,i.sku].filter(Boolean).join(" / "),i.hsn||"-",i.quantity+" "+(i.unit||""),
    money(i.price??i.rate),i.discountType==="fixed"?money(i.discount):(i.discount||0)+"%",(i.taxRate??r.gst??0)+"%",
    money(i.lineSubtotal??(i.base!=null?i.base/100:total))]);
  function exportOrder(print){
    const pdf=new jsPDF();
    pdf.setFontSize(18);
    pdf.setTextColor(106,13,173);
    pdf.text("Rental Order "+orderNumber,14,19);
    const rows=[
      ["Customer",r.customer+" / "+r.company],["Salesperson",r.salespersonName||"-"],
      ["Rental period",asDate(r.startDate)+" to "+asDate(r.endDate)+" ("+days+" days)"],
      ["Expected return",asDate(r.returnDue)],["Status",r.status+" / "+(r.approvalStatus||"Legacy rental")],
      ...(r.quotationId?[["Quotation","RQ-"+r.quotationId.slice(-6).toUpperCase()]]:[])
    ];
    const table=(head,body)=>autoTable(pdf,{startY:pdf.lastAutoTable?pdf.lastAutoTable.finalY+7:26,head:head?[head]:[],
      body:body.map(row=>row.map(value=>String(value).replaceAll("\u20b9","INR "))),
      styles:{fontSize:9,cellPadding:2.4},headStyles:{fillColor:[106,13,173]},margin:{bottom:17}});
    table(null,rows);
    table(heading,cells);
    table(null,[["Subtotal",money(r.subtotal??total)],["Freight",money(r.freight)],["GST",money(r.gstAmount)],
      ["Total",money(total)],["Billed",money(billed)],["Outstanding invoices",money(remaining)]]);
    table(["Product","Dispatched","Delivered","Returned"],r.progress.map(p=>[p.product,p.dispatched,p.delivered,p.returned]));
    if(r.invoices.length)table(["Invoice","Date","Due","Amount","Payment"],r.invoices.map(i=>[i.number,i.date,i.dueDate,money(i.amount),i.reference?"Paid "+asDate(i.paidAt):"Unpaid"]));
    const pages=pdf.getNumberOfPages();
    for(let page=1;page<=pages;page++){
      pdf.setPage(page);
      pdf.setFontSize(9);
      pdf.setTextColor(95,95,105);
      pdf.text("Brainstax   /   "+orderNumber,14,288);
      pdf.text("Page "+page+" of "+pages,196,288,{align:"right"});
    }
    if(print){
      pdf.autoPrint();
      const url=URL.createObjectURL(pdf.output("blob"));
      const preview=window.open(url,"_blank");
      if(!preview)pdf.save(orderNumber+".pdf");
      setTimeout(()=>URL.revokeObjectURL(url),120000);
    }else pdf.save(orderNumber+".pdf");
  }
  function open(action,preset={}) {
    setFailure("");
    setDraft({...(forms[action]||[]).reduce((obj,[key])=>({...obj,[key]:r[action]?.[key]??(key==="deposited"?false:"")}),{}),...preset,action});
  }
  async function save(e) {
    e.preventDefault();
    setBusy(true);setFailure("");
    try {
      const movement=draft.action==="movement";
      const data={...draft,expectedUpdatedAt:r.updatedAt};
      if(movement)data.quantity=Number(data.quantity);
      await axios.post(movement?apiRoot+"/rental-movements/order/"+id+"/events":api+"/"+id+"/review",data,auth());
      setDraft(null);reload();
    } catch(err) {setFailure(err.response?.data?.message || "Unable to save changes");}
    finally {setBusy(false);}
  }
  const fields=draft?.action==="approval" ? [["reason","Remarks","text",draft.status!=="Rejected"]]:
    draft?.kind==="returned"?[...forms.movement,["condition","Condition",["Good","Fair","Damaged","Needs Maintenance"]]]:forms[draft?.action]||[];
  const actions=closed?[]:r.approvalStatus==="Rejected"?["Pending Approval"]:
    r.approvalStatus==="Approved" || !r.approvalStatus?[]:[...(admin?["Approved","Rejected"]:[]),...(r.approvalStatus==="Pending Approval"?["Escalated"]:[])];
  return <Shell>
    <RecordLayout path="/rental-orders"><main className="crm-page mx-auto max-w-[1500px]">
      <div className="record-actions flex flex-wrap items-center gap-2">
      <Link className="mr-auto text-purple-700" to="/rental-orders">← Rental Orders</Link>
      {admin&&!closed && <button className={button} onClick={()=>open("assign",{salesperson:r.salesperson||""})}>Assign salesperson</button>}
      {admin&&canMove && <button className={button} onClick={()=>open("extend")}>Extend rental</button>}
      {admin&&r.status==="Pending"&&!r.hasMovement&&!r.invoices.length && <button className={button} onClick={()=>open("cancel")}>Cancel order</button>}
      <button className={button} onClick={()=>exportOrder(false)}>Download PDF</button>
      <button className={button} onClick={()=>exportOrder(true)}>Print</button></div>
      <div className="record-header grid gap-5 rounded-t-xl border border-purple-100 bg-linear-to-r from-[#f7f1ff] to-white p-5 md:grid-cols-3">
        <div className="space-y-2"><h1 className="text-xl font-semibold text-purple-700">RO-{id.slice(-6).toUpperCase()}</h1>
          <p>{r.customerId?<Link className="text-purple-700" to={"/contacts/"+r.customerId}>{r.customer}</Link>:r.customer} · {r.company}</p><p>{asDate(r.startDate)} → {asDate(r.endDate)}</p>
          <p>Rental period · {days} days</p><p>{r.status} · {r.approvalStatus}</p></div>
        <div className="space-y-3">{["agreement","securityInstrument","bankGuarantee","verification"].map(k=>
          <div key={k}><button className="text-purple-700 disabled:text-gray-700" disabled={r.status==="Cancelled"||(!admin && k!=="agreement")} onClick={()=>open(k)}>{titles[k]}</button>
          <p className="text-xs text-gray-500">{r[k]?.status||"Not recorded"} {r[k]?.validUntil && (" - valid through "+r[k].validUntil+(r[k].validUntil<today?" (expired)":""))}</p>
          {r[k]?.reference && <p className="text-xs">{r[k].reference}</p>}
          {r[k]?.name && <p className="text-xs text-gray-500">Recorded by {r[k].name} on {asDate(r[k].at)}</p>}
          {k==="agreement" && r.agreement && <button className="text-xs underline" onClick={()=>setTab("Attachments")}>{r.attachments.find(f=>f._id===r.agreement.attachmentId)?.name||"Document unavailable"}</button>}
          {k==="securityInstrument" && r[k] && <p className="text-xs">{r[k].type} - held {money(r[k].amount-r[k].returned)} by {r[k].holder}</p>}</div>)}</div>
        <div><p>Rental Order Value</p><strong className="text-lg text-purple-700">{money(total)}</strong><p className="mt-3">Payment · {r.payment}</p>
          <p>Salesperson &middot; {r.salespersonName||"Unassigned"}</p>
          <p>Return due {asDate(r.returnDue)}</p>
          {!closed&&dueIn>=0&&<p>{dueIn===0?"Return due today":dueIn+" days remaining"}</p>}
          {r.overdueDays>0 && <b className="block text-red-700">{r.overdueDays} days overdue</b>}
          {r.cancellation && <p>Cancelled &middot; {r.cancellation.reason}</p>}
          {r.agreement && r.agreement.validUntil<asDate(r.returnDue) && <p className="text-amber-800">Agreement ends before the return deadline.</p>}
          {r.quotationId && <Link className="text-purple-700" to={"/quotations/"+r.quotationId}>View quotation</Link>}</div>
      </div>
      <section className="record-body overflow-auto rounded-xl bg-white p-5">
        <Tabs names={["Order","Activity","Movement","Notes","Attachments","Approval","Billing","Returns"]} tab={tab} setTab={setTab}/>
        {tab==="Order" && <table className="w-full text-left text-xs [&_td]:p-3 [&_th]:p-3">
          <thead className="border-b border-purple-600 text-purple-700"><tr>{heading.map(h=><th key={h}>{h}</th>)}</tr></thead>
          <tbody>{cells.map((row,k)=><tr key={k} className="border-b border-gray-100">{row.map((v,i)=><td key={i}>{v}</td>)}</tr>)}</tbody>
          <tfoot className="bg-purple-50"><tr><td colSpan={6}>Subtotal {money(r.subtotal??total)} &middot; Freight {r.freightMode} {money(r.freight)} &middot; GST {money(r.gstAmount)}</td><td>{money(total)}</td></tr></tfoot>
        </table>}
        <Collaboration tab={tab} setTab={setTab} record={r} api={api} reload={reload}/>
        {["Movement","Returns"].includes(tab) && <div className="space-y-3 rounded-xl bg-purple-50 p-5">
          <div className="flex flex-wrap justify-between gap-3"><b>{r.movement?.status||"Awaiting dispatch"}</b>
            <span>Dispatch {asDate(r.movement?.dispatchDate)}</span><span>Delivery {asDate(r.movement?.deliveryDate)}</span>
            <span>Return due {asDate(r.returnDue)}</span><span>Returned {asDate(r.movement?.actualReturn)}</span>
          </div>
          <table className="w-full bg-white text-left text-xs [&_td]:p-3 [&_th]:p-3">
            <thead className="text-purple-700"><tr>{["Product","Ordered","Dispatched","Delivered","Returned","On rent","Actions"].map(h=><th key={h}>{h}</th>)}</tr></thead>
            <tbody>{r.progress.map((p,index)=><tr key={index}><td>{p.product}</td><td>{p.quantity}</td><td>{p.dispatched}</td><td>{p.delivered}</td>
              <td>{p.returned}</td><td>{p.delivered-p.returned}</td><td className="flex flex-wrap gap-1">
              {canMove && [["dispatched","Dispatch",p.quantity-p.dispatched],["delivered","Deliver",p.dispatched-p.delivered],["returned","Return",p.delivered-p.returned]].map(([kind,label,available])=>
                available>0 && (tab==="Movement"||kind==="returned") && <button key={kind} className={button}
                  onClick={()=>open("movement",{kind,index,quantity:available,date:today})}>{label}</button>)}</td></tr>)}</tbody>
          </table>
          {(r.movement?.events||[]).filter(e=>tab==="Movement"||e.kind==="returned").map((e,i)=>
            <div className="rounded border border-purple-100 bg-white p-3" key={i}>{e.date} &middot; {r.progress[e.index].product} &middot; {e.quantity} {e.kind} &middot; {e.name}
              <p>{e.condition} {e.challan} {e.remark}</p></div>)}
          {r.movement && !r.movement.events?.length && <p>Material condition &middot; {r.movement.condition}</p>}
          {r.extensions?.map((e,i)=><p key={i}>{e.name} extended {e.previous} to {e.until} &middot; {e.reason}</p>)}
          {!r.movement?.events?.length && canMove && <Link className="inline-block text-purple-700" to={"/rental-movement?order="+id}>Manage whole-order movement</Link>}
        </div>}
        {tab==="Approval" && <div className="space-y-4 rounded-xl border border-purple-100 p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-purple-800">Rental approval</h2>
            <span className="rounded-full bg-purple-50 px-3 py-1 text-xs font-medium text-purple-800">{r.approvalStatus || "Legacy rental"}</span>
          </div>
          <p>Salesperson &middot; {r.salespersonName||"Unassigned"} &middot; Outstanding invoices {money(remaining)}</p>
          <div className="flex flex-wrap gap-3">{actions.map(status=><button className={button} key={status} onClick={()=>open("approval",{status})}>
            {({Approved:"Approve",Rejected:"Reject",Escalated:"Escalate to Admin","Pending Approval":"Resubmit"})[status]}</button>)}</div>
          <h3 className="border-t border-gray-100 pt-4 font-semibold">Approval history</h3>
          <ol className="ml-2 border-l border-purple-200">
            {r.activityHistory.filter(a=>a.action==="approval").map((a,index)=>
              <li key={a._id||index} className="relative pb-5 pl-5 [overflow-wrap:anywhere]">
                <span className="absolute -left-1.5 top-1 size-3 rounded-full bg-purple-700 ring-4 ring-purple-50"/>
                <p className="font-medium">{a.description}</p>
                <p className="mt-1 text-xs text-gray-500">{a.performedByName} &middot; {new Date(a.date).toLocaleString()}</p>
              </li>)}
          </ol>
          {!r.activityHistory.some(a=>a.action==="approval")&&<p className="text-gray-500">No approval decisions recorded.</p>}
        </div>}
        {tab==="Billing" && <div className="space-y-4">
          <div className="flex flex-wrap justify-between gap-4 rounded-xl bg-purple-50 p-4">
            <span>Received {money(billed-remaining)}</span><span>Overdue {money(overdue)}</span>
            <span>Next due {unpaid.map(i=>i.dueDate).sort()[0]||"-"}</span>
            <span>Unbilled {money(total-billed)}</span><span>Total billed · {money(billed)}</span><span>Outstanding · {money(remaining)}</span></div>
          {r.invoices.length>0 && <table className="w-full text-left text-xs [&_td]:p-3 [&_th]:p-3">
            <thead className="text-purple-700"><tr>{["Document ID","Invoice date","Due date","Amount","Status","Receipt history"].map(h=><th key={h}>{h}</th>)}</tr></thead>
            <tbody>{r.invoices.map(i=><tr key={i.number} className="border-b border-gray-200">
              <td>{i.number}</td><td>{i.date}</td><td>{i.dueDate}</td><td>{money(i.amount)}</td>
              <td>{i.reference?"Paid":i.dueDate<today?<span className="text-red-700">{Math.round((Date.parse(today)-Date.parse(i.dueDate))/86400000)} days overdue</span>:"Unpaid"}</td>
              <td>{i.reference?<span>{asDate(i.paidAt)} &middot; {i.reference} {i.paidByName}</span>:admin&&r.status!=="Cancelled"?<button className={button} onClick={()=>open("payment",{number:i.number})}>Record payment</button>:"-"}</td>
            </tr>)}</tbody>
          </table>}
          {!r.invoices.length && <p>No invoices recorded.{r.payment!=="Unpaid" && " Legacy payments require reconciliation."}</p>}
          {r.status!=="Cancelled" && approved && (r.invoices.length>0||r.payment==="Unpaid") && Math.round(billed*100)<Math.round(total*100) && <button className={button} onClick={()=>open("bill")}>+ Add Bill</button>}
        </div>}
      </section>
      {draft && <Popup title={titles[draft.action]} error={failure} busy={busy} close={()=>setDraft(null)} submit={save}>
        {draft.action==="movement" && <p>{r.progress[draft.index].product} &middot; {draft.kind}</p>}
        {draft.action==="extend" && <p>Current deadline {asDate(r.returnDue)}. This changes the return deadline only. Approved rates and billing limits stay fixed.</p>}
        {draft.action==="assign" && <p>Assignment leaves record ownership and access unchanged.</p>}
        {draft.action==="cancel" && <p>This permanently closes the rental. The source quotation remains converted.</p>}
        {draft.action==="bankGuarantee" && <p>Record the outcome supplied by the bank. No bank check is performed here. Use an external reference only.</p>}
        {draft.action==="bill" && <p>Available to bill {money(total-billed)}</p>}
        {draft.action==="payment" && <p>Record an existing receipt for {draft.number}. This does not collect funds.</p>}
        {draft.action==="approval" && <p>Set approval to {draft.status}?</p>}
        {draft.action==="verification" && <p>Use a verification provider reference only. Do not enter identity numbers.</p>}
        {draft.action==="agreement" && <p>Upload the agreement in Attachments, then select it here. <button type="button" className="text-purple-700 underline" onClick={()=>{setDraft(null);setTab("Attachments");}}>Open attachments</button></p>}
        {fields.map(([key,label,type,optional])=><label key={key} className="grid grid-cols-[36%_1fr] items-center text-xs">{label}
          {type==="users"?<Salespeople value={draft[key]} onChange={salesperson=>setDraft({...draft,salesperson})}/>:Array.isArray(type)||type==="files"?<select required className={input} value={draft[key]??""} onChange={e=>setDraft({...draft,[key]:e.target.value})}>
            <option value="">Select</option>{type==="files"?r.attachments.map(f=><option key={f._id} value={f._id}>{f.name}</option>):type.map(t=><option key={t}>{t}</option>)}</select>:
          <input className={input} type={type||"text"} required={!optional} min={key==="quantity"?1:type==="number"?0:undefined} max={draft.action==="movement"&&key==="date"?today:undefined} step={key==="quantity"?1:type==="number"?"0.01":undefined}
            maxLength={type?undefined:200} checked={type==="checkbox"?!!draft[key]:undefined} value={draft[key]??""} onChange={e=>setDraft({...draft,[key]:type==="checkbox"?e.target.checked:e.target.value})}/>}
        </label>)}
      </Popup>}
    </main></RecordLayout>
  </Shell>;
}
