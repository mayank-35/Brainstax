import { useState, useRef } from "react";
import axios from "axios";
import { Plus, X, Paperclip } from "lucide-react";

const primary = "bg-[#6a0dad] rounded-lg text-white px-6 py-2 disabled:opacity-50";
const input = "border border-gray-200 rounded-lg p-2 w-full min-w-0";
const link = "inline-flex items-center gap-1 text-purple-700 hover:underline disabled:opacity-50";

export function QuoteNotes({ quote, api, auth, update, openFiles, peopleApi = api }) {
  const [draft, setDraft] = useState(null);
  const [people, setPeople] = useState([]);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const files = quote.attachments || [];
  const change = patch => setDraft(prev => ({ ...prev, ...patch }));
  async function start() {
    setSearch("");
    setError("");
    setBusy(true);
    setDraft({ category: "Internal", text: "", mentions: [],
      requestId: Array.from(crypto.getRandomValues(new Uint8Array(12)), x => x.toString(16).padStart(2,"0")).join("") });
    try {
      const { data } = await axios.get(peopleApi + "/assignees", auth());
      setPeople(data.users.filter(u => u.role === "Admin" || u._id === quote.createdBy));
    } catch {
      setError("Could not load mentions. You can still save a note.");
    } finally { setBusy(false); }
  }
  async function save(e) {
    e.preventDefault();
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const { data } = await axios.post(api + "/" + quote._id + "/notes", draft, auth());
      update(data);
      setDraft(null);
    } catch (err) { setError(err.response?.data?.message || "Unable to save note"); }
    finally { setBusy(false); lock.current = false; }
  }
  return <section className="overflow-x-auto py-6 text-xs">
    <table className="w-full text-left">
      <thead className="border-b border-purple-500 text-purple-700">
        <tr>{["Note","Category","Date Created","Attachments","Mentions"].map(h =>
          <th className="whitespace-nowrap p-4" key={h}>{h}</th>)}</tr>
      </thead>
      <tbody>{(quote.quoteNotes || []).map(n => {
        const file = files.find(f => f._id === n.attachmentId);
        return <tr key={n._id} className="border-b border-gray-200 odd:bg-[#faf8ff] [&>td]:p-4">
          <td className="max-w-sm whitespace-pre-wrap break-words">{n.text}</td>
          <td>{n.category} Note</td>
          <td>{new Date(n.createdAt).toLocaleDateString("en-IN")}<div className="text-gray-500">{n.authorName}</div></td>
          <td>{file ? <button className={link} onClick={openFiles}><Paperclip size={13}/>{file.name}</button> : n.attachmentId ? "Removed" : "—"}</td>
          <td>{n.mentions?.map(u => <span key={u._id} className="mr-1 bg-purple-50">@{u.name}</span>)}</td>
        </tr>;
      })}</tbody>
    </table>
    {!quote.quoteNotes?.length && <p className="p-4 text-gray-500">No notes yet.</p>}
    <button onClick={start} className={link + " m-4"}><Plus size={15}/> Add Note</button>
    {draft && <dialog ref={el => { if (el && !el.open) el.showModal(); }}
      onCancel={e => { e.preventDefault(); if (!busy) setDraft(null); }}
      className="m-auto w-[min(94vw,500px)] rounded-xl p-5 backdrop:bg-black/35">
      <form onSubmit={save} className="space-y-3">
        <h2 className="border-b border-purple-400 pb-3 text-base text-purple-700">Add Note</h2>
        <p>Visible to the record owner and company admins. No messages are sent.</p>
        <select className={input} aria-label="Category" value={draft.category} onChange={e => change({ category: e.target.value })}>
          {["Internal","Client","Operations","Finance"].map(c => <option key={c} value={c}>{c} Note</option>)}
        </select>
        <textarea required className={input} placeholder="Note" rows={4} maxLength={4000} value={draft.text} onChange={e => change({text:e.target.value})}/>
        <select className={input} aria-label="Attachment" onChange={e => change({ attachmentId:e.target.value || undefined })}>
          <option value="">Link an existing attachment</option>
          {files.map(f => <option key={f._id} value={f._id}>{f.name}</option>)}
        </select>
        <input className={input} placeholder="Search mentions…" value={search} onChange={e => setSearch(e.target.value)}/>
        <div className="max-h-28 overflow-auto">{people.filter(u => u.name.toLowerCase().includes(search.toLowerCase())).map(u => {
          const selected = draft.mentions.includes(u._id);
          return <label key={u._id} className="flex gap-2 border-b border-gray-100 p-2">
            <input type="checkbox" checked={selected} disabled={!selected && draft.mentions.length >= 10}
              onChange={() => change({ mentions: selected ? draft.mentions.filter(id => id !== u._id) : [...draft.mentions,u._id] })}/>
            @{u.name}</label>;
        })}</div>
        {error && <p role="alert" className="text-red-700">{error}</p>}
        <div className="flex justify-end gap-4"><button type="button" disabled={busy} onClick={() => setDraft(null)}>Cancel</button>
          <button disabled={busy || !draft.text.trim()} className={primary}>{busy ? "Please wait…" : "Save"}</button></div>
      </form>
    </dialog>}
  </section>;
}

export function QuoteFields({ quote, api, auth, update, editable }) {
  const [fields, setFields] = useState(null);
  const [inactive, setInactive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const patch = (index, value) => setFields(list => list.map((f,i) => i === index ? {...f,...value} : f));
  async function save(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const {data} = await axios.put(api + "/" + quote._id, {
        customFields: fields, expectedUpdatedAt: quote.updatedAt,
      }, auth());
      update({customFields:data.quotation.customFields, updatedAt:data.quotation.updatedAt, status:data.quotation.status});
      setFields(null);
    } catch (err) { setError(err.response?.data?.message || "Unable to save custom fields"); }
    finally { setBusy(false); }
  }
  return <div className="space-y-2 text-xs">
    {quote.customFields?.filter(f => f.active).map(f => <p key={f.label} className="break-words"><b>{f.label}</b> {f.value || "—"}</p>)}
    {editable && <button className={link + " no-print"} onClick={() => { setFields(quote.customFields || []); setError(""); }}>
      <Plus size={14}/> Manage Custom Fields</button>}
    {fields && <dialog className="m-auto w-[min(94vw,560px)] rounded-xl p-5 backdrop:bg-black/35"
      ref={el => { if (el && !el.open) el.showModal(); }} onCancel={e => { e.preventDefault(); if (!busy) setFields(null); }}>
      <form onSubmit={save} className="space-y-4">
        <h2 className="text-sm">Customize this quotation with custom fields</h2>
        {fields.map((f,i) => (inactive || f.active) && <fieldset key={i} className="grid grid-cols-[32%_1fr] items-center gap-2 border-b border-gray-200 pb-4 [&_input]:bg-[#f7f3fc] [&_select]:bg-[#f7f3fc]">
          <button type="button" className="flex items-center gap-1" onClick={() => patch(i,{active:!f.active})}>
            {f.active ? <X size={15}/> : <Plus size={15}/>} {f.active ? "Field" : "Restore"} {i+1}</button>
          <input className={input} placeholder="Field name" required maxLength={80} value={f.label} onChange={e => patch(i,{label:e.target.value})}/>
          <span>Type</span><select className={input} value={f.kind} onChange={e => patch(i,{kind:e.target.value,value:"",options:[]})}>
            {["Text","Number","Date","Drop-down"].map(k => <option key={k}>{k}</option>)}</select>
          {f.kind === "Drop-down" && <div className="col-start-2 space-y-2">
            {f.options.map((o,j) => <div key={j} className="flex">
              <input required className={input} maxLength={80} value={o} onChange={e => patch(i,{options:f.options.map((v,k) => j===k ? e.target.value : v), value:""})}/>
              <button type="button" aria-label="Remove option" onClick={() => patch(i,{options:f.options.filter((_,k)=>k!==j), value:""})}><X size={14}/></button>
            </div>)}
            <button type="button" disabled={f.options.length>=30} onClick={() => patch(i,{options:[...f.options,""]})}>+ New Drop-down Option</button>
          </div>}
          <span>Value</span>{f.kind === "Drop-down" ?
            <select className={input} value={f.value} onChange={e => patch(i,{value:e.target.value})}><option value="">Select</option>{f.options.map((o,j) => <option key={j}>{o}</option>)}</select> :
            <input className={input} maxLength={500} type={f.kind.toLowerCase()} step={f.kind==="Number" ? "any" : undefined} value={f.value} onChange={e => patch(i,{value:e.target.value})}/>}
        </fieldset>)}
        <button type="button" disabled={fields.length>=30} onClick={() => setFields([...fields,{label:"",kind:"Text",active:true,value:"",options:[]}])}>+ Add custom field</button>
        {error && <p role="alert" className="text-red-700">{error}</p>}
        <div className="flex items-center justify-end gap-4"><label className="mr-auto"><input type="checkbox" checked={inactive} onChange={e=>setInactive(e.target.checked)}/> Show Inactive</label>
          <button type="button" disabled={busy} onClick={() => setFields(null)}>Cancel</button>
          <button className={primary} disabled={busy}>{busy ? "Saving…" : "Save"}</button></div>
      </form>
    </dialog>}
  </div>;
}
