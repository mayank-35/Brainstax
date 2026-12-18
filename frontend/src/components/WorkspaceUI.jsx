import { useState } from "react";
import { ChevronDown, ListFilter } from "lucide-react";
import "../records.css";

export function PageFooter() {
  return (
    <footer className="crm-footer no-print print:hidden">
      <span>&copy; Brainstax {new Date().getFullYear()} | All Rights Reserved</span>
      <span className="text-[#6a0dad]">Terms &amp; Conditions | Privacy Policy</span>
    </footer>
  );
}

export function FilterBar({ children, count, reset }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="record-filters" onKeyDown={event => {
      if (event.key === "Escape") {
        setOpen(false);
        event.currentTarget.querySelector("button").focus();
      }
    }}>
      <button type="button" className="record-filter-button" aria-expanded={open}
        onClick={() => setOpen(!open)}>
        <ListFilter size={17} />Filters
        {!!count && <span>{count}</span>}
      </button>
      <div className={"record-filter-fields" + (open ? " is-expanded" : "")}>
        {children}
      </div>
      <button type="button" className="text-xs text-purple-800 hover:underline" onClick={reset}>Clear filters</button>
    </div>
  );
}

export function SummaryGroup({ children, title = "Summary" }) {
  return (
    <details className="record-summary">
      <summary>{title}<ChevronDown size={14} /></summary>
      {children}
    </details>
  );
}
