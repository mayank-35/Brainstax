import { useState, useEffect, useRef } from "react";
import {rentalDays} from "../components/useSalesPricing";
import { useParams, useNavigate, useOutletContext } from "react-router-dom";
import axios from "axios";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

import { QuoteNotes, QuoteFields } from "../components/QuoteExtras";
import QuotationAttachments from "../components/QuotationAttachments";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";

import {
  X,
  Search,
  Plus,
  Download,
  Printer,
  FileText,
  CalendarDays,
  MapPin,
  User,
  ShoppingCart,
  CheckCircle,
  ChevronDown,
  RefreshCw,
  Package,
  Activity,
  Paperclip,
  StickyNote,
  History,
  Filter,
  ArrowDown,
  Mail,
  Phone,
} from "lucide-react";

const BASE_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:5000"
)
  .replace(/\/+$/, "")
  .replace(/\/api$/, "");

const API = `${BASE_URL}/api/quotations`;

const getAuthConfig = () => ({
  headers: {
    Authorization: `Bearer ${
      sessionStorage.getItem("token") ||
      localStorage.getItem("token") ||
      ""
    }`,
  },
});

const money = (value) =>
  Number(value || 0).toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
  });

const pdfMoney = (value) =>
  "INR " +
  Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const formatDate = (value) => {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
};

const quoteNumber = (value,rental=false) =>
  value
    ? `${rental?"RQ":"QT"}-${String(value).slice(-6).toUpperCase()}`
    : "—";

const getTotal = (quotation) =>
  Number(
    quotation?.totalAmount ??
      quotation?.total ??
      0
  );

const statusColors = {
  Draft: "border-gray-300 text-gray-600 bg-gray-50",
  Sent: "border-blue-300 text-blue-700 bg-blue-50",
  Approved:
    "border-green-300 text-green-700 bg-green-50",
  Rejected:
    "border-red-300 text-red-700 bg-red-50",
  Converted:
    "border-purple-300 text-purple-700 bg-purple-50",
};

const tabs = [
  { name: "Quote Details", icon: Package },
  { name: "Activity", icon: Activity },
  { name: "Attachments", icon: Paperclip },
  { name: "Notes", icon: StickyNote },
  { name: "Revision History", icon: History },
];

function StatusBadge({ status }) {
  return (
    <span
      className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium ${
        statusColors[status] ||
        "border-gray-300 text-gray-600"
      }`}
    >
      {status || "Unknown"}
    </span>
  );
}

function InfoRow({ icon: Icon, label, value }) {
  return (
    <div className="flex items-start gap-2 text-sm">
      {Icon ? (
        <Icon
          size={14}
          className="mt-0.5 shrink-0 text-[#6a0dad]"
        />
      ) : (
        <span className="w-[14px] text-[#6a0dad]">
          #
        </span>
      )}

      <div className="min-w-0">
        <span className="text-[#667085]">
          {label}{" "}
        </span>

        <span className="font-semibold break-words text-[#434e62]">
          {value || "—"}
        </span>
      </div>
    </div>
  );
}

function QuotationActivity({ id }) {
  const [records, setRecords] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    axios.get(`${API}/${id}/activity`, {
      ...getAuthConfig(),
      signal: controller.signal,
    }).then(({ data }) => {
      if (controller.signal.aborted) return;
      if (!Array.isArray(data.activityHistory)) {
        throw new Error("Invalid activity response");
      }
      setRecords(data.activityHistory);
    }).catch((err) => {
      if (!controller.signal.aborted) {
        setError(err.response?.data?.message || "Unable to load quotation activity.");
      }
    });

    return () => controller.abort();
  }, [id]);

  if (error) return <p role="alert" className="text-sm text-red-600">{error}</p>;
  if (!records) return <p role="status" className="text-sm text-gray-500">Loading activity…</p>;
  if (!records.length) {
    return <p className="text-sm text-gray-500">No activity recorded for this quotation.</p>;
  }

  return (
    <ol className="border-l-2 border-purple-200 ml-3 pl-6 space-y-7">
      {records.map((record) => {
        const { action, description, performedBy, previousStatus, newStatus } = record;
        const date = record.date && new Date(record.date);
        const name = record.performedByName || performedBy?.name || "User unavailable";
        const role = record.performedByRole || performedBy?.role || "Role unavailable";

        return (
          <li key={record._id} className="relative text-sm break-words">
            <span className={`absolute -left-[33px] top-1 w-4 h-4 rounded-full border-4 ${
              action === "Converted" ? "bg-green-600 border-green-100" : "bg-[#6a0dad] border-purple-100"
            }`} />
            <p className="font-semibold text-gray-800">{action}</p>
            <p className="mt-1 text-gray-700">{name} ({role})</p>
            <p className="mt-1 text-xs text-gray-500">
              {date && Number.isFinite(date.getTime()) ? (
                <time dateTime={date.toISOString()}>
                  {date.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "long" })}
                </time>
              ) : "Date and time unavailable"}
            </p>
            {description && <p className="mt-2 text-gray-600">{description}</p>}
            {newStatus && (
              <p className="mt-2 text-xs font-medium text-[#6a0dad]">
                Status: {previousStatus && previousStatus !== newStatus && `${previousStatus} → `}{newStatus}
              </p>
            )}
          </li>
        );
      })}
    </ol>
  );
}

export default function QuotationDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const admin=useOutletContext()?.user?.role==="Admin";

  const quotationRef = useRef(null);
  const convertingRef = useRef(false);

  const [cancelReason, setCancelReason] = useState(null);
  async function cancelQuote() {
    if (!cancelReason?.trim() || convertingRef.current) return;
    convertingRef.current = true;
    setConverting(true);
    try {
      const {data} = await axios.post(API+"/"+id+"/cancel",{reason:cancelReason,expectedUpdatedAt:quotation.updatedAt},getAuthConfig());
      setQuotation(data.quotation);
      setQuotations(prev=>prev.map(q=>q._id===id ? data.quotation:q));
      setSuccess("Quotation cancelled");
      setActiveTab("Quote Details");
      setError("");
    } catch(err) {
      setError(err.response?.data?.message || "Could not cancel quotation");
    } finally {
      setCancelReason(null);
      setConverting(false);
      convertingRef.current = false;
    }
  }
  const [quotation, setQuotation] = useState(null);
  const [quotations, setQuotations] = useState([]);

  const [loading, setLoading] = useState(true);
  const [listLoading, setListLoading] = useState(true);
  const [converting, setConverting] = useState(false);

  const [error, setError] = useState("");
  const [listError, setListError] = useState("");
  const [success, setSuccess] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [showFilters, setShowFilters] = useState(false);
  const [sortDescending, setSortDescending] =
    useState(true);

  const [activeTab, setActiveTab] =
    useState("Quote Details");

  const [showPreviewMenu, setShowPreviewMenu] =
    useState(false);

  const [showSendMenu, setShowSendMenu] =
    useState(false);

  const [refreshKey, setRefreshKey] = useState(0);

  const [addressModal, setAddressModal] =
    useState(null);

  // Fetch selected quotation

  useEffect(() => {
    const controller = new AbortController();

    const fetchQuotation = async () => {
      try {
        setLoading(true);
        setError("");
        setSuccess("");
        setQuotation(null);
        setActiveTab("Quote Details");
        setAddressModal(null);
        setShowPreviewMenu(false);
        setShowSendMenu(false);

        const response = await axios.get(
          `${API}/${id}`,
          {
            ...getAuthConfig(),
            signal: controller.signal,
          }
        );

        if (!controller.signal.aborted) {
          setQuotation(response.data.quotation);
        }
      } catch (err) {
        if (axios.isCancel(err)) return;

        setError(
          err.response?.data?.message ||
            "Unable to load quotation details."
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    fetchQuotation();

    return () => controller.abort();
  }, [id, refreshKey]);

  // Fetch quotation navigation list

  useEffect(() => {
    const controller = new AbortController();

    const fetchQuotations = async () => {
      try {
        setListLoading(true);
        setListError("");

        const response = await axios.get(API, {
          ...getAuthConfig(),
          signal: controller.signal,
        });

        if (!controller.signal.aborted) {
          setQuotations(
            Array.isArray(response.data.quotations)
              ? response.data.quotations
              : []
          );
        }
      } catch (err) {
        if (axios.isCancel(err)) return;

        setQuotations([]);

        setListError(
          err.response?.data?.message ||
            "Unable to load quotations."
        );
      } finally {
        if (!controller.signal.aborted) {
          setListLoading(false);
        }
      }
    };

    fetchQuotations();

    return () => controller.abort();
  }, [refreshKey]);

  const rental = quotation?.quotationType==="Rental";
  const kind = rental?"Rental":"Sales";
  const days=rentalDays(quotation?.rentalStart,quotation?.rentalEnd);
  const listPath = rental?"/quotations?type=rental":"/quotations";
  const filteredQuotations = quotations
    .filter((item) => {
      const term = search.trim().toLowerCase();

      const matchesSearch = [
        quoteNumber(item._id,rental),
        item.customer,
        item.company,
        item.city,
      ].some((value) =>
        String(value || "")
          .toLowerCase()
          .includes(term)
      );

      const matchesStatus =
        statusFilter === "All" ||
        item.status === statusFilter;

      const matchesType =
        (item.quotationType || "Sales") === kind;

      return (
        matchesSearch &&
        matchesStatus &&
        matchesType
      );
    })
    .sort((a, b) => {
      const first = new Date(
        a.createdAt || a.quotationDate || 0
      ).getTime();

      const second = new Date(
        b.createdAt || b.quotationDate || 0
      ).getTime();

      return sortDescending
        ? second - first
        : first - second;
    });

  const quotationId = quoteNumber(quotation?._id,rental);

  const salesOrderObjectId =
    quotation?.rentalOrderId || quotation?.salesOrderId?._id ||
    quotation?.salesOrderId;

  const salesOrderId = salesOrderObjectId
    ? `${rental?"RO":"SO"}-${String(salesOrderObjectId)
        .slice(-6)
        .toUpperCase()}`
    : "";

  const items = Array.isArray(quotation?.items)
    ? quotation.items
    : [];

  const totalQuantity = items.reduce(
    (sum, item) =>
      sum + Number(item.quantity || 0),
    0
  );

  const expiry = quotation?.validUntil
    ? new Date(quotation.validUntil)
    : null;

  if (expiry) {
    expiry.setUTCHours(23, 59, 59, 999);
  }

  const isExpired =
    !expiry ||
    Number.isNaN(expiry.getTime()) ||
    expiry < new Date();

  const canConvert =
    quotation?.status === "Approved" &&
    ["Sales","Rental"].includes(quotation?.quotationType) &&
    items.length > 0 &&
    !salesOrderObjectId &&
    !isExpired;

  const assignedName =
    quotation?.assignedTo?.name ||
    quotation?.assignedTo?.email ||
    "Unassigned";

  // Convert quotation to sales order

  async function changeRentalStatus(status){
    if(convertingRef.current || !window.confirm("Mark rental quotation as "+status+"?"))return;
    convertingRef.current=true;
    setConverting(true);
    setSuccess("");
    setError("");
    try{
      const {data}=await axios.patch(API+"/"+id+"/status",{status,expectedUpdatedAt:quotation.updatedAt},getAuthConfig());
      setQuotation(data.quotation);
      setQuotations(rows=>rows.map(q=>q._id===id?data.quotation:q));
      setSuccess("Rental quotation marked as "+status);
    }catch(err){setError(err.response?.data?.message||"Unable to update rental quotation");}
    finally{convertingRef.current=false;setConverting(false);}
  }

  const convertToSalesOrder = async () => {
    if (
      !quotation ||
      !canConvert ||
      convertingRef.current
    ) {
      return;
    }

    const confirmed = window.confirm(
      `Convert ${quotationId} to a ${kind} Order?\n\n` +
        `Customer: ${quotation.customer}\n` +
        `Total: ${money(getTotal(quotation))}\n\n` +
        "This will create a "+kind+" Order."
    );

    if (!confirmed) return;

    convertingRef.current = true;

    try {
      setConverting(true);
      setError("");
      setSuccess("");

      const response = await axios.post(
        `${API}/${id}/convert`,
        rental?{expectedUpdatedAt:quotation.updatedAt}:{},
        getAuthConfig()
      );

      setQuotation(response.data.quotation);

      setSuccess(
        response.data.message ||
          "Quotation converted successfully."
      );

      navigate(rental?"/rental-orders/"+response.data.rentalOrder._id:"/sales-orders", {
        state: {
          message:
            "Quotation converted to "+kind+" Order successfully.",
          salesOrderId:
            response.data.salesOrder?._id,
        },
      });
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to convert quotation. Refresh before retrying."
      );
    } finally {
      convertingRef.current = false;
      setConverting(false);
    }
  };

  // Download quotation PDF

  const mergeQuote = patch => setQuotation(current => current?._id === id ? {...current, ...patch} : current);
  const editable = quotation && ["Draft", "Rejected"].includes(quotation.status);
  const edit = action => navigate(listPath, { state: { quoteId: id, action } });

  const downloadPDF = (revision = null, liveQuote = quotation) => {
    const quotation = revision ? { ...revision.current, status: "Draft" } : liveQuote;
    const items = quotation?.items || [];
    const quotationId = quoteNumber(id,rental) + (revision ? "-R" + revision.number : "");
    if (!quotation) return;

    try {
      setError("");
      setShowPreviewMenu(false);

      const doc = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4",
      });

      const pageWidth =
        doc.internal.pageSize.getWidth();

      const pageHeight =
        doc.internal.pageSize.getHeight();

      doc.setFillColor(106, 13, 173);
      doc.rect(0, 0, pageWidth, 35, "F");

      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(25);
      doc.text("Brainstax", 14, 17);

      doc.setFontSize(10);
      doc.setFont("helvetica", "normal");

      doc.text(
        "Business Management System",
        14,
        25
      );

      doc.setFontSize(19);
      doc.setFont("helvetica", "bold");

      doc.text(
        rental?"RENTAL QUOTATION":"QUOTATION",
        pageWidth - 14,
        18,
        { align: "right" }
      );

      doc.setTextColor(40, 40, 40);
      doc.setFontSize(11);

      doc.text("Quotation To", 14, 48);
      doc.text("Quotation Details", 120, 48);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);

      const customerLines = doc.splitTextToSize(
        [
          quotation.customer || "-",
          quotation.company || "-",
          `Email: ${quotation.email || "-"}`,
          `Phone: ${quotation.phone || "-"}`,
          `City: ${quotation.city || "-"}`,
        ].join("\n"),
        95
      );

      const detailLines = [
        `Quotation ID: ${quotationId}`,
        `Date: ${formatDate(
          quotation.quotationDate
        )}`,
        `Valid Until: ${formatDate(
          quotation.validUntil
        )}`,
        `Status: ${quotation.status}`,
      ];

      if(rental){
        const duration=rentalDays(quotation.rentalStart,quotation.rentalEnd);
        detailLines.push("From: "+formatDate(quotation.rentalStart),"To: "+formatDate(quotation.rentalEnd),
          "Billable days: "+duration+" (inclusive)");
      }
      if (salesOrderId && !revision) {
        detailLines.push(
          `${kind} Order: ${salesOrderId}`
        );
      }

      doc.text(customerLines, 14, 56);
      doc.text(detailLines, 120, 56);

      const tableStart = Math.max(
        88,
        56 +
          Math.max(
            customerLines.length,
            detailLines.length
          ) *
            5 +
          8
      );

      autoTable(doc, {
        startY: tableStart,

        head: [
          [
            "S.No.",
            "Product",
            "Quantity",
            rental ? "Daily rate" : "Unit Price", "Discount", "GST",
            "Amount",
          ],
        ],

        body: items.map((item, index) => [
          index + 1,
          rental?[item.product,item.sku,item.hsn?"HSN "+item.hsn:""].filter(Boolean).join("\n"):item.product,
          rental?[item.quantity,item.unit].filter(Boolean).join(" "):item.quantity,
          pdfMoney(item.price),
          item.discountType==="fixed"?pdfMoney(item.discount):(item.discount||0)+"%", (item.taxRate??quotation.gst??0)+"%",
          pdfMoney(item.lineSubtotal ?? item.quantity * item.price * (rental?rentalDays(quotation.rentalStart,quotation.rentalEnd):1)),
        ]),

        theme: "grid",

        headStyles: {
          fillColor: [106, 13, 173],
          textColor: [255, 255, 255],
          fontStyle: "bold",
        },

        styles: {
          fontSize: rental?8:9,
          cellPadding: 2,
          overflow: "linebreak",
        },

        columnStyles: {
          0: { cellWidth: 15 },
          2: { halign: "center" },
          3: { halign: "right" },
          4: { halign: "right" },
          6: { halign: "right" },
        },

        margin: {
          left: 14,
          right: 14,
          bottom: 20,
        },
      });

      let finalY =
        doc.lastAutoTable.finalY + 10;

      if (finalY + 45 > pageHeight - 20) {
        doc.addPage();
        finalY = 20;
      }

      doc.setFontSize(11);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(40, 40, 40);

      doc.text("Subtotal:", 120, finalY);

      doc.text(
        pdfMoney(quotation.subtotal),
        pageWidth - 14,
        finalY,
        { align: "right" }
      );

      doc.text(
        "GST:",
        120,
        finalY + 8
      );

      doc.text(
        pdfMoney(quotation.gstAmount),
        pageWidth - 14,
        finalY + 8,
        { align: "right" }
      );

      if (quotation.freight) {
        finalY += 8;
        doc.text(rental?"Freight ("+(quotation.freightGST??quotation.gst)+"% GST):":"Freight:",120,finalY+8);
        doc.text(pdfMoney(quotation.freight),pageWidth-14,finalY+8,{align:"right"});
      }
      doc.setFillColor(106, 13, 173);

      doc.roundedRect(
        112,
        finalY + 14,
        84,
        13,
        2,
        2,
        "F"
      );

      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold");

      doc.text(
        "Grand Total:",
        116,
        finalY + 22
      );

      doc.text(
        pdfMoney(getTotal(quotation)),
        192,
        finalY + 22,
        { align: "right" }
      );

      let notesY = finalY + 42;

      if (notesY + 15 > pageHeight - 20) {
        doc.addPage();
        notesY = 20;
      }

      doc.setTextColor(40, 40, 40);
      doc.setFontSize(11);
      doc.setFont("helvetica", "bold");

      doc.text(
        "Terms and Conditions",
        14,
        notesY
      );

      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);

      const notes = doc.splitTextToSize(
        quotation.notes ||
          "No additional terms specified.",
        pageWidth - 28
      );

      let lineY = notesY + 8;

      notes.forEach((line) => {
        if (lineY > pageHeight - 22) {
          doc.addPage();
          lineY = 20;
        }

        doc.text(line, 14, lineY);
        lineY += 5;
      });

      const totalPages =
        doc.getNumberOfPages();

      for (
        let page = 1;
        page <= totalPages;
        page++
      ) {
        doc.setPage(page);
        doc.setDrawColor(200, 200, 200);

        doc.line(
          14,
          pageHeight - 16,
          pageWidth - 14,
          pageHeight - 16
        );

        doc.setTextColor(120, 120, 120);
        doc.setFontSize(9);

        doc.text(
          "Generated by Brainstax",
          14,
          pageHeight - 10
        );

        doc.text(
          `Page ${page} of ${totalPages}`,
          pageWidth - 14,
          pageHeight - 10,
          { align: "right" }
        );
      }

      doc.save(`${quotationId}.pdf`);
    } catch (err) {
      console.error(err);

      setError(
        "Unable to generate quotation PDF."
      );
    }
  };

  const printQuotation = () => {
    if (!quotationRef.current) return;

    setActiveTab("Quote Details");
    setShowPreviewMenu(false);

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        window.print();
      });
    });
  };

  // Open customer email draft

  const emailDraft = () => {
    if (!quotation?.email) return;

    const subject = encodeURIComponent(
      `${kind} Quotation ${quotationId}`
    );

    const body = encodeURIComponent(
      `Dear ${quotation.customer || "Customer"},\n\n` +
        `Please find the details of your quotation.\n\n` +
        `Quotation: ${quotationId}\n` +
        (rental?`Rental: ${formatDate(quotation.rentalStart)} to ${formatDate(quotation.rentalEnd)} (${days} billable days)\n`:"") +
        `Total: ${money(getTotal(quotation))}\n` +
        `Valid Until: ${formatDate(
          quotation.validUntil
        )}\n\n` +
        `Regards,\nBrainstax`
    );

    return (
      `mailto:${encodeURIComponent(
        quotation.email
      )}?subject=${subject}&body=${body}`);
  };

  const openEmailDraft=()=>{
    const url=emailDraft();
    if(url){setShowSendMenu(false);window.location.assign(url);}
  };

  const openWhatsAppDraft = () => {
    const phone = String(
      quotation?.phone || ""
    ).replace(/\D/g, "");

    if (phone.length < 11 || phone.length > 15) {
      setError(
        "A phone number with country code is required for WhatsApp."
      );
      return;
    }

    const message = encodeURIComponent(
      `Hello ${quotation.customer || "Customer"},\n\n` +
        `Quotation: ${quotationId}\n` +
        `Total: ${money(getTotal(quotation))}\n` +
        `Valid Until: ${formatDate(
          quotation.validUntil
        )}\n\nBrainstax`
    );

    setShowSendMenu(false);

    window.open(
      `https://wa.me/${phone}?text=${message}`,
      "_blank",
      "noopener,noreferrer"
    );
    return true;
  };

  const buttonClass =
    "inline-flex items-center justify-center gap-2 rounded-lg border border-[#6a0dad] px-3 py-2 text-xs font-medium text-[#6a0dad] hover:bg-purple-50 disabled:opacity-40 disabled:cursor-not-allowed";

  return (
    <div className="flex min-h-screen bg-[#f5f6fa]">

      <style>{`
        @media print {
          @page {
            size: A4;
            margin: 12mm;
          }

          body * {
            visibility: hidden;
          }

          #quotation-print,
          #quotation-print * {
            visibility: visible;
          }

          #quotation-print {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            margin: 0 !important;
            padding: 0 !important;
            border: none !important;
            box-shadow: none !important;
          }

          .no-print {
            display: none !important;
          }

          #quotation-print tr {
            break-inside: avoid;
          }

          #quotation-print thead {
            display: table-header-group;
          }

          * {
            print-color-adjust: exact;
            -webkit-print-color-adjust: exact;
          }
        }
      `}</style>

      <div className="no-print">
        <Sidebar />
      </div>

      <div className="flex-1 min-w-0">

        <div className="no-print">
          <Navbar />
        </div>

        <div className="flex flex-col lg:flex-row min-h-[calc(100vh-80px)]">

          {/* LEFT QUOTATION LIST */}

          <aside className="no-print w-full lg:w-[242px] shrink-0 bg-[#f2f3f8] border-r border-purple-200">

            <div className="p-4">

              <div className="flex items-center justify-between mb-5">

                <h2 className="text-sm font-semibold text-gray-800">
                  {kind} Quote
                </h2>

                <button
                  title="Open quotation listing"
                  disabled={converting}
                  onClick={() =>
                    navigate(listPath)
                  }
                  className="p-1.5 rounded border border-[#6a0dad] text-[#6a0dad] hover:bg-purple-100"
                >
                  <Plus size={17} />
                </button>

              </div>

              <div className="flex items-center gap-2 border border-gray-200 bg-white rounded-lg px-3 py-2">

                <Search
                  size={15}
                  className="text-[#6a0dad]"
                />

                <input
                  type="text"
                  value={search}
                  onChange={(e) =>
                    setSearch(e.target.value)
                  }
                  placeholder="Search quotation"
                  className="w-full min-w-0 outline-none text-xs bg-transparent"
                />

              </div>

              <div className="flex items-center justify-between mt-4">

                <button
                  onClick={() =>
                    setShowFilters(!showFilters)
                  }
                  className="flex items-center gap-2 text-sm text-gray-600"
                >
                  <Filter size={15} />
                  Filters
                </button>

                <button
                  title="Refresh quotations"
                  disabled={converting}
                  onClick={() =>
                    setRefreshKey((prev) => prev + 1)
                  }
                  className="text-[#6a0dad] p-1"
                >
                  <RefreshCw size={15} />
                </button>

              </div>

              {showFilters && (
                <select
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value)
                  }
                  className="w-full mt-3 p-2 text-xs bg-white border rounded-lg outline-none"
                >
                  <option value="All">
                    All Status
                  </option>
                  <option value="Draft">
                    Draft
                  </option>
                  <option value="Sent">
                    Sent
                  </option>
                  <option value="Approved">
                    Approved
                  </option>
                  <option value="Rejected">
                    Rejected
                  </option>
                  <option value="Converted">
                    Converted
                  </option>
                  <option value="Cancelled">Cancelled</option>
                </select>
              )}

            </div>

            <button
              onClick={() =>
                setSortDescending(!sortDescending)
              }
              className="flex w-full items-center gap-2 px-5 py-3 bg-white border-y border-purple-200 text-xs font-semibold text-[#6a0dad]"
            >
              Quote Number

              <ArrowDown
                size={14}
                className={
                  sortDescending
                    ? ""
                    : "rotate-180"
                }
              />
            </button>

            <div className="max-h-[65vh] overflow-y-auto">

              {listLoading && (
                <p className="p-5 text-xs text-gray-500">
                  Loading quotations...
                </p>
              )}

              {listError && (
                <p className="p-4 text-xs text-red-600">
                  {listError}
                </p>
              )}

              {!listLoading &&
                !listError &&
                filteredQuotations.length === 0 && (
                  <p className="p-5 text-xs text-gray-500">
                    No quotations found.
                  </p>
                )}

              {filteredQuotations.map((item) => (
                <button
                  key={item._id}
                  disabled={converting}
                  onClick={() =>
                    navigate(
                      `/quotations/${item._id}`
                    )
                  }
                  className={`w-full text-left px-5 py-3 border-b border-gray-200 border-l-[3px] transition-colors ${
                    String(item._id) === String(id)
                      ? "bg-[#f0e7fc] border-l-[#6a0dad]"
                      : "bg-white border-l-transparent hover:bg-purple-50"
                  }`}
                >

                  <p className="text-xs font-semibold text-gray-800">
                    {quoteNumber(item._id,rental)}
                  </p>

                  <p className="text-[11px] text-gray-600 mt-1 truncate">
                    {item.company ||
                      item.customer ||
                      "—"}
                  </p>

                  <div className="mt-1">
                    <StatusBadge
                      status={item.status}
                    />
                  </div>

                </button>
              ))}

            </div>

          </aside>

          {/* RIGHT DETAILS PANEL */}

          <main className="flex-1 min-w-0 bg-white">

            {/* TOP ACTION BAR */}

            <div className="no-print flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-gray-200 bg-[#fcfaff]">

              <button
                title="Close quotation"
                disabled={converting}
                onClick={() =>
                  navigate(listPath)
                }
                className="p-1.5 border border-gray-300 rounded-full text-gray-500 hover:bg-gray-100"
              >
                <X size={17} />
              </button>

              <div className="flex flex-wrap items-center gap-3">

                <button
                  disabled={!editable}
                  onClick={() => edit("revise")}
                  className="flex items-center gap-1.5 text-xs hover:text-purple-700 disabled:opacity-40"
                >
                  <RefreshCw size={13} />
                  Revise Quote
                </button>

                {rental && quotation.status==="Draft" &&
                  <button className={buttonClass} disabled={converting||isExpired} onClick={()=>changeRentalStatus("Sent")}>Mark as sent</button>}
                {rental && admin && quotation.status==="Sent" && <>
                  <button className={buttonClass} disabled={converting||isExpired} onClick={()=>changeRentalStatus("Approved")}>Approve</button>
                  <button className={buttonClass} disabled={converting} onClick={()=>changeRentalStatus("Rejected")}>Reject</button>
                </>}
                {quotation && !["Converted","Cancelled"].includes(quotation.status) &&
                  <button disabled={converting} onClick={()=>setCancelReason("")} className="flex items-center gap-1 text-xs text-red-600">
                    <X size={13}/> Cancel Quote
                  </button>}
                {cancelReason !== null && <dialog className="m-auto w-[min(94vw,574px)] rounded-xl backdrop:bg-black/30"
                  ref={el=>{if(el && !el.open)el.showModal();}} onCancel={e=>{e.preventDefault();if(!converting)setCancelReason(null);}}>
                  <h2 className="border-b border-purple-400 p-5 text-lg text-purple-700">Cancel Quote</h2>
                  <div className="p-5">
                    <label className="text-xs font-semibold">Reason for quotation cancellation
                      <textarea className="mt-2 w-full rounded-lg border border-gray-200 p-3" rows={4} maxLength={1000} value={cancelReason} onChange={e=>setCancelReason(e.target.value)}/>
                    </label>
                    <div className="mt-8 flex justify-end gap-3">
                      <button className={buttonClass} disabled={converting} onClick={()=>setCancelReason(null)}>Close</button>
                      <button className="rounded-lg bg-[#6a0dad] px-5 text-sm text-white disabled:opacity-50" disabled={!cancelReason.trim() || converting} onClick={cancelQuote}>Confirm Cancellation</button>
                    </div>
                  </div>
                </dialog>}

                {/* PREVIEW DROPDOWN */}

                <div className="relative">

                  <button
                    disabled={!quotation || converting}
                    onClick={() => {
                      setShowPreviewMenu(
                        !showPreviewMenu
                      );
                      setShowSendMenu(false);
                    }}
                    className="flex items-center gap-1.5 text-xs text-gray-600 disabled:opacity-40"
                  >
                    <FileText size={14} />
                    Preview Quote
                    <ChevronDown size={13} />
                  </button>

                  {showPreviewMenu && (
                    <div className="absolute right-0 top-full mt-3 z-30 w-44 bg-white border border-gray-200 rounded-lg shadow-lg">

                      <button
                        onClick={() => downloadPDF()}
                        className="flex items-center gap-2 w-full p-3 text-left text-xs hover:bg-purple-50"
                      >
                        <Download size={14} />
                        Download PDF
                      </button>

                      <button
                        onClick={printQuotation}
                        className="flex items-center gap-2 w-full p-3 text-left text-xs hover:bg-purple-50"
                      >
                        <Printer size={14} />
                        Print Quotation
                      </button>

                    </div>
                  )}

                </div>

                {/* SEND TO CUSTOMER */}

                <div className="relative">

                  <button
                    disabled={!quotation || converting}
                    onClick={() => {
                      setShowSendMenu(!showSendMenu);
                      setShowPreviewMenu(false);
                    }}
                    className={buttonClass}
                  >
                    Send to Customer
                    <ChevronDown size={13} />
                  </button>

                  {showSendMenu && (
                    <div className="absolute right-0 top-full mt-2 z-30 w-48 bg-white border rounded-lg shadow-lg">

                      <a
                        aria-disabled={!quotation?.email}
                        href={emailDraft()}
                        onClick={()=>setShowSendMenu(false)}
                        className="flex items-center gap-2 w-full p-3 text-left text-xs hover:bg-purple-50 disabled:opacity-40"
                      >
                        <Mail size={14} />
                        Open Email Draft
                      </a>

                      <button
                        disabled={!quotation?.phone}
                        onClick={openWhatsAppDraft}
                        className="flex items-center gap-2 w-full p-3 text-left text-xs hover:bg-purple-50 disabled:opacity-40"
                      >
                        <Phone size={14} />
                        Open WhatsApp Draft
                      </button>

                      <button
                        disabled={!quotation?.phone || !quotation?.email}
                        onClick={() => { if (openWhatsAppDraft()) openEmailDraft(); }}
                        className="w-full rounded-b-lg p-3 text-left text-xs hover:bg-purple-50 disabled:opacity-40"
                      >
                        Open Both Drafts
                      </button>

                    </div>
                  )}

                </div>

                {quotation?.status !==
                  "Converted" && (
                  <button
                    onClick={convertToSalesOrder}
                    disabled={
                      !canConvert ||
                      converting ||
                      loading
                    }
                    className={buttonClass}
                  >
                    {converting
                      ? "Working..."
                      : "Convert to "+kind+" Order"}
                  </button>
                )}

                {quotation?.status ===
                  "Converted" && (
                  <button
                    onClick={() =>
                      navigate(
                        salesOrderObjectId
                          ? (rental?"/rental-orders/":"/sales-orders/")+salesOrderObjectId
                          : rental?"/rental-orders":"/sales-orders"
                      )
                    }
                    className={buttonClass}
                  >
                    <ShoppingCart size={14} />
                    View {kind} Order
                  </button>
                )}

                <button
                  disabled={!editable}
                  onClick={() => edit("edit")}
                  className="bg-[#6a0dad] text-white px-5 py-2 rounded-lg text-xs disabled:opacity-40"
                >
                  Edit Quote
                </button>

              </div>

            </div>

            {/* LOADING AND MESSAGES */}

            {loading && (
              <div className="p-16 text-center text-gray-500 text-sm">
                Loading quotation details...
              </div>
            )}

            {error && (
              <div className="no-print m-4 p-3 text-sm bg-red-50 border border-red-200 text-red-700 rounded-lg">
                {error}
              </div>
            )}

            {success && (
              <div className="no-print m-4 p-3 text-sm bg-green-50 border border-green-200 text-green-700 rounded-lg">
                {success}
              </div>
            )}

            {!loading && !quotation && (
              <div className="p-12 text-center">

                <p className="text-gray-500 text-sm mb-4">
                  Quotation details are unavailable.
                </p>

                <button
                  onClick={() =>
                    setRefreshKey((prev) => prev + 1)
                  }
                  className={buttonClass}
                >
                  <RefreshCw size={14} />
                  Retry
                </button>

              </div>
            )}

            {!loading && quotation && (
              <>

                {quotation.cancellationReason && <p className="m-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">Cancelled · {quotation.cancellationReason}</p>}

                {quotation.status === "Approved" &&
                  isExpired && (
                    <div className="no-print m-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
                      This quotation has expired and
                      cannot be converted.
                    </div>
                  )}

                {quotation.status ===
                  "Converted" && (
                  <div className="no-print m-4 p-3 bg-green-50 border border-green-200 rounded-lg flex items-center gap-3 text-green-700">

                    <CheckCircle size={20} />

                    <div>
                      <p className="text-sm font-semibold">
                        Converted to {kind} Order
                      </p>

                      <p className="text-xs mt-1">
                        {salesOrderId || "—"} ·{" "}
                        {formatDate(
                          quotation.convertedAt
                        )}
                      </p>
                    </div>

                  </div>
                )}

                <div
                  id="quotation-print"
                  ref={quotationRef}
                >

                  {/* QUOTATION INFORMATION */}

                  <section className="bg-gradient-to-r from-[#f8f3ff] to-[#fdfcfe] px-5 lg:px-8 py-6">

                    <div className="grid grid-cols-1 xl:grid-cols-[240px_minmax(0,1fr)_220px] gap-6">

                      {/* LEFT INFORMATION */}

                      <div className="space-y-3">

                        <StatusBadge
                          status={quotation.status}
                        />

                        <h1 className="text-2xl font-semibold text-[#6a0dad]">
                          {quotationId}
                        </h1>

                        <InfoRow
                          label="Quote Entity"
                          value={quotation.entity}
                        />

                        <InfoRow
                          icon={CalendarDays}
                          label="Date Created"
                          value={formatDate(
                            quotation.quotationDate ||
                              quotation.createdAt
                          )}
                        />

                        <InfoRow
                          icon={CalendarDays}
                          label="Follow Up Date"
                          value={formatDate(
                            quotation.followUpDate
                          )}
                        />

                        <InfoRow
                          icon={CalendarDays}
                          label="Closing Date"
                          value={formatDate(
                            quotation.closingDate
                          )}
                        />
                          {rental && <>
                            <InfoRow label="Rental From" value={formatDate(quotation.rentalStart)}/>
                            <InfoRow label="Rental To" value={formatDate(quotation.rentalEnd)}/>
                            <InfoRow label="Tenure" value={days+" billable day"+(days===1?"":"s")}/>
                          </>}

                        <InfoRow
                          icon={CalendarDays}
                          label="Expiry"
                          value={formatDate(
                            quotation.validUntil
                          )}
                        />

                        <InfoRow
                          icon={MapPin}
                          label="Fulfill From"
                          value={
                            quotation.fulfillFrom
                          }
                        />

                        <InfoRow
                          label="Quote Status"
                          value={quotation.status}
                        />

                        <InfoRow
                          label="City"
                          value={quotation.city}
                        />

                        <div className="flex items-center gap-3 pt-2">

                          <div className="w-9 h-9 rounded-full bg-purple-200 flex items-center justify-center text-[#6a0dad]">
                            <User size={19} />
                          </div>

                          <div>
                            <p className="text-[11px] text-gray-500">
                              Assigned To
                            </p>

                            <p className="text-xs font-semibold text-gray-700">
                              {assignedName}
                            </p>
                          </div>

                        </div>

                        <InfoRow
                          label="PO #"
                          value={quotation.poNumber}
                        />

                        <InfoRow
                          label="Subject"
                          value={
                            quotation.subject ||
                            items[0]?.product
                          }
                        />

                      </div>

                      {/* CUSTOMER INFORMATION */}

                      <div className="min-w-0">

                        <h2 className="text-lg font-semibold text-[#1d222b] mb-5">
                          {quotation.company ||
                            quotation.customer ||
                            "Customer"}
                        </h2>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">

                          {/* BILLING ADDRESS */}

                          <div className="flex items-start gap-2">

                            <MapPin
                              size={15}
                              className="text-[#6a0dad] shrink-0"
                            />

                            <div className="min-w-0">

                              <h3 className="text-xs font-semibold text-gray-700">
                                Billing Address
                              </h3>

                              <p className="text-xs text-gray-500 leading-5 whitespace-pre-wrap break-words mt-1">
                                {quotation.billingAddress ||
                                  "Not provided"}
                              </p>

                              <button
                                onClick={() =>
                                  setAddressModal({
                                    title:
                                      "Billing Address",
                                    value:
                                      quotation.billingAddress ||
                                      "Not provided",
                                  })
                                }
                                className="no-print text-[11px] text-[#6a0dad] underline mt-1"
                              >
                                View Details
                              </button>

                            </div>

                          </div>

                          {/* SHIPPING ADDRESS */}

                          <div className="flex items-start gap-2">

                            <MapPin
                              size={15}
                              className="text-[#6a0dad] shrink-0"
                            />

                            <div className="min-w-0">

                              <h3 className="text-xs font-semibold text-gray-700">
                                Shipping Address
                              </h3>

                              <p className="text-xs text-gray-500 leading-5 whitespace-pre-wrap break-words mt-1">
                                {quotation.shippingAddress ||
                                  "Not provided"}
                              </p>

                              <button
                                onClick={() =>
                                  setAddressModal({
                                    title:
                                      "Shipping Address",
                                    value:
                                      quotation.shippingAddress ||
                                      "Not provided",
                                  })
                                }
                                className="no-print text-[11px] text-[#6a0dad] underline mt-1"
                              >
                                View Details
                              </button>

                              <p className="mt-2 text-[11px] text-gray-500">
                                {quotation.billingAddress &&
                                quotation.billingAddress ===
                                  quotation.shippingAddress
                                  ? "Same as Billing Address"
                                  : ""}
                              </p>

                            </div>

                          </div>

                          {/* CONTACT */}

                          <div className="flex items-start gap-2">

                            <User
                              size={15}
                              className="text-[#6a0dad] shrink-0"
                            />

                            <div className="min-w-0">

                              <h3 className="text-xs font-semibold text-gray-700">
                                Contact
                              </h3>

                              <div className="text-xs text-gray-500 leading-5 mt-1 break-words">

                                <p>
                                  {quotation.customerId?<button className="text-purple-700" onClick={()=>navigate("/contacts/"+(quotation.customerId._id||quotation.customerId))}>{quotation.customer}</button>:quotation.customer ||
                                    "—"}
                                </p>

                                <p>
                                  {quotation.phone ||
                                    "—"}
                                </p>

                                <p>
                                  {quotation.email ||
                                    "—"}
                                </p>

                                <p>
                                  {quotation.company ||
                                    "—"}
                                </p>

                              </div>

                              <button
                                onClick={() =>
                                  setAddressModal({
                                    title:
                                      "Contact Details",
                                    value: [
                                      quotation.customer,
                                      quotation.company,
                                      quotation.email,
                                      quotation.phone,
                                      quotation.city,
                                    ]
                                      .filter(Boolean)
                                      .join("\n"),
                                  })
                                }
                                className="no-print text-[11px] text-[#6a0dad] underline mt-1"
                              >
                                View Details
                              </button>

                            </div>

                          </div>

                        </div>

                        {/* PROJECT AND REMARKS */}

                        <div className="border-t border-gray-200 mt-6 pt-5 space-y-5">

                          <div className="grid grid-cols-[100px_minmax(0,1fr)] gap-3">

                            <span className="text-sm font-semibold text-gray-800">
                              Project
                            </span>

                            <span className="text-sm text-gray-600 break-words">
                              {quotation.project ||
                                "No project assigned"}
                            </span>

                          </div>

                          <div className="grid grid-cols-[100px_minmax(0,1fr)] gap-3">

                            <span className="text-sm font-semibold text-gray-800">
                              Order Remark
                            </span>

                            <span className="text-sm text-gray-600 whitespace-pre-wrap break-words">
                              {quotation.orderRemark ||
                                "—"}
                            </span>

                          </div>

                          <QuoteFields key={quotation._id} quote={quotation} api={API} auth={getAuthConfig} update={mergeQuote} editable={editable}/>

                        </div>

                      </div>

                      {/* QUOTATION VALUE */}

                      <div className="xl:border-l border-gray-200 xl:pl-5">

                        <h3 className="text-xs font-semibold text-gray-800 mb-3">
                          {kind} Quotation Value
                        </h3>

                        <span className="inline-block rounded-full border border-purple-300 bg-white text-[#6a0dad] text-sm font-semibold px-3 py-1">
                          {money(
                            getTotal(quotation)
                          )}
                        </span>

                        <div className="mt-4 space-y-3">

                          <InfoRow
                            label="GST Number"
                            value={
                              quotation.gstNumber
                            }
                          />

                          <InfoRow
                            label="PAN Number"
                            value={
                              quotation.panNumber
                            }
                          />

                        </div>

                      </div>

                    </div>

                  </section>

                  {/* DETAILS TABS */}

                  <div className="no-print flex justify-center px-4 py-5 border-b border-gray-100">

                    <div className="flex flex-wrap items-center justify-center border border-gray-200 rounded-xl bg-white overflow-hidden">

                      {tabs.map((tab) => {
                        const Icon = tab.icon;

                        return (
                          <button
                            key={tab.name}
                            onClick={() =>
                              setActiveTab(tab.name)
                            }
                            className={`flex items-center gap-1.5 px-4 py-3 text-xs border-b-[3px] transition-colors ${
                              activeTab === tab.name
                                ? "border-[#6a0dad] text-[#6a0dad] font-semibold"
                                : "border-transparent text-gray-500 hover:text-[#6a0dad]"
                            }`}
                          >
                            <Icon size={14} />
                            {tab.name}
                            {tab.name === "Attachments" && (
                              <span className="rounded-full bg-purple-100 px-2 text-[#6a0dad]">
                                {quotation.attachments?.length ?? 0}
                              </span>
                            )}
                          </button>
                        );
                      })}

                    </div>

                  </div>

                  {/* QUOTE DETAILS TAB */}

                  {activeTab ===
                    "Quote Details" && (
                    <section className="pb-8">

                      <div className="overflow-x-auto">

                        <table className="w-full min-w-[760px] text-xs">

                          <thead className="text-[#6a0dad] border-b border-purple-300">

                            <tr>
                              <th className="px-6 py-4 text-left font-semibold">
                                SKU & Product Name
                              </th>

                              <th className="px-4 py-4 text-left font-semibold">
                                HSN
                              </th>

                              <th className="px-4 py-4 text-center font-semibold">
                                Quantity
                              </th>

                              <th className="px-4 py-4 text-center font-semibold">
                                Unit
                              </th>

                              <th className="px-4 py-4 text-right font-semibold">
                                {rental?"Daily rate":"Unit Price"}
                              </th>

                              <th className="px-4 py-4 text-center font-semibold">
                                Discount
                              </th>
                              {rental && <th className="px-4 py-4 text-right font-semibold">GST</th>}

                              <th className="px-6 py-4 text-right font-semibold">
                                Subtotal
                              </th>
                            </tr>

                          </thead>

                          <tbody>

                            {items.map(
                              (item, index) => (
                                <tr
                                  key={
                                    item._id ||
                                    index
                                  }
                                  className="border-b border-gray-200 hover:bg-gray-50"
                                >

                                  <td className="px-6 py-4">

                                    <div className="flex items-center gap-3">

                                      <div className="w-9 h-9 shrink-0 bg-purple-50 rounded-md flex items-center justify-center text-[#6a0dad]">
                                        <Package
                                          size={17}
                                        />
                                      </div>

                                      <div>

                                        <p className="font-semibold text-gray-800">
                                          {item.product}
                                        </p>

                                        {item.sku && (
                                          <p className="text-[10px] text-gray-500 mt-1">
                                            {item.sku}
                                          </p>
                                        )}

                                      </div>

                                    </div>

                                  </td>

                                  <td className="px-4 py-4 text-gray-600">
                                    {item.hsn || "—"}
                                  </td>

                                  <td className="px-4 py-4 text-center">

                                    <span className="inline-block bg-purple-50 rounded px-5 py-1.5 font-medium">
                                      {item.quantity}
                                    </span>

                                  </td>

                                  <td className="px-4 py-4 text-center text-gray-600">
                                    {item.unit || "—"}
                                  </td>

                                  <td className="px-4 py-4 text-right">
                                    {money(item.price)}
                                  </td>

                                  <td className="px-4 py-4 text-center text-gray-600">
                                    {item.discountType==="fixed" ? money(item.discount) : (item.discount || 0)+"%"}
                                  </td>

                                  {rental && <td className="px-4 py-4 text-right">{item.taxRate??quotation.gst}%</td>}
                                  <td className="px-6 py-4 text-right text-[#6a0dad] font-semibold">
                                    {money(item.lineSubtotal ?? item.quantity * item.price * (rental?days:1))}
                                  </td>

                                </tr>
                              )
                            )}

                            {items.length === 0 && (
                              <tr>
                                <td
                                  colSpan={rental?8:7}
                                  className="p-8 text-center text-gray-500"
                                >
                                  No products found.
                                </td>
                              </tr>
                            )}

                          </tbody>

                          <tfoot className="bg-[#f1e7fc] border-y border-purple-300">

                            <tr>

                              <td
                                colSpan={2}
                                className="px-6 py-4 text-right font-semibold"
                              >
                                Subtotal
                              </td>

                              <td className="px-4 py-4 text-center font-semibold">
                                {totalQuantity}
                              </td>

                              <td colSpan={rental?4:3} />

                              <td className="px-6 py-4 text-right font-bold text-[#6a0dad]">
                                {money(
                                  quotation.subtotal
                                )}
                              </td>

                            </tr>

                          </tfoot>

                        </table>

                      </div>

                      {/* TOTAL SUMMARY */}

                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 px-6 lg:px-8 py-8">

                        <div className="no-print">

                          <button
                            disabled={!editable || items.length >= 100}
                            onClick={() => edit("product")}
                            className="w-full flex items-center justify-center gap-2 border border-purple-300 rounded-lg py-2.5 text-sm text-purple-700 hover:bg-purple-50 disabled:opacity-40"
                          >
                            <Plus size={17} />
                            Add Products
                          </button>

                        </div>

                        <div className="space-y-4 text-sm">

                          <div className="flex items-center justify-between gap-3">

                            <span className="text-gray-600">
                              Subtotal
                            </span>

                            <span className="font-semibold">
                              {money(
                                quotation.subtotal
                              )}
                            </span>

                          </div>

                          <div className="flex items-center justify-between gap-3">

                            <span className="text-gray-600">
                              Freight ({quotation.freightMode || "One way"}){rental && <small className="block">GST rate {quotation.freightGST??quotation.gst}%</small>}
                            </span>

                            <span className="text-gray-400">
                              {money(quotation.freight)}
                            </span>

                          </div>

                          <div className="flex items-center justify-between gap-3">

                            <span className="text-gray-600">
                              GST
                            </span>

                            <span className="font-semibold">
                              {money(
                                quotation.gstAmount
                              )}
                            </span>

                          </div>

                          <div className="flex items-center justify-between gap-3 border-y border-gray-300 py-4">

                            <span className="font-semibold">
                              Total
                            </span>

                            <span className="font-bold text-[#6a0dad] text-lg">
                              {money(
                                getTotal(quotation)
                              )}
                            </span>

                          </div>

                        </div>

                      </div>

                      {/* TERMS AND CONDITIONS */}

                      <div className="px-6 lg:px-8 pt-5 pb-12">

                        <h3 className="font-semibold text-sm text-gray-800 mb-3">
                          Terms & Conditions
                        </h3>

                        <p className="text-sm text-gray-600 leading-6 whitespace-pre-wrap break-words">
                          {quotation.notes ||
                            "No additional terms specified."}
                        </p>

                      </div>

                    </section>
                  )}

                  {/* ACTIVITY TAB */}

                  {activeTab === "Activity" && (
                    <section className="p-6 lg:p-8">

                      <h2 className="font-semibold text-gray-800 mb-6">
                        Quotation Activity
                      </h2>

                      <QuotationActivity key={quotation._id} id={quotation._id} />
                    </section>
                  )}

                  {/* ATTACHMENTS TAB */}

                  {activeTab === "Attachments" && (
                    <QuotationAttachments
                      key={quotation._id}
                      url={`${API}/${quotation._id}/attachments`}
                      attachments={quotation.attachments || []}
                      getAuthConfig={getAuthConfig}
                      onChange={(attachments, updatedAt) => mergeQuote({ attachments, updatedAt })}
                    />
                  )}

                  {/* NOTES TAB */}

                  {activeTab === "Notes" && (
                    <QuoteNotes key={quotation._id} quote={quotation} api={API} auth={getAuthConfig}
                      update={mergeQuote} openFiles={() => setActiveTab("Attachments")}/>
                  )}

                  {/* REVISION HISTORY TAB */}

                  {activeTab ===
                    "Revision History" && (
                    <div className="overflow-x-auto py-7">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-purple-500 text-[#7800c4]">
                          <tr>{["Revision No.", "Date of Revision", "Time of Revision", "Revised by", "Previous Value", "New Value", "Reason for Revision", "PDF"].map(label =>
                            <th key={label} className="whitespace-nowrap px-4 py-3 font-semibold">{label}</th>)}</tr>
                        </thead>
                        <tbody>{[...(quotation.revisions || [])].reverse().map(r =>
                          <tr key={r.number} className="border-b border-gray-200 hover:bg-purple-50 [&>td]:p-4">
                            <td>R{r.number}</td><td>{formatDate(r.date)}</td>
                            <td>{new Date(r.date).toLocaleTimeString([], {hour:"2-digit", minute:"2-digit"})}</td>
                            <td>{r.revisedByName}</td>
                            <td className="text-purple-700">{money(r.previous.totalAmount)}{rental && <p className="text-gray-600">{formatDate(r.previous.rentalStart)} to {formatDate(r.previous.rentalEnd)}</p>}</td>
                            <td className="text-purple-700">{money(r.current.totalAmount)}{rental && <p className="text-gray-600">{formatDate(r.current.rentalStart)} to {formatDate(r.current.rentalEnd)}</p>}</td>
                            <td className="max-w-xs whitespace-pre-wrap break-words">{r.reason}</td>
                            <td><button className="flex gap-1 text-indigo-600" onClick={() => downloadPDF(r)}><Download size={14}/> PDF</button></td>
                          </tr>)}</tbody>
                      </table>
                      {!quotation.revisions?.length && <p className="p-6 text-center text-sm text-gray-500">No revision snapshots available. Current revision R{quotation.revisionNumber ?? 0}.</p>}
                    </div>
                  )}

                </div>

              </>
            )}

            {/* FOOTER */}

            <footer className="no-print border-t border-gray-200 px-6 py-4 flex flex-wrap justify-between gap-2 text-xs text-gray-500">

              <span>
                © Brainstax | All Rights Reserved
              </span>

              <span className="text-[#6a0dad]">
                {kind} Quotation
              </span>

            </footer>

          </main>

        </div>

      </div>

      {/* ADDRESS AND CONTACT DETAILS MODAL */}

      {addressModal && (
        <div
          className="no-print fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
          onClick={() =>
            setAddressModal(null)
          }
        >

          <div
            role="dialog"
            aria-modal="true"
            aria-label={addressModal.title}
            onClick={(e) =>
              e.stopPropagation()
            }
            className="w-full max-w-md bg-white rounded-xl shadow-xl"
          >

            <div className="flex items-center justify-between p-5 border-b">

              <h2 className="font-semibold text-gray-800">
                {addressModal.title}
              </h2>

              <button
                aria-label="Close dialog"
                onClick={() =>
                  setAddressModal(null)
                }
                className="text-gray-500 hover:text-gray-800"
              >
                <X size={20} />
              </button>

            </div>

            <div className="p-5 max-h-[60vh] overflow-y-auto">

              <p className="text-sm text-gray-600 whitespace-pre-wrap break-words leading-6">
                {addressModal.value ||
                  "Not provided"}
              </p>

            </div>

            <div className="p-5 border-t flex justify-end">

              <button
                onClick={() =>
                  setAddressModal(null)
                }
                className="bg-[#6a0dad] text-white px-5 py-2 rounded-lg text-sm"
              >
                Close
              </button>

            </div>

          </div>

        </div>
      )}

    </div>
  );
}
