import {apiRoot,auth,button} from "./recordApi";
import Sidebar from "./Sidebar";
import Navbar from "./Navbar";
import QuotationAttachments from "./QuotationAttachments";
import {QuoteNotes} from "./QuoteExtras";

export function Shell({children}) {
  return <div className="flex min-h-screen bg-[#f5f6fa]"><Sidebar/><div className="min-w-0 flex-1"><Navbar/>{children}</div></div>;
}
export function Tabs({names,tab,setTab}) {
  return <div className="mx-auto mb-6 flex w-fit max-w-full overflow-auto rounded-xl border border-gray-200 text-xs">
    {names.map(n=><button key={n} onClick={()=>setTab(n)} className={"whitespace-nowrap border-b-2 px-4 py-3 "+(n===tab?"border-purple-700 text-purple-700":"border-transparent text-gray-500 hover:bg-purple-50")}>{n}</button>)}
  </div>;
}
export function Collaboration({tab,setTab,record,api,reload}) {
  if(tab==="Notes") return <QuoteNotes quote={record} api={api} peopleApi={apiRoot+"/quotations"} auth={auth} update={reload} openFiles={()=>setTab("Attachments")}/>;
  if(tab==="Attachments") return <QuotationAttachments url={api+"/"+record._id+"/attachments"} attachments={record.attachments||[]} proofIds={record.completionProofIds} getAuthConfig={auth} onChange={reload}/>;
  if(tab!=="Activity")return null;
  return <ol className="ml-6 border-l border-purple-200 pl-5">
    {[...(record.activityHistory||[])].reverse().map((a,i)=><li key={i} className="mb-5 list-disc marker:text-purple-700">{a.description}
      <p className="text-xs text-gray-500">{new Date(a.date).toLocaleString()} · {a.performedByName}</p></li>)}
    {!record.activityHistory?.length && <li>No recorded activity.</li>}
  </ol>;
}
export function Popup({title,close,submit,busy,error,children,action="Save"}) {
  return <dialog ref={el=>{if(el&&!el.open)el.showModal();}} onCancel={e=>{e.preventDefault();if(!busy)close();}}
    className="m-auto max-h-[90vh] w-[min(94vw,550px)] rounded-xl backdrop:bg-black/35">
    <h2 className="border-b border-purple-400 p-5 text-lg text-purple-700">{title}</h2>
    <form className="space-y-3 p-5 text-sm" onSubmit={submit}>
      {children}
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <div className="flex justify-end gap-3 pt-4">
        <button type="button" className={button} disabled={busy} onClick={close}>Cancel</button>
        <button className="rounded-lg bg-[#6a0dad] px-6 py-2 text-white disabled:opacity-50" disabled={busy}>{busy?"Saving…":action}</button>
      </div>
    </form>
  </dialog>;
}
