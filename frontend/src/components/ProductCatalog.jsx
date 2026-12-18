import "../workspace.css";
import { useState, useRef } from "react";
import axios from "axios";
import { Package, Search, X } from "lucide-react";

const input = "border border-gray-200 rounded-lg bg-white p-2 w-full text-sm";
const button = "rounded-lg bg-[#6a0dad] px-4 py-2 text-sm text-white disabled:opacity-50";
const blank = { sku:"",name:"",hsn:"",unit:"",category:"",sellingPrice:"",rentalPrice:"",gst:18,
  active:true,description:"",images:[],bundle:[] };

export default function ProductCatalog({ api, auth, pick, rental=false }) {
  const dialog = useRef(null);
  const [products,setProducts] = useState([]);
  const [search,setSearch] = useState("");
  const [draft,setDraft] = useState(null);
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const change = patch => setDraft(prev => ({...prev,...patch}));
  async function open() {
    dialog.current.showModal();
    setError(""); setSearch(""); setDraft(null); setBusy(true); setProducts([]);
    try { setProducts((await axios.get(api,auth())).data.products); }
    catch (err) { setError(err.response?.data?.message || "Unable to load products"); }
    finally { setBusy(false); }
  }
  async function save(e) {
    e.preventDefault(); e.stopPropagation();
    if (busy) return;
    setBusy(true); setError("");
    try {
      const body = {...draft,images:draft.images.map(s=>s.trim()).filter(Boolean)};
      const {data} = draft._id ? await axios.put(api+"/"+draft._id,body,auth()) : await axios.post(api,body,auth());
      setProducts([data.product,...products.filter(p=>p._id!==data.product._id)]);
      setDraft(null); setSearch("");
    } catch (err) { setError(err.response?.data?.message || "Product could not be saved"); }
    finally { setBusy(false); }
  }
  const filtered = products.filter(p=>(!pick || p.active) &&
    [p.sku,p.name,p.category,p.hsn].join(" ").toLowerCase().includes(search.toLowerCase()));
  return <>
    <button type="button" onClick={open} className="rounded-lg border border-purple-700 px-3 py-2 text-xs text-purple-700 hover:bg-purple-50">
      {pick ? "Search catalog" : "Product Catalog"}
    </button>
    <dialog ref={dialog} onCancel={e => {if(busy)e.preventDefault();}} aria-label={pick ? "Add Product" : "Product Catalog"} className={"crm-popup product-dialog m-auto rounded-xl p-5 text-sm shadow-xl backdrop:bg-black/35 " + (pick ? "w-[399px]" : "w-[530px]")}>
      <div className="mb-3 flex items-center justify-between text-purple-700">
        <h2>{pick ? "Add Product" : "Product Catalog"}</h2>
        <button type="button" aria-label="Close catalog" disabled={busy} onClick={()=>dialog.current.close()}><X size={18}/></button>
      </div>
      {error && <p className="my-3 text-red-700" role="alert">{error}</p>}
      {!pick && draft ? <form onSubmit={save} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {[["sku","SKU"],["name","Product name"],["hsn","HSN"],["unit","Unit"],["category","Category"],["sellingPrice","Selling price"],["rentalPrice","Rental price"]].map(([key,label]) =>
          <label key={key}>{label}<input required className={input} type={key.endsWith("Price")?"number":"text"} min="0" step="0.01" value={draft[key]??""} onChange={e=>change({[key]:e.target.value})}/></label>)}
        <label>GST rate<select className={input} value={draft.gst} onChange={e=>change({gst:Number(e.target.value)})}>
          {[0,5,12,18,28,40].map(r=><option key={r} value={r}>{r}%</option>)}</select></label>
        <label className="col-span-full">Description<textarea className={input} value={draft.description||""} onChange={e=>change({description:e.target.value})}/></label>
        <label className="col-span-full">Image URLs (one HTTPS link per line)<textarea className={input} value={draft.images.join("\n")} onChange={e=>change({images:e.target.value.split("\n")})}/></label>
        <div className="col-span-full space-y-2">
          <select aria-label="Add bundle component" className={input} value="" onChange={e=>change({bundle:[...draft.bundle,{productId:e.target.value,quantity:1}]})}>
            <option value="" disabled>Add bundle component</option>
            {products.filter(p=>p.active && !p.bundle.length && p._id!==draft._id && !draft.bundle.some(b=>b.productId===p._id)).map(p=><option key={p._id} value={p._id}>{p.sku} · {p.name}</option>)}
          </select>
          {draft.bundle.map((b,i)=><div key={b.productId} className="flex items-center gap-2">
            <span className="flex-1">{products.find(p=>p._id===b.productId)?.name}</span>
            <input type="number" min="1" required aria-label="Component quantity" className="w-20 rounded border p-2" value={b.quantity} onChange={e=>change({bundle:draft.bundle.map((part,j)=>j===i?{...part,quantity:Number(e.target.value)}:part)})}/>
            <button type="button" aria-label="Remove component" onClick={()=>change({bundle:draft.bundle.filter((_,j)=>j!==i)})}><X size={16}/></button>
          </div>)}
        </div>
        <label><input type="checkbox" checked={draft.active} onChange={e=>change({active:e.target.checked})}/> Active</label>
        <button disabled={busy} className={button}>{busy?"Saving…":"Save Product"}</button>
      </form> : <>
        <div className="relative mb-2"><Search size={16} className="absolute left-3 top-3 text-purple-700"/>
          <input className={input+" pl-10"} aria-label="Search products" placeholder="Search…" value={search} onKeyDown={e=>{if(e.key==="Enter")e.preventDefault();}} onChange={e=>setSearch(e.target.value)}/></div>
        {busy ? <p className="p-4">Loading…</p> : !filtered.length && <p className="p-4">No matching products.</p>}
        {filtered.map(p=><button key={p._id} type="button" className="flex w-full items-center gap-3 border-b border-gray-200 px-1 py-2 text-xs text-left hover:bg-purple-50"
          onClick={()=>{ if (pick) {pick(p);dialog.current.close();} else setDraft(p); }}>
          {p.images[0] ? <img loading="lazy" referrerPolicy="no-referrer" src={p.images[0]} className="size-8 rounded object-contain" alt=""/> : <Package size={24}/>}
          <span className="min-w-0 flex-1 font-semibold">{p.name} {!p.active && "(Inactive)"}<small className="mt-1 block text-[11px] font-normal text-gray-500">{p.sku} · {p.unit} · GST {p.gst}%</small></span>
          ₹{rental?p.rentalPrice+" / day":p.sellingPrice}
        </button>)}
        {!pick && <button type="button" className={button+" mt-4"} onClick={()=>setDraft(blank)}>+ New Product</button>}
      </>}
    </dialog>
  </>;
}
