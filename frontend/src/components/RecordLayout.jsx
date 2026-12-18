import { useState, useSyncExternalStore } from "react";
import { NavLink } from "react-router-dom";
import { ArrowDownAZ, ArrowUpAZ, Search } from "lucide-react";
import { useRecord } from "./recordApi";
import "../workspace.css";

const desktop = window.matchMedia("(min-width: 1024px)");
function subscribe(callback) {
  desktop.addEventListener("change", callback);
  return () => desktop.removeEventListener("change", callback);
}

const lists = {
  "/leads": ["Leads", "leads", "name", "company"],
  "/contacts": ["Contacts", "contacts", "name", "company"],
  "/companies": ["Companies", "companies", "name", "city"],
  "/service-tickets": ["Service tickets", "tickets", "subject", "status"],
  "/sales-orders": ["Sales orders", "orders", "customer", "company"],
  "/rental-orders": ["Rental orders", "orders", "customer", "company"],
};

function RecordLinks({ path }) {
  const [title, key, primary, secondary] = lists[path];
  const { record, error, reload } = useRecord(path, key);
  const [query, setQuery] = useState("");
  const [descending, setDescending] = useState(false);
  const [limit, setLimit] = useState(50);
  const term = query.trim().toLowerCase();
  const filtered = (record || []).filter(row =>
    [row[primary], row[secondary], row._id, row.status].join(" ").toLowerCase().includes(term)
  ).sort((a, b) => (descending ? -1 : 1) * String(a[primary]).localeCompare(String(b[primary])));

  return (
    <nav aria-label={title + " directory"} className="sticky top-0 flex max-h-dvh flex-col text-xs">
      <div className="space-y-3 border-b border-purple-100 p-4">
        <div className="flex items-center justify-between">
          <NavLink className="font-semibold text-purple-800 hover:underline" to={path}>{title}</NavLink>
          <button type="button" className="cursor-pointer rounded border border-purple-200 bg-white p-1 text-purple-800"
            aria-label={descending ? "Sort names ascending" : "Sort names descending"}
            onClick={() => setDescending(!descending)}>
            {descending ? <ArrowUpAZ size={16} /> : <ArrowDownAZ size={16} />}
          </button>
        </div>
        <label className="flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-2 focus-within:border-purple-600">
          <Search size={15} className="shrink-0 text-purple-700" />
          <input type="search" className="min-w-0 flex-1 py-2 outline-none"
            aria-label={"Search " + title} placeholder="Search records"
            value={query} onChange={event => { setQuery(event.target.value); setLimit(50); }} />
        </label>
      </div>
      <div className="overflow-y-auto overscroll-contain [scrollbar-width:thin]">
        {error ? <button type="button" className="p-4 text-purple-800" onClick={reload}>Retry loading list</button>
          : !record ? <p role="status" className="p-4">Loading...</p>
          : !filtered.length && <p className="p-4">No matches</p>}
        {filtered.slice(0, limit).map(row => (
          <NavLink key={row._id} to={path + "/" + row._id}
            className={({ isActive }) => "block border-b border-gray-100 px-4 py-2.5 focus-visible:outline-offset-[-2px] " +
              (isActive ? "bg-[#f1e6ff] text-purple-900" : "bg-white hover:bg-purple-50")}>
            <span className="block truncate font-medium">{row[primary]}</span>
            <span className="mt-1 block truncate text-[11px] text-gray-500">
              {row[secondary]} &middot; {row._id.slice(-6).toUpperCase()}
            </span>
          </NavLink>
        ))}
        {filtered.length > limit && (
          <button type="button" className="w-full p-3 text-purple-800" onClick={() => setLimit(limit + 50)}>Show more</button>
        )}
      </div>
    </nav>
  );
}

export default function RecordLayout({ path, children }) {
  const wide = useSyncExternalStore(subscribe, () => desktop.matches);
  return (
    <div className="record-layout lg:grid lg:grid-cols-[210px_minmax(0,1fr)] xl:grid-cols-[230px_minmax(0,1fr)] print:block">
      {wide && <aside className="no-print border-r border-purple-100 bg-[#f5f6fa] print:hidden">
        <RecordLinks path={path} />
      </aside>}
      {children}
    </div>
  );
}
