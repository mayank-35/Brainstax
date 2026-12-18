import { useState, useRef } from "react";
import axios from "axios";
import { Plus, X } from "lucide-react";

const currency = n => Number(n).toLocaleString("en-IN",{style:"currency",currency:"INR"});
const input = "rounded-lg border border-gray-200 p-2 w-full";
const button = "rounded-lg border border-purple-700 px-3 py-2 text-purple-700 hover:bg-purple-50 disabled:opacity-50";
const labels = {bill:"Create Invoice",return:"Request Return",recordPayment:"Record Payment",
  request:"Request Cancellation",approve:"Approve Cancellation",reject:"Reject Cancellation",view:"Invoice Details"};
const today = () => new Date().toLocaleDateString("sv-SE");

export default function OrderLedger({ order, admin, url, auth, reload }) {
  const [form,setForm] = useState(null);
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const lock = useRef(false);
  const invoices = order.billing?.installments || [];
  const pending = order.cancellation?.state === "Requested";
  const cancelled = order.status === "Cancelled";
  const canCancel = !order.movements?.length && !order.billing && order.payment === "Unpaid" && !cancelled;
  const balance = (line, rows) => line.quantity - rows.flatMap(r=>r.items).reduce((n,i)=>n+(i.index===line.index?i.quantity:0),0);
  const available = (order.items || []).map((i,index)=>({...i,index})).filter(i=>balance(i,invoices)>0);
  function start(action,invoice) {
    setError("");
    setForm({action,invoice,requestId:crypto.randomUUID(),date:today(),dueDate:today(),qty:{},reason:"",reference:""});
  }
  const change = patch => setForm({...form,...patch});
  const returns = (order.returns || []).filter(r=>r.installmentId===form?.invoice?.id && r.approvalStatus!=="Rejected");
  async function save(e) {
    e.preventDefault();
    if (lock.current) return;
    lock.current = true; setBusy(true); setError("");
    const {action,requestId,invoice,date,dueDate,reason,reference,qty} = form;
    const entries = Object.entries(qty).filter(([,n])=>Number(n)>0).map(([index,n])=>({index:Number(index),quantity:Number(n)}));
    try {
      await axios.post(url+"/ledger",{action,requestId,installmentId:invoice?.id,date,dueDate,reason,reference,entries,
        requestedAt:order.cancellation?.requestedAt},auth());
      setForm(null);
      reload();
    } catch(err) { setError(err.response?.data?.message || "Could not save. Refresh before retrying."); }
    finally { lock.current=false; setBusy(false); }
  }
  return <section className="no-print mx-auto mb-6 max-w-5xl rounded-xl bg-white p-5 text-xs">
    <div className="flex flex-wrap items-center gap-3">
      <h2 className="mr-auto text-base font-semibold">Billing</h2>
      {canCancel && !pending && <button className="flex items-center gap-1 text-red-600" onClick={()=>start("request")}><X size={14}/>Cancel Order</button>}
      {pending && admin && ["approve","reject"].map(a=><button className={button} key={a} onClick={()=>start(a)}>{labels[a]}</button>)}
      {available.length>0 && order.approvalStatus==="Approved" && !cancelled && !pending &&
        <button className={button+" flex items-center gap-1"} onClick={()=>start("bill")}><Plus size={14}/>Add Bill</button>}
    </div>
    {order.cancellation?.state && <p className="my-3">Cancellation {order.cancellation.state} · {order.cancellation.reason}</p>}
    {order.items?.length ? <>
      <div className="my-4 grid grid-cols-1 gap-3 rounded-xl bg-[#f5edff] p-4 sm:grid-cols-3">
        <span>Total billed<b className="block">{currency(order.billing?.totalAmount || 0)}</b></span>
        <span>Outstanding amount<b className="block">{currency(invoices.reduce((n,i)=>n+(i.paidAt?0:i.totalAmount),0))}</b></span>
        <span>Not yet invoiced<b className="block">{currency(order.totalAmount-(order.billing?.totalAmount||0))}</b></span>
      </div>
      <div className="crm-table"><table className="w-full text-left">
        <thead className="border-b border-purple-500 text-purple-700"><tr>{["Document ID","Date","Due date","Amount","Status","Actions"].map(h=><th key={h} className="p-3">{h}</th>)}</tr></thead>
        <tbody>{invoices.map(i=><tr key={i.id} className="border-b border-gray-100 [&>td]:p-3">
          <td><button className="text-purple-700 underline" onClick={()=>start("view",i)}>INV-{i.id.slice(-8)}</button></td>
          <td>{i.date}</td><td>{i.dueDate}</td><td>{currency(i.totalAmount)}</td>
          <td><span className={i.paidAt?"text-green-700":"text-amber-700"}>{i.paidAt?"Paid":"Unpaid"}</span></td>
          <td>{i.paidAt ? <button className={button} onClick={()=>start("return",i)}>Return</button> :
            admin && <button className={button} onClick={()=>start("recordPayment",i)}>Record payment</button>}</td>
        </tr>)}</tbody>
      </table></div>
      {!invoices.length && <p className="p-3 text-gray-500">No invoices yet.</p>}
      {order.returns?.map(r=><p key={r._id} className="p-2">Return · INV-{r.installmentId.slice(-8)} · {currency(r.refundAmount)} · {r.approvalStatus} · {r.refundStatus}</p>)}
    </> : <a href="/sales-billing" className="text-purple-700">Open Sales Billing</a>}
    {form && <dialog className="crm-popup m-auto w-[min(94vw,574px)] rounded-xl backdrop:bg-black/35"
      ref={el=>{if(el&&!el.open)el.showModal();}} onCancel={e=>{e.preventDefault();if(!busy)setForm(null);}}>
      <h2 className="border-b border-purple-400 p-5 text-lg text-purple-700">{labels[form.action]}</h2>
      <form className="space-y-4 p-5 text-sm" onSubmit={save}>
        {form.invoice && <p>INV-{form.invoice.id.slice(-8)} · {currency(form.invoice.totalAmount)} · {form.invoice.reference}</p>}
        {form.action==="view" && form.invoice.items.map(i=><p key={i.index}>{i.product} × {i.quantity} · {currency((i.base+i.tax+i.shipping+i.shippingTax)/100)}</p>)}
        {["bill","return"].includes(form.action) && <>
          <label className="block">Date<input required type="date" className={input} value={form.date} min={form.invoice?.date || order.date} onChange={e=>change({date:e.target.value})}/></label>
          {form.action==="bill" && <label className="block">Due date<input type="date" required className={input} min={form.date} value={form.dueDate} onChange={e=>change({dueDate:e.target.value})}/></label>}
          {(form.invoice?.items || available).map(i=>{
            const remaining=balance(i,form.invoice?returns:invoices);
            return <label className="grid grid-cols-[1fr_90px] items-center gap-2" key={i.index}>
              {i.product} · {remaining} available
              <input className={input} type="number" min="0" max={remaining} disabled={!remaining} placeholder="0"
                value={form.qty[i.index]||""} onChange={e=>change({qty:{...form.qty,[i.index]:e.target.value}})}/></label>;
          })}
        </>}
        {["request","return"].includes(form.action) && <label className="block">Reason<textarea rows={4} required maxLength={1000} className={input} value={form.reason} onChange={e=>change({reason:e.target.value})}/></label>}
        {["approve","reject"].includes(form.action) && <p>{order.cancellation.reason}</p>}
        {form.action==="recordPayment" && <label>Reference for full payment already received<input className={input} required value={form.reference} onChange={e=>change({reference:e.target.value})}/></label>}
        {error && <p role="alert" className="text-red-700">{error}</p>}
        <div className="flex justify-end gap-3 pt-4">
          <button type="button" disabled={busy} className={button} onClick={()=>setForm(null)}>Close</button>
          {form.action!=="view" && <button disabled={busy} className="rounded-lg bg-[#6a0dad] px-5 py-2 text-white">{busy?"Saving…":labels[form.action]}</button>}
        </div>
      </form>
    </dialog>}
  </section>;
}
