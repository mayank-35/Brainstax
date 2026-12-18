import { FilterBar } from "../components/WorkspaceUI";
import RecordLayout from "../components/RecordLayout";
import "../workspace.css";
import {useState} from "react";
import {Link,useParams,useOutletContext,useNavigate} from "react-router-dom";
import axios from "axios";
import {apiRoot,auth,button,input,money,useRecord} from "../components/recordApi";
import {Shell,Tabs,Collaboration,Popup} from "../components/RecordView";

const day=v=>v?.slice(0,10);
const table="w-full text-left text-xs [&_td]:p-4 [&_th]:p-4 [&_th]:text-purple-700 [&_tr]:border-b [&_tr]:border-gray-200";
function CompanyForm({company,close,reload}){
  const admin=useOutletContext()?.user?.role==="Admin";
  const navigate=useNavigate();
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [same,setSame]=useState(false);
  async function save(e){
    e.preventDefault();setBusy(true);
    const data=Object.fromEntries(new FormData(e.target));
    if(data.creditLimit==="")data.creditLimit=null;
    data.active=e.target.elements.active.checked;
    if(same)data.shippingAddress=data.billingAddress;
    try{
      const api=apiRoot+"/companies";
      if(company){
        await axios.put(api+"/"+company._id,{...data,updatedAt:company.updatedAt},auth());
        close();reload();
      }else {
        const response=await axios.post(api,data,auth());
        navigate("/companies/"+response.data.company._id);
      }
    }catch(err){setError(err.response?.data?.message||"Unable to save company");}
    finally{setBusy(false);}
  }
  return <Popup title={company?"Edit Company":"Add Company Details"} close={close} submit={save} busy={busy} error={error}>
    {[["name","Company name"],["email","Email"],["phone","Phone"],["website","Website"],["billingAddress","Billing address"],
      ["shippingAddress","Shipping address"],["city","City"],["state","State / Province"],["postalCode","Postal code"],["country","Country"],
      ["preferences","Preferences"],...(admin?[["paymentTerms","Payment terms"],["creditLimit","Credit limit"]]:[])].map(([key,label])=>
      <div key={key}>
        {key==="shippingAddress" && <label className="mb-2 block text-xs"><input type="checkbox" checked={same} onChange={e=>setSame(e.target.checked)}/> Same as billing address</label>}
        {!(key==="shippingAddress" && same) && <label className="grid grid-cols-[34%_1fr] items-center text-xs">{label}
          {key.endsWith("Address")||key==="preferences"?<textarea className={input} name={key} maxLength={1000} defaultValue={company?.[key]||""}/>:
          <input className={input} name={key} type={key==="creditLimit"?"number":key==="email"?"email":"text"} step="0.01" min="0" required={key==="name"} defaultValue={company?.[key]??""}/>}</label>}
      </div>)}
    <label className="block"><input type="checkbox" name="active" defaultChecked={company?.active??true}/> Active</label>
  </Popup>;
}

export function CustomerPicker({value,onSelect,locked=false}){
  const {record:customers,error}=useRecord("/quotations/customers","customers");
  return <label className="block text-sm">Linked customer
    <select className={input} disabled={locked||!customers} value={value||""}
      onChange={e=>onSelect(customers.find(c=>c._id===e.target.value))}>
      <option value="">{error||(!customers?"Loading customers...":"No linked customer")}</option>
      {value&&!customers?.some(c=>c._id===value) && <option value={value}>Existing customer</option>}
      {customers?.map(c=><option key={c._id} value={c._id}>{c.company} - {c.name} ({c.email})</option>)}
    </select>
  </label>;
}

export function Companies(){
  const {record:list,error}=useRecord("/companies","companies");
  const [search,setSearch]=useState("");
  const [adding,setAdding]=useState(false);
  const [city,setCity]=useState("");
  const [status,setStatus]=useState("");
  const [due,setDue]=useState("");
  const [[sort,direction],setSort]=useState(["name",1]);
  const columns={name:"Company and Contact",phone:"Phone",city:"City",paymentTerms:"Payment Terms",rentalDue:"Rental Outstanding",salesDue:"Sales Outstanding",creditLimit:"Credit Limit",owner:"Owner",createdAt:"Created",active:"Status"};
  const rows=(list||[]).filter(r=>{
    const text=[r.name,r.city,r.phone,r.email,r.owner,...r.contacts.flatMap(c=>[c.name,c.email,c.phone])].join(" ");
    return text.toLowerCase().includes(search.trim().toLowerCase()) && (!city||city===r.city)
      && (!status||status===(r.active?"Active":"Inactive")) && (!due||(due==="any"?r.salesDue+r.rentalDue:r[due])>0);
  }).sort((a,b)=>direction*(typeof a[sort]==="number"||typeof b[sort]==="number"?(a[sort]??-1)-(b[sort]??-1):
    String(a[sort]??"").localeCompare(String(b[sort]??""),"en",{numeric:true,sensitivity:"base"})));
  return <Shell><main className="crm-page space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="mr-auto text-xl font-semibold">Company / Customers</h1>
      <Link to="/contacts" className={button}>Contact Book</Link><button className={button} onClick={()=>setAdding(true)}>+ Add Company</button></div>
    <FilterBar count={[city,status,due,search].filter(Boolean).length} reset={()=>{setCity("");setDue("");setStatus("");setSearch("");}}>
      <input aria-label="Search companies" className={input} value={search} placeholder="Company, contact, email, phone or city" onChange={e=>setSearch(e.target.value)}/>
      <select className={input} aria-label="City" value={city} onChange={e=>setCity(e.target.value)}><option value="">All cities</option>
        {[...new Set(list?.map(c=>c.city).filter(Boolean))].sort().map(c=><option key={c}>{c}</option>)}</select>
      <select className={input+" extra-filter"} aria-label="Company status" value={status} onChange={e=>setStatus(e.target.value)}><option value="">All statuses</option><option>Active</option><option>Inactive</option></select>
      <select className={input} aria-label="Outstanding" value={due} onChange={e=>setDue(e.target.value)}><option value="">All balances</option><option value="any">Any outstanding</option><option value="salesDue">Sales due</option><option value="rentalDue">Rental due</option></select>
    </FilterBar>
    <div className="crm-table directory-table" role="region" tabIndex={0} aria-label="Companies">
      <table className={table}><thead><tr>{Object.entries(columns).map(([key,title])=><th key={key} aria-sort={sort===key?(direction===1?"ascending":"descending"):"none"}>
        <button className="whitespace-nowrap" onClick={()=>setSort([key,sort===key?-direction:1])}>{title} {sort===key?(direction===1?"\u2191":"\u2193"):""}</button></th>)}</tr></thead>
        <tbody>{rows.map(r=><tr key={r._id} className="hover:bg-purple-50"><td><Link className="font-semibold text-purple-700" to={"/companies/"+r._id}>{r.name}</Link>
          {r.contacts.map(c=><Link key={c._id} className="block text-gray-500 hover:underline" to={"/contacts/"+c._id}>{c.name}</Link>)}</td>
          <td>{r.phone}</td><td>{r.city}</td><td>{r.paymentTerms}</td><td>{money(r.rentalDue)}</td><td>{money(r.salesDue)}</td>
          <td>{r.creditLimit==null?"-":money(r.creditLimit)}</td><td>{r.owner}</td><td>{day(r.createdAt)}</td><td><span className={"rounded-full px-2 py-1 "+(r.active?"bg-green-50 text-green-800":"bg-gray-100")}>{r.active?"Active":"Inactive"}</span></td></tr>)}</tbody>
      </table>
      {!rows.length && <p className="p-5 text-sm">{error||(list?"No matching companies":"Loading…")}</p>}
    </div>
    {adding && <CompanyForm close={()=>setAdding(false)}/>}
  </main></Shell>;
}

function LinkContact({company,close,reload}){
  const {record:contacts,error}=useRecord("/contacts","contacts");
  const options=contacts?.filter(c=>!c.companyId);
  const [failure,setFailure]=useState("");
  const [busy,setBusy]=useState(false);
  async function submit(event){
    event.preventDefault();
    const id=new FormData(event.target).get("contact");
    setBusy(true);
    try{
      await axios.put(apiRoot+"/contacts/"+id,{companyId:company._id,linkUnassigned:true},auth());
      close();
      reload();
    }catch(err){setFailure(err.response?.data?.message||"Unable to link contact");}
    finally{setBusy(false);}
  }
  return <Popup title={"Link contact to "+company.name} action="Link" close={close} busy={busy} submit={submit} error={error||failure}>
    <label>Unassigned contact<select required className={input} name="contact">
      <option value="">{!options?"Loading...":options.length?"Choose a contact":"No unassigned contacts"}</option>
      {options?.map(c=><option key={c._id} value={c._id}>{c.name} - {c.company} ({c.email})</option>)}
    </select></label>
    <p>The company will show this contact's linked records and payment history.</p>
  </Popup>;
}

export function CustomerDetails({contact=false}){
  const { id } = useParams();
  return <RecordPage key={id} id={id} contact={contact} />;
}

function RecordPage({ id, contact }) {
  const path=contact?"/contacts":"/companies";
  const {record:r,error,reload}=useRecord(path+"/"+id,contact?"contact":"company");
  const [tab,setTab]=useState("Overview");
  const [linking,setLinking]=useState(false);
  const [edit,setEdit]=useState(false);
  if(!r)return <Shell><p className="p-6">{error||"Loading…"}</p></Shell>;
  const orders=r.orders||[],payments=r.payments||[];
  const total=orders.filter(o=>o.status!=="Cancelled").reduce((n,o)=>n+o.total,0);
  const received=payments.reduce((n,p)=>n+p.amount,0);
  return <Shell><RecordLayout path={path}><main className="crm-page p-5 text-sm">
    <div className="record-actions flex flex-wrap items-center justify-between gap-2"><Link className="text-purple-700" to={path}>← {contact?"Contact Book":"Company / Customers"}</Link>
      {contact?<Link className={button} to={"/contacts?edit="+id}>Edit Contact</Link>:<button className={button} onClick={()=>setEdit(true)}>Edit Company</button>}</div>
    <div className="record-header grid gap-5 rounded-t-xl border-b border-purple-100 bg-white p-5 md:grid-cols-3">
      <div className="space-y-1.5 break-words"><h1 className="text-xl font-semibold">{r.name}</h1>
        <p>{contact?r.designation:r.active?"Active":"Inactive"}</p><p>{r.phone}</p><p>{r.email}</p><p>{r.website}</p>
        <p>{[r.city,r.state,r.postalCode,r.country].filter(Boolean).join(", ")}</p></div>
      <div className="space-y-2 whitespace-pre-wrap break-words">{contact && <><b>{r.company}</b><p>{r.address}</p></>}
        {(!contact||r.companyId) && <><b>Billing address</b><p>{r.billingAddress||"-"}</p><b>Shipping address</b><p>{r.shippingAddress||"-"}</p></>}</div>
      <div className="customer-balance space-y-2 rounded-lg bg-[#f4ebff] p-4 text-purple-900"><p>Sales outstanding &middot; {money(r.salesDue)}</p>
        <p>Rental outstanding &middot; {money(r.rentalDue)}</p><p>Order value &middot; {money(total)}</p><p>Gross receipts &middot; {money(received)}</p></div>
    </div>
    <div className="record-body overflow-x-auto rounded-b-xl bg-white p-4">
      <Tabs names={["Overview","Leads","Quotations","Products","Order History","Payment History","Notes","Attachments","Activity"]} tab={tab} setTab={setTab}/>
      {tab==="Overview" && (contact?<div><p>{r.type} · {r.status}</p>
        {r.companyId && <Link className="text-purple-700" to={"/companies/"+r.companyId}>View company</Link>}</div>:
        <div className="grid gap-5 md:grid-cols-2">
          <div><h3 className="mb-3 font-semibold">Contacts</h3>
            {r.contacts.map(c=><p key={c._id} className="py-2"><Link className="text-purple-700" to={"/contacts/"+c._id}>{c.name}</Link> · {c.phone}<br/>{c.email} &middot; {c.designation} &middot; {c.status}</p>)}
            {!r.contacts.length && <p>No linked contacts.</p>}
            {r.active && <button className={button+" mr-3"} onClick={()=>setLinking(true)}>Link existing contact</button>}
            {r.active && <Link className="mt-3 inline-block text-purple-700" to={"/contacts?company="+id}>+ Add contact</Link>}
          </div>
          <div className="space-y-3 rounded-xl bg-purple-50 p-5"><h3 className="font-semibold">Company finance details</h3>
            <p>Payment terms · {r.paymentTerms||"—"}</p><p>Credit limit · {r.creditLimit==null?"—":money(r.creditLimit)}</p><p>Preferences · {r.preferences||"—"}</p>
          </div>
        </div>)}
      {["Leads","Quotations"].includes(tab) && <table className={table}>
        <thead><tr>{["Record","Date","Status","Value"].map(h=><th key={h}>{h}</th>)}</tr></thead>
        <tbody>{r[tab.toLowerCase()].map(row=><tr key={row.id}>
          <td><Link className="text-purple-700" to={"/"+tab.toLowerCase()+"/"+row.id}>{row.name||row.kind} &middot; {row.id.slice(-6).toUpperCase()}</Link></td>
          <td>{day(row.date)}</td><td>{row.status}</td><td>{money(row.total)}</td></tr>)}
          {!r[tab.toLowerCase()].length && <tr><td colSpan={4}>No linked records yet.</td></tr>}</tbody>
      </table>}
      {["Products","Order History","Payment History"].includes(tab) && <table className={table}>
        <thead><tr>{(tab==="Products"?["Product","Type","Quantity","Unit price"]:tab==="Order History"?["Order","Type","Date","Status","Value"]:["Receipt","Reference","Order","Date","Amount"]).map(h=><th key={h}>{h}</th>)}</tr></thead>
        <tbody>
          {tab==="Products" && r.products.map((p,i)=><tr key={i}><td>{p.product}</td><td>{p.kind}</td><td>{p.quantity}</td><td>{money(p.price)}</td></tr>)}
          {tab==="Order History" && orders.map(o=><tr key={o.id}><td><Link className="text-purple-700" to={"/"+o.kind.toLowerCase()+"-orders/"+o.id}>{o.id.slice(-6).toUpperCase()}</Link></td>
            <td>{o.kind}</td><td>{day(o.date)}</td><td>{o.status}</td><td>{money(o.total)}</td></tr>)}
          {tab==="Payment History" && payments.map((p,i)=><tr key={i}><td>{p.number}</td><td>{p.reference}</td><td><Link className="text-purple-700" to={"/"+p.kind.toLowerCase()+"-orders/"+p.orderId+"?billing"}>{p.kind} {p.orderId.slice(-6).toUpperCase()}</Link></td><td>{day(p.date)}</td><td>{money(p.amount)}</td></tr>)}
          {!(tab==="Products"?r.products:tab==="Order History"?orders:payments).length && <tr><td colSpan={5}>No linked records yet.</td></tr>}
        </tbody>
      </table>}
      <Collaboration tab={tab} setTab={setTab} record={r} api={apiRoot+path} reload={reload}/>
    </div>
    {linking && <LinkContact company={r} close={()=>setLinking(false)} reload={reload}/>}
    {edit && <CompanyForm company={r} close={()=>setEdit(false)} reload={reload}/>}
  </main></RecordLayout></Shell>;
}
