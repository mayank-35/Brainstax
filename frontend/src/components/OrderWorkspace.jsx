import {useState} from "react";
import axios from "axios";
import {Paperclip, Truck, StickyNote, Activity, ClipboardCheck, Receipt, Package} from "lucide-react";
import {QuoteNotes} from "./QuoteExtras";
import QuotationAttachments from "./QuotationAttachments";
import OrderLedger from "./OrderLedger";

const tabs = [["Order",Package],["Activity",Activity],["Movement",Truck],["Notes",StickyNote],
  ["Attachments",Paperclip],["Approval",ClipboardCheck],["Billing",Receipt]];
const button="rounded-lg border border-purple-700 px-4 py-2 text-xs text-purple-700 hover:bg-purple-50";
const field="w-full rounded-lg border border-gray-200 p-2.5 text-sm";
export default function OrderWorkspace({order,api,auth,admin,reload,update,tab,setTab}) {
  const [draft,setDraft]=useState(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const url=api+"/"+order._id;
  const files=order.attachments||[];
  const canEdit=order.status!=="Cancelled" && order.cancellation?.state!=="Requested";
  const lines=order.items?.length?order.items:[order];
  const patch=changes=>setDraft(prev=>({...prev,...changes}));
  function open(action) {
    setError("");
    setDraft({action,index:0,quantity:1,remark:"",number:order.purchaseOrder?.number||"",date:order.purchaseOrder?.date||"",
      attachmentId:order.purchaseOrder?.attachmentId||"",requestId:crypto.randomUUID()});
  }
  async function save(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);setError("");
    try {
      const payload={...draft};
      const file=e.target.elements.file?.files[0];
      if (file) {
        const body=new FormData();
        body.append("file",file);
        const {data}=await axios.post(url+"/attachments",body,auth());
        update({attachments:data.attachments,updatedAt:data.updatedAt});
        payload.attachmentId=data.attachments.at(-1)._id;
        patch({attachmentId:payload.attachmentId});
        e.target.elements.file.value="";
      }
      const {data}=await axios.post(url+"/fulfillment",payload,auth());
      update(data);setDraft(null);
    } catch(err) {setError(err.response?.data?.message || "Could not save changes");}
    finally {setBusy(false);}
  }
  const history=[...(order.activityHistory||[]),
    ...(order.approvalHistory||[]).map(a=>({...a,description:a.reason||a.action,performedByName:a.performedBy?.name})),
    ...(order.cancellationHistory||[]).map(c=>({date:c.decidedAt||c.requestedAt,description:"Cancellation "+c.state+" · "+c.reason})),
    ...(order.billing?.installments||[]).flatMap(i=>[{date:i.createdAt,description:"Invoice issued · INV-"+i.id.slice(-8)},
      ...(i.paidAt?[{date:i.paidAt,description:"Payment recorded · INV-"+i.id.slice(-8)}]:[])])].sort((a,b)=>new Date(b.date)-new Date(a.date));
  return <section className="no-print mx-auto mb-5 max-w-5xl rounded-xl border border-gray-100 bg-white p-4 text-sm">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <span>{order.purchaseOrder?.number && "PO "+order.purchaseOrder.number+" · "+order.purchaseOrder.date}</span>
      {canEdit && <button className={button} onClick={()=>open("PO")}>+ Purchase Order Details</button>}
      {canEdit && !order.billing && !order.movements?.length && order.payment==="Unpaid" &&
        <button className="text-xs text-red-600" onClick={()=>setTab("Billing")}>Cancellation options</button>}
    </div>
    <div className="mx-auto flex max-w-fit overflow-x-auto rounded-xl border border-gray-200">
      {tabs.map(([name,Icon])=><button key={name} onClick={()=>setTab(name)}
        className={"flex items-center gap-2 whitespace-nowrap border-b-2 px-4 py-3 text-xs "+(tab===name?"border-purple-700 text-purple-700":"border-transparent text-gray-500 hover:bg-purple-50")}>
        <Icon size={14}/>{name}</button>)}
    </div>
    {tab==="Activity" && <ol className="mx-4 my-6 border-l border-purple-300 pl-5">
      {history.map((a,i)=><li key={i} className="mb-5 list-disc text-sm marker:text-purple-700">{a.description}
        <div className="text-xs text-gray-500">{new Date(a.date).toLocaleString("en-IN")} · {a.performedByName}</div></li>)}
      {!history.length && <li>No activity yet.</li>}
    </ol>}
    {tab==="Movement" && <div className="mt-6 space-y-3">
      {canEdit && order.approvalStatus==="Approved" && <button className={button} onClick={()=>open("Shipped")}>+ Record Movement</button>}
      {!order.movements?.length && <p>No shipments recorded.</p>}
      {order.movements?.map(m=><div key={m.requestId} className="rounded-lg border border-purple-100">
        <p className="rounded-t-lg bg-purple-50 p-3 text-purple-700">{m.action} · {new Date(m.date).toLocaleDateString()}</p>
        <p className="p-3">{m.product} × {m.quantity} {m.remark}</p>
      </div>)}
    </div>}
    {tab==="Notes" && <QuoteNotes quote={order} api={api} peopleApi={api.replace(/sales-orders$/,"quotations")} auth={auth} update={update} openFiles={()=>setTab("Attachments")}/>}
    {tab==="Attachments" && <QuotationAttachments url={url+"/attachments"} attachments={files} getAuthConfig={auth}
      onChange={(attachments,updatedAt)=>{update({attachments,updatedAt});reload();}}/>}
    {tab==="Billing" && <OrderLedger order={order} admin={admin} url={url} auth={auth} reload={reload}/>}
    {draft && <dialog ref={el=>{if(el&&!el.open)el.showModal();}} className="m-auto w-[min(94vw,540px)] rounded-xl backdrop:bg-black/35"
      onCancel={e=>{e.preventDefault();if(!busy)setDraft(null);}}>
      <h3 className="border-b border-purple-400 p-5 text-lg text-purple-700">{draft.action==="PO"?"Purchase Order Details":"Record Movement"}</h3>
      <form onSubmit={save} className="grid grid-cols-[30%_1fr] items-center gap-3 p-5 text-xs">
        {draft.action==="PO"?<>
          <label htmlFor="ponum">PO Number</label><input id="ponum" required className={field} value={draft.number} onChange={e=>patch({number:e.target.value})}/>
          <label htmlFor="podate">PO Date</label><input id="podate" type="date" required className={field} value={draft.date} onChange={e=>patch({date:e.target.value})}/>
          <span>Upload Document</span><input type="file" name="file" className="w-full rounded-lg border border-dashed border-purple-600 bg-purple-50 p-4"/>
          <span>Existing document</span><select className={field} value={draft.attachmentId} onChange={e=>patch({attachmentId:e.target.value})}>
            <option value="">None</option>{files.map(f=><option key={f._id} value={f._id}>{f.name}</option>)}</select>
        </>:<>
          <span>Movement</span><select className={field} value={draft.action} onChange={e=>patch({action:e.target.value})}><option>Shipped</option><option>Delivered</option></select>
          <span>Product</span><select className={field} value={draft.index} onChange={e=>patch({index:Number(e.target.value)})}>
            {lines.map((p,i)=><option key={i} value={i}>{i+1}. {p.product}</option>)}</select>
          <span>Quantity</span><input required type="number" min="1" className={field} value={draft.quantity} onChange={e=>patch({quantity:Number(e.target.value)})}/>
          <span>Shipping remarks</span><textarea className={field} maxLength={1000} value={draft.remark} onChange={e=>patch({remark:e.target.value})}/>
        </>}
        {error && <p className="col-span-2 text-red-700">{error}</p>}
        <div className="col-span-2 mt-5 flex justify-end gap-2">
          <button className={button} type="button" disabled={busy} onClick={()=>setDraft(null)}>Cancel</button>
          <button className="rounded-lg bg-[#6a0dad] px-8 py-2 text-white" disabled={busy}>{busy?"Saving…":"Save"}</button>
        </div>
      </form>
    </dialog>}
  </section>;
}
