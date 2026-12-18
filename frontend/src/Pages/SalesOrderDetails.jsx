import { PageFooter } from "../components/WorkspaceUI";
import ModalFrame from "../components/ModalFrame";
import RecordLayout from "../components/RecordLayout";
import "../workspace.css";
import OrderWorkspace from "../components/OrderWorkspace";
import { useState, useEffect, useEffectEvent } from "react";
import {
  useParams,
  useNavigate,
  useOutletContext,
} from "react-router-dom";
import axios from "axios";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";

import {
  ArrowLeft,
  Download,
  Printer,
  ShoppingCart,
  User,
  Building2,
  CalendarDays,
  FileText,
  Link2,
  Wallet,
  Package,
  CheckCircle,
  XCircle,
  RotateCcw,
  History,
  Lock,
  X,
  ShieldCheck,
  AlertCircle,
  Clock,
} from "lucide-react";

const BASE_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:5000"
)
  .replace(/\/+$/, "")
  .replace(/\/api$/, "");

const API = `${BASE_URL}/api/sales-orders`;

const getAuthConfig = () => ({
  headers: {
    Authorization: `Bearer ${
      sessionStorage.getItem("token") ||
      localStorage.getItem("token")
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

const formatDate = (date) => {
  if (!date) return "-";

  return new Date(date).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
};

const formatDateTime = (date) => {
  if (!date) return "-";

  return new Date(date).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
};

const formatUser = (user) => {
  if (!user) return "-";

  return (
    user.name ||
    user.email ||
    String(user._id || user)
  );
};

const statusColors = {
  Pending: "bg-yellow-100 text-yellow-700",
  Processing: "bg-blue-100 text-blue-700",
  Completed: "bg-green-100 text-green-700",
  Cancelled: "bg-red-100 text-red-700",
  Paid: "bg-green-100 text-green-700",
  Unpaid: "bg-red-100 text-red-700",
  Partial: "bg-orange-100 text-orange-700",
  "Pending Approval": "bg-yellow-100 text-yellow-700",
  Approved: "bg-green-100 text-green-700",
  Rejected: "bg-red-100 text-red-700",
};

export default function SalesOrderDetails() {
  const { id } = useParams();
  return <RecordPage key={id} id={id} />;
}

function RecordPage({ id }) {
  const navigate = useNavigate();

  // Role Based Access Control

  const { user } = useOutletContext() || {};
  const isAdmin = user?.role === "Admin";

  const [tab,setTab] = useState(window.location.search.includes("billing")?"Billing":"Order");
  const [refresh,setRefresh] = useState(0);
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [approvalLoading, setApprovalLoading] =
    useState(false);

  const [showRejectModal, setShowRejectModal] =
    useState(false);

  const [rejectionReason, setRejectionReason] =
    useState("");

  const [rejectionError, setRejectionError] =
    useState("");

  // Handle API Errors

  function handleError(err, message) {
    if (err.response?.status === 401) {
      localStorage.removeItem("token");
      localStorage.removeItem("user");

      sessionStorage.removeItem("token");
      sessionStorage.removeItem("user");

      navigate("/", { replace: true });
      return;
    }

    setError(
      err.response?.data?.message || message
    );
  }

  // Fetch Single Sales Order

  const onError = useEffectEvent(handleError);
  useEffect(() => {
    const controller = new AbortController();

    const fetchOrder = async () => {
      try {
        setLoading(true);
        setError("");
        setSuccess("");
        setOrder(null);
        setShowRejectModal(false);

        const response = await axios.get(
          `${API}/${id}`,
          {
            ...getAuthConfig(),
            signal: controller.signal,
          }
        );

        if (controller.signal.aborted) return;

        if (!response.data.order) {
          setError("Sales order not found.");
          return;
        }

        setOrder(response.data.order);
      } catch (err) {
        if (
          axios.isCancel(err) ||
          controller.signal.aborted
        ) {
          return;
        }

        onError(
          err,
          "Unable to load sales order details."
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    fetchOrder();

    return () => controller.abort();
  }, [id, navigate, refresh]);

  // Order Information

  const orderId = order
    ? `SO-${order._id.slice(-6).toUpperCase()}`
    : "";

  const leadId = order?.leadId
    ? `LD-${String(
        order.leadId._id || order.leadId
      )
        .slice(-6)
        .toUpperCase()}`
    : null;

  const quotationId = order?.quotationId
    ? `QT-${String(
        order.quotationId._id ||
          order.quotationId
      )
        .slice(-6)
        .toUpperCase()}`
    : null;

  // Approval Information

  const approvalStatus =
    order?.approvalStatus || "Pending Approval";

  const isApproved =
    approvalStatus === "Approved";

  const isRejected =
    approvalStatus === "Rejected";

  const isPendingApproval =
    approvalStatus === "Pending Approval";

  const canChangeApproval = Boolean(
    order &&
      order.status === "Pending" &&
      order.payment === "Unpaid" &&
      !order.invoiceId &&
      !order.billingId
  );

  const canApproveOrReject =
    isAdmin &&
    isPendingApproval &&
    canChangeApproval;

  const canResubmit =
    isRejected && canChangeApproval;

  // Amount Calculations

  const subtotal = order?.subtotal ?? Number(((order?.quantity || 0)*(order?.price || 0)).toFixed(2));
  const gst = Number(order?.gst || 0);
  const gstAmount = order?.gstAmount ?? Number((subtotal*gst/100).toFixed(2));
  const grandTotal = order?.totalAmount ?? Number((subtotal+gstAmount).toFixed(2));
  const products = order?.items?.length ? order.items : order ? [{...order,base:Math.round(subtotal*100)}] : [];

  // Update Approval Status

  async function updateApproval(
    newStatus,
    reason = ""
  ) {
    if (!order || approvalLoading) {
      return false;
    }

    // Admin-only approval and rejection

    if (
      ["Approved", "Rejected"].includes(newStatus) &&
      !isAdmin
    ) {
      setSuccess("");
      setError(
        "Only administrators can approve or reject sales orders."
      );

      return false;
    }

    if (
      ["Approved", "Rejected"].includes(newStatus) &&
      !canApproveOrReject
    ) {
      setError(
        "This order is not eligible for approval or rejection."
      );
      return false;
    }

    if (
      newStatus === "Pending Approval" &&
      !canResubmit
    ) {
      setError(
        "This order is not eligible for resubmission."
      );
      return false;
    }

    setApprovalLoading(true);
    setError("");
    setSuccess("");
    setRejectionError("");

    try {
      const response = await axios.patch(
        `${API}/${order._id}/approval`,
        {
          approvalStatus: newStatus,
          reason,
        },
        getAuthConfig()
      );

      setOrder(response.data.order);

      setSuccess(
        response.data.message ||
          "Approval status updated successfully."
      );

      return true;
    } catch (err) {
      if (
        newStatus === "Rejected" &&
        err.response?.status !== 401
      ) {
        setRejectionError(
          err.response?.data?.message ||
            "Unable to reject sales order."
        );
      } else {
        handleError(
          err,
          "Unable to update approval status."
        );
      }

      return false;
    } finally {
      setApprovalLoading(false);
    }
  }

  // Approve Sales Order - Admin Only

  async function approveOrder() {
    if (!canApproveOrReject) return;

    if (
      !window.confirm(
        "Approve this sales order? Protected order fields will be locked after approval."
      )
    ) {
      return;
    }

    await updateApproval("Approved");
  }

  // Open Reject Modal - Admin Only

  function openRejectModal() {
    if (!canApproveOrReject) return;

    setRejectionReason("");
    setRejectionError("");
    setError("");
    setSuccess("");
    setShowRejectModal(true);
  }

  // Reject Sales Order - Admin Only

  async function rejectOrder(e) {
    e.preventDefault();

    if (!canApproveOrReject) return;

    if (!rejectionReason.trim()) {
      setRejectionError(
        "Rejection reason is required."
      );

      return;
    }

    const updated = await updateApproval(
      "Rejected",
      rejectionReason.trim()
    );

    if (updated) {
      setShowRejectModal(false);
      setRejectionReason("");
      setRejectionError("");
    }
  }

  // Resubmit - Admin and Employee

  async function resubmitOrder() {
    if (!canResubmit) return;

    if (
      !window.confirm(
        "Resubmit this sales order for approval?"
      )
    ) {
      return;
    }

    await updateApproval("Pending Approval");
  }

  // Download Sales Order PDF

  const downloadPDF = () => {
    if (!order) return;

    try {
      setError("");

      const doc = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4",
      });

      const pageWidth =
        doc.internal.pageSize.getWidth();

      const pageHeight =
        doc.internal.pageSize.getHeight();

      // Purple Header

      doc.setFillColor(101, 11, 163);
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

      doc.setFontSize(20);
      doc.setFont("helvetica", "bold");

      doc.text(
        "SALES ORDER",
        pageWidth - 14,
        18,
        { align: "right" }
      );

      // Approval Status Banner

      if (isApproved) {
        doc.setFillColor(220, 252, 231);
        doc.setTextColor(22, 101, 52);
      } else if (isRejected) {
        doc.setFillColor(254, 226, 226);
        doc.setTextColor(153, 27, 27);
      } else {
        doc.setFillColor(254, 243, 199);
        doc.setTextColor(146, 64, 14);
      }

      doc.roundedRect(
        14,
        40,
        pageWidth - 28,
        11,
        2,
        2,
        "F"
      );

      doc.setFontSize(11);
      doc.setFont("helvetica", "bold");

      doc.text(
        `Approval Status: ${approvalStatus}`,
        19,
        47
      );

      // Customer Information

      doc.setTextColor(40, 40, 40);
      doc.setFontSize(11);

      doc.text("Customer Details", 14, 61);
      doc.text("Order Information", 112, 61);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);

      const customerLines =
        doc.splitTextToSize(
          [
            `Customer: ${order.customer}`,
            `Company: ${order.company || "-"}`,
            `Source Lead: ${leadId || "Manual Order"}`,
            `Quotation: ${quotationId || "Not Linked"}`,
          ].join("\n"),
          92
        );

      const orderLines =
        doc.splitTextToSize(
          [
            `Order ID: ${orderId}`,
            `Order Date: ${formatDate(order.date)}`,
            `Order Status: ${order.status}`,
            `Payment Status: ${order.payment}`,
            ...(order.approvedAt
              ? [
                  `Approved On: ${formatDate(
                    order.approvedAt
                  )}`,
                ]
              : []),
          ].join("\n"),
          84
        );

      doc.text(customerLines, 14, 69);
      doc.text(orderLines, 112, 69);

      let tableStart = Math.max(
        100,
        69 +
          Math.max(
            customerLines.length,
            orderLines.length
          ) *
            5 +
          8
      );

      // Rejection Reason

      if (
        isRejected &&
        order.rejectionReason
      ) {
        doc.setTextColor(153, 27, 27);
        doc.setFontSize(10);

        const reasonLines =
          doc.splitTextToSize(
            `Rejection Reason: ${order.rejectionReason}`,
            pageWidth - 28
          );

        autoTable(doc, {
          startY: tableStart,
          body: [[reasonLines.join("\n")]],
          theme: "plain",

          styles: {
            fontSize: 10,
            textColor: [153, 27, 27],
            fillColor: [254, 242, 242],
            cellPadding: 4,
            overflow: "linebreak",
          },

          margin: {
            left: 14,
            right: 14,
            bottom: 20,
          },
        });

        tableStart =
          doc.lastAutoTable.finalY + 8;
      }

      if (tableStart > pageHeight - 50) {
        doc.addPage();
        tableStart = 20;
      }

      // Product Table

      autoTable(doc, {
        startY: tableStart,

        head: [
          [
            "S.No.",
            "Product",
            "Quantity",
            "Unit Price",
            "Discount",
            "GST",
            "Amount",
          ],
        ],

        body: products.map((p,i)=>[
          i+1, p.product, p.quantity, pdfMoney(p.price),
          p.discountType==="fixed" ? pdfMoney(p.discount) : (p.discount||0)+"%",
          (p.taxRate??gst)+"%", pdfMoney(p.base/100),
        ]),

        theme: "grid",

        headStyles: {
          fillColor: [101, 11, 163],
          textColor: [255, 255, 255],
          fontStyle: "bold",
        },

        styles: {
          fontSize: 9,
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

      // Amount Summary

      let finalY =
        doc.lastAutoTable.finalY + 12;

      if (
        finalY + 73 >
        pageHeight - 20
      ) {
        doc.addPage();
        finalY = 20;
      }

      doc.setTextColor(40, 40, 40);
      doc.setFontSize(11);
      doc.setFont("helvetica", "normal");

      if (order.freight > 0) {
        doc.text("Freight:", 115, finalY);
        doc.text(pdfMoney(order.freight), pageWidth - 14, finalY, { align: "right" });
        finalY += 8;
      }
      doc.text("Subtotal:", 115, finalY);

      doc.text(
        pdfMoney(subtotal),
        pageWidth - 14,
        finalY,
        { align: "right" }
      );

      doc.text(
        order.items?.length ? "GST:" : `GST (${gst}%):`,
        115,
        finalY + 8
      );

      doc.text(
        pdfMoney(gstAmount),
        pageWidth - 14,
        finalY + 8,
        { align: "right" }
      );

      doc.setFillColor(101, 11, 163);

      doc.roundedRect(
        108,
        finalY + 15,
        88,
        14,
        2,
        2,
        "F"
      );

      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);

      doc.text(
        "Grand Total:",
        112,
        finalY + 24
      );

      doc.text(
        pdfMoney(grandTotal),
        192,
        finalY + 24,
        { align: "right" }
      );

      // Document Notice

      doc.setTextColor(80, 80, 80);
      doc.setFontSize(10);
      doc.setFont("helvetica", "normal");

      doc.text(
        "This document is a sales order, not a tax invoice.",
        14,
        finalY + 42
      );

      if (!isApproved) {
        doc.setTextColor(180, 83, 9);

        doc.text(
          "Order approval is required before processing and billing.",
          14,
          finalY + 50
        );
      }

      // Footer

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

      doc.save(`${orderId}.pdf`);
    } catch (err) {
      console.error(err);

      setError(
        "Unable to generate sales order PDF."
      );
    }
  };

  return (
    <div className="flex min-h-screen bg-gray-50">

      {/* Print Styling */}

      <style>{`
        @media print {
          @page {
            size: A4;
            margin: 12mm;
          }

          body {
            background: white !important;
          }

          body * {
            visibility: hidden;
          }

          #order-print,
          #order-print * {
            visibility: visible;
          }

          #order-print {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            margin: 0 !important;
            border: none !important;
            box-shadow: none !important;
          }

          .no-print {
            display: none !important;
          }

          #order-print tr {
            break-inside: avoid;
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

      <div className="crm-surface flex-1 min-w-0">
        <div className="no-print">
          <Navbar />
        </div>

        <RecordLayout path="/sales-orders"><main className="crm-page sales-document">

          {/* Page Header */}

          <div className="record-actions flex flex-wrap justify-between items-center gap-4 no-print">

            <div className="flex items-center gap-4">
              <button
                onClick={() =>
                  navigate("/sales-orders")
                }
                className="p-3 bg-white border border-gray-200 rounded-lg hover:bg-gray-100 cursor-pointer"
                aria-label="Back to sales orders"
              >
                <ArrowLeft size={20} />
              </button>

              <div>
                <h1 className="text-2xl font-bold text-gray-800">
                  Sales Order Details
                </h1>

                <p className="sr-only">
                  {isAdmin
                    ? "View, approve and download sales order"
                    : "View, track and download your sales order"}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">

              {/* Approve Button - Admin Only */}

              {canApproveOrReject && (
                <button
                  onClick={approveOrder}
                  disabled={approvalLoading}
                  className="flex items-center gap-2 bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg disabled:opacity-50 cursor-pointer"
                >
                  <CheckCircle size={18} />
                  Approve
                </button>
              )}

              {/* Reject Button - Admin Only */}

              {canApproveOrReject && (
                <button
                  onClick={openRejectModal}
                  disabled={approvalLoading}
                  className="flex items-center gap-2 bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-lg disabled:opacity-50 cursor-pointer"
                >
                  <XCircle size={18} />
                  Reject
                </button>
              )}

              {/* Employee Pending Approval */}

              {!isAdmin &&
                order &&
                isPendingApproval && (
                  <div className="flex items-center gap-2 bg-yellow-50 border border-yellow-200 text-yellow-700 px-4 py-2 rounded-lg text-sm">
                    <Clock size={18} />
                    Awaiting Admin Approval
                  </div>
                )}

              {/* Resubmit - Admin and Employee */}

              {canResubmit && (
                <button
                  onClick={resubmitOrder}
                  disabled={approvalLoading}
                  className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg disabled:opacity-50 cursor-pointer"
                >
                  <RotateCcw size={18} />
                  Resubmit
                </button>
              )}

              {/* Print */}

              <button
                onClick={() => window.print()}
                disabled={!order || loading}
                className="flex items-center gap-2 border border-gray-300 bg-white px-4 py-2 rounded-lg hover:bg-gray-100 disabled:opacity-50 cursor-pointer"
              >
                <Printer size={18} />
                Print
              </button>

              {/* Download PDF */}

              <button
                onClick={downloadPDF}
                disabled={!order || loading}
                className="flex items-center gap-2 bg-purple-800 hover:bg-purple-900 text-white px-4 py-2 rounded-lg disabled:opacity-50 cursor-pointer"
              >
                <Download size={18} />
                Download PDF
              </button>
            </div>
          </div>

          {/* Loading */}

          {loading && (
            <div className="bg-white border rounded-xl p-12 text-center text-gray-500">
              Loading sales order details...
            </div>
          )}

          {/* Error */}

          {error && (
            <div className="flex justify-between items-center bg-red-100 text-red-700 p-4 rounded-lg mb-4 no-print">
              {error}

              <button
                onClick={() => setError("")}
                aria-label="Dismiss error"
              >
                <X size={18} />
              </button>
            </div>
          )}

          {/* Success */}

          {success && (
            <div className="flex justify-between items-center bg-green-50 border border-green-200 text-green-700 p-4 rounded-lg mb-4 no-print">
              {success}

              <button
                onClick={() => setSuccess("")}
                aria-label="Dismiss message"
              >
                <X size={18} />
              </button>
            </div>
          )}

          {/* Approval Loading */}

          {approvalLoading && (
            <div className="bg-purple-50 text-purple-700 p-4 rounded-lg mb-4 no-print">
              Updating approval status...
            </div>
          )}

          {!loading && order && (
            <>
              <section className="record-header no-print grid gap-5 md:grid-cols-3">
                <div className="space-y-2">
                  <strong className="block text-xl text-purple-800">{orderId}</strong>
                  <p>Order date &middot; {formatDate(order.date)}</p>
                  <p>{order.status} &middot; {approvalStatus}</p>
                </div>
                <div className="space-y-2">
                  <strong>{order.company || order.customer}</strong>
                  {order.company && <p>{order.customer}</p>}
                  <p>{order.product}</p>
                </div>
                <div className="space-y-2">
                  <strong>Sales Order Value</strong>
                  <p className="font-semibold text-purple-800">{money(grandTotal)}</p>
                  <p>Payment &middot; {order.payment}</p>
                </div>
              </section>
              <OrderWorkspace key={id} tab={tab} setTab={setTab} order={order} admin={isAdmin} api={API} auth={getAuthConfig}
                update={patch=>setOrder(prev=>prev?._id===id?{...prev,...patch}:prev)} reload={()=>setRefresh(n=>n+1)}/>

              {/* Approval Summary */}

              <div hidden={tab!=="Approval" && tab!=="Order"} className="order-decision max-w-5xl mx-auto mb-6 no-print">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">

                  <div className="bg-white border border-purple-100 rounded-xl p-4">
                    <div className="flex items-center gap-2 text-gray-500 text-sm">
                      <ShieldCheck size={18} />
                      Approval Status
                    </div>

                    <div className="mt-4">
                      <span
                        className={`px-4 py-2 rounded-full text-sm font-semibold ${
                          statusColors[approvalStatus] || ""
                        }`}
                      >
                        {approvalStatus}
                      </span>
                    </div>
                  </div>

                  <div className="bg-white border border-purple-100 rounded-xl p-4">
                    <div className="flex items-center gap-2 text-gray-500 text-sm">
                      <Package size={18} />
                      Order Status
                    </div>

                    <div className="mt-4">
                      <span
                        className={`px-4 py-2 rounded-full text-sm font-semibold ${
                          statusColors[order.status] || ""
                        }`}
                      >
                        {order.status}
                      </span>
                    </div>
                  </div>

                  <div className="bg-white border border-purple-100 rounded-xl p-4">
                    <div className="flex items-center gap-2 text-gray-500 text-sm">
                      <Wallet size={18} />
                      Payment Status
                    </div>

                    <div className="mt-4">
                      <span
                        className={`px-4 py-2 rounded-full text-sm font-semibold ${
                          statusColors[order.payment] || ""
                        }`}
                      >
                        {order.payment}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Pending Approval Notice */}

                {isPendingApproval && (
                  <div className="flex items-start gap-3 bg-yellow-50 border border-yellow-200 text-yellow-800 rounded-xl p-4 mt-4">
                    <Clock
                      size={22}
                      className="shrink-0"
                    />

                    <div>
                      <p className="font-semibold">
                        Awaiting Approval
                      </p>

                      <p className="text-sm mt-1">
                        {isAdmin
                          ? "This sales order must be approved before processing, payment or invoice generation."
                          : "Your sales order is awaiting administrator approval. Processing, payment and invoice generation will be available after approval."}
                      </p>
                    </div>
                  </div>
                )}

                {/* Approved Notice */}

                {isApproved && (
                  <div className="flex items-start gap-3 bg-green-50 border border-green-200 text-green-800 rounded-xl p-4 mt-4">
                    <ShieldCheck
                      size={22}
                      className="shrink-0"
                    />

                    <div className="flex-1">
                      <p className="font-semibold">
                        Sales Order Approved
                      </p>

                      <p className="text-sm mt-1">
                        Approval requirement is satisfied.
                        Processing and billing remain subject
                        to order and invoice status.
                      </p>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3 text-sm">

                        <div className="break-all">
                          <span className="font-semibold">
                            Approved By:
                          </span>{" "}

                          {formatUser(order.approvedBy)}
                        </div>

                        <div>
                          <span className="font-semibold">
                            Approved On:
                          </span>{" "}

                          {formatDateTime(
                            order.approvedAt
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Rejected Notice */}

                {isRejected && (
                  <div className="flex items-start gap-3 bg-red-50 border border-red-200 text-red-800 rounded-xl p-4 mt-4">
                    <AlertCircle
                      size={22}
                      className="shrink-0"
                    />

                    <div className="flex-1">
                      <p className="font-semibold">
                        Sales Order Rejected
                      </p>

                      <p className="text-sm mt-2 break-words">
                        <strong>Reason:</strong>{" "}
                        {order.rejectionReason || "-"}
                      </p>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3 text-sm">
                        <div className="break-all">
                          <strong>Rejected By:</strong>{" "}
                          {formatUser(order.rejectedBy)}
                        </div>

                        <div>
                          <strong>Rejected On:</strong>{" "}
                          {formatDateTime(
                            order.rejectedAt
                          )}
                        </div>
                      </div>

                      <button
                        onClick={() =>
                          navigate("/sales-orders")
                        }
                        className="text-sm underline font-medium mt-4 cursor-pointer"
                      >
                        Go to Sales Orders to make corrections
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Printable Sales Order Document */}

              <div
                id="order-print" style={{display:tab==="Order"?undefined:"none"}}
                className="max-w-5xl mx-auto bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm"
              >

                {/* Purple Header */}

                <div className="bg-gradient-to-r from-[#650ba3] to-[#410775] text-white p-8 flex flex-wrap justify-between items-center gap-4">
                  <div>
                    <h2 className="text-4xl font-bold">
                      Brainstax
                    </h2>

                    <p className="text-purple-200 mt-2">
                      Business Management System
                    </p>
                  </div>

                  <div className="text-right">
                    <h2 className="text-3xl font-bold">
                      SALES ORDER
                    </h2>

                    <p className="text-purple-200 mt-2">
                      {orderId}
                    </p>
                  </div>
                </div>

                <div className="p-8">

                  {/* Approval Badge */}

                  <div
                    className={`flex justify-between items-center rounded-lg p-4 mb-8 ${
                      statusColors[approvalStatus] || ""
                    }`}
                  >
                    <span className="font-semibold">
                      Approval Status
                    </span>

                    <span className="font-bold">
                      {approvalStatus}
                    </span>
                  </div>

                  {/* Customer and Order Information */}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-8">

                    {/* Customer Information */}

                    <div>
                      <h3 className="text-lg font-bold text-purple-800 mb-4">
                        Customer Information
                      </h3>

                      <div className="space-y-4 text-gray-700">
                        <div className="flex items-center gap-3">
                          <User
                            size={18}
                            className="text-purple-700"
                          />

                          <span className="font-semibold">
                            {order.customerId?<button className="text-purple-700" onClick={()=>navigate("/contacts/"+(order.customerId._id||order.customerId))}>{order.customer}</button>:order.customer}
                          </span>
                        </div>

                        <div className="flex items-center gap-3">
                          <Building2
                            size={18}
                            className="text-purple-700"
                          />

                          {order.company || "-"}
                        </div>

                        <div className="flex items-center gap-3">
                          <Link2
                            size={18}
                            className="text-purple-700"
                          />

                          <span>
                            Source Lead:{" "}
                            {leadId || "Manual Order"}
                          </span>
                        </div>

                        <div className="flex items-center gap-3">
                          <FileText
                            size={18}
                            className="text-purple-700"
                          />

                          <span>Quotation:</span>

                          {quotationId ? (
                            <button
                              onClick={() =>
                                navigate(
                                  `/quotations/${
                                    order.quotationId._id ||
                                    order.quotationId
                                  }`
                                )
                              }
                              className="text-purple-700 font-medium hover:underline cursor-pointer"
                            >
                              {quotationId}
                            </button>
                          ) : (
                            <span className="text-gray-500">
                              Not Linked
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Order Information */}

                    <div>
                      <h3 className="text-lg font-bold text-purple-800 mb-4">
                        Order Information
                      </h3>

                      <div className="space-y-4 text-gray-700">
                        <div className="flex items-center gap-3">
                          <ShoppingCart
                            size={18}
                            className="text-purple-700"
                          />

                          <span>
                            Order ID: {orderId}
                          </span>
                        </div>

                        <div className="flex items-center gap-3">
                          <CalendarDays
                            size={18}
                            className="text-purple-700"
                          />

                          <span>
                            Order Date:{" "}
                            {formatDate(order.date)}
                          </span>
                        </div>

                        <div className="flex items-center gap-3">
                          <Package
                            size={18}
                            className="text-purple-700"
                          />

                          <span>Order Status:</span>

                          <span
                            className={`px-3 py-1 rounded-full text-xs font-semibold ${
                              statusColors[order.status] || ""
                            }`}
                          >
                            {order.status}
                          </span>
                        </div>

                        <div className="flex items-center gap-3">
                          <Wallet
                            size={18}
                            className="text-purple-700"
                          />

                          <span>Payment:</span>

                          <span
                            className={`px-3 py-1 rounded-full text-xs font-semibold ${
                              statusColors[order.payment] || ""
                            }`}
                          >
                            {order.payment}
                          </span>
                        </div>

                        {isApproved &&
                          order.approvedAt && (
                            <div className="flex items-center gap-3">
                              <ShieldCheck
                                size={18}
                                className="text-green-700"
                              />

                              <span>
                                Approved On:{" "}
                                {formatDate(
                                  order.approvedAt
                                )}
                              </span>
                            </div>
                          )}
                      </div>
                    </div>
                  </div>

                  {/* Rejection Reason */}

                  {isRejected &&
                    order.rejectionReason && (
                      <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-4 mb-8">
                        <p className="font-semibold">
                          Rejection Reason
                        </p>

                        <p className="text-sm mt-2 break-words">
                          {order.rejectionReason}
                        </p>
                      </div>
                    )}

                  {/* Product Details */}

                  <h3 className="text-lg font-bold text-gray-800 mb-4">
                    Product Details
                  </h3>

                  <div className="crm-table">
                    <table className="w-full text-sm">
                      <thead className="bg-purple-800 text-white">
                        <tr>
                          <th className="p-4 text-left">
                            S.No.
                          </th>

                          <th className="p-4 text-left">
                            Product
                          </th>

                          <th className="p-4 text-center">
                            Quantity
                          </th>

                          <th className="p-4 text-right">
                            Unit Price
                          </th>

                          <th className="p-4 text-right">
                            Amount
                          </th>
                        </tr>
                      </thead>

                      <tbody>
                        {products.map((p,i)=><tr key={i} className="border-b border-gray-100 [&>td]:p-4">
                          <td>{i+1}</td><td>{p.product}<small className="block">{p.sku} {p.unit}</small></td>
                          <td className="text-center">{p.quantity}</td>
                          <td className="text-right">{money(p.price)}</td>
                          <td className="text-right">{money(p.base/100)}</td>
                        </tr>)}
                      </tbody>
                    </table>
                  </div>

                  {/* Amount Summary */}

                  <div className="flex justify-end mt-8">
                    <div className="w-full md:w-96 space-y-4">
                      <div className="flex justify-between text-gray-600">
                        <span>Subtotal</span>

                        <span className="font-medium">
                          {money(subtotal)}
                        </span>
                      </div>

                      {order.freight > 0 && <div className="flex justify-between"><span>Freight</span>{money(order.freight)}</div>}
                      <div className="flex justify-between text-gray-600">
                        <span>{order.items?.length ? "GST" : "GST ("+gst+"%)"}</span>

                        <span className="font-medium">
                          {money(gstAmount)}
                        </span>
                      </div>

                      <div className="bg-purple-800 text-white p-4 rounded-lg flex justify-between items-center">
                        <span className="font-semibold">
                          Grand Total
                        </span>

                        <span className="text-xl font-bold">
                          {money(grandTotal)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Approval Restriction */}

                  {!isApproved && (
                    <div className="flex items-start gap-3 bg-yellow-50 border border-yellow-200 text-yellow-800 rounded-lg p-4 mt-8">
                      <Lock
                        size={18}
                        className="shrink-0"
                      />

                      <p className="text-sm">
                        Processing, payment and invoice
                        generation require sales order
                        approval.
                      </p>
                    </div>
                  )}

                  {/* Protected Order */}

                  {isApproved && (
                    <div className="flex items-start gap-3 bg-blue-50 border border-blue-200 text-blue-700 rounded-lg p-4 mt-8 no-print">
                      <Lock
                        size={18}
                        className="shrink-0"
                      />

                      <p className="text-sm">
                        This approved order is protected.
                        Customer, company, product, quantity,
                        price and GST cannot be modified.
                      </p>
                    </div>
                  )}

                  {/* Footer */}

                  <div className="mt-10 pt-5 border-t border-gray-200 text-center">
                    <p className="text-sm text-gray-500">
                      Generated by Brainstax
                    </p>

                    <p className="text-xs text-gray-400 mt-1">
                      Computer-generated sales order.
                      This is not a tax invoice.
                    </p>
                  </div>
                </div>
              </div>

              {/* Approval History */}

              <div hidden={tab!=="Approval"} className="max-w-5xl mx-auto bg-white border border-purple-200 rounded-xl p-5 mt-4 no-print">

                <div className="flex items-center gap-3 mb-6">
                  <div className="bg-purple-100 text-purple-700 p-3 rounded-lg">
                    <History size={22} />
                  </div>

                  <div>
                    <h2 className="text-xl font-semibold text-gray-800">
                      Approval History
                    </h2>

                    <p className="text-sm text-gray-500 mt-1">
                      Track all approval actions and changes.
                    </p>
                  </div>
                </div>

                {order.approvalHistory?.length ? (
                  <div className="space-y-5">
                    {[...order.approvalHistory]
                      .reverse()
                      .map((item, index) => (
                        <div
                          key={item._id || index}
                          className="relative border-l-2 border-purple-200 pl-6 pb-3"
                        >
                          <div className="absolute -left-[7px] top-4 w-3 h-3 rounded-full bg-purple-600" />

                          <div className="border border-gray-200 rounded-xl p-5">
                            <div className="flex flex-wrap justify-between items-center gap-3">
                              <span
                                className={`px-3 py-1 rounded-full text-xs font-semibold ${
                                  statusColors[item.action] || ""
                                }`}
                              >
                                {item.action}
                              </span>

                              <span className="text-sm text-gray-500">
                                {formatDateTime(
                                  item.date
                                )}
                              </span>
                            </div>

                            <p className="text-gray-700 mt-3 break-words">
                              {item.reason ||
                                "No reason provided"}
                            </p>

                            <div className="flex items-center gap-2 text-xs text-gray-400 mt-3 break-all">
                              <User
                                size={14}
                                className="shrink-0"
                              />

                              <span>
                                Performed By:{" "}
                                {formatUser(
                                  item.performedBy
                                )}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                  </div>
                ) : (
                  <div className="text-center py-10 text-gray-400">
                    <History
                      size={35}
                      className="mx-auto mb-3"
                    />

                    No approval history available.
                  </div>
                )}
              </div>
            </>
          )}
        </main>
        <PageFooter /></RecordLayout>
      </div>

      {/* Reject Sales Order Modal - Admin Only */}

      {isAdmin && showRejectModal && order && (
        <ModalFrame label="Reject sales order" onDismiss={() => { setShowRejectModal(false); setRejectionReason(""); setRejectionError(""); }} busy={approvalLoading}>
          <div className="bg-white rounded-xl w-full max-w-md p-6">

            <div className="flex justify-between items-center mb-5">
              <h2 className="text-xl font-semibold text-red-600">
                Reject Sales Order
              </h2>

              <button
                disabled={approvalLoading}
                onClick={() => {
                  setShowRejectModal(false);
                  setRejectionReason("");
                  setRejectionError("");
                }}
                aria-label="Close rejection modal"
              >
                <X size={22} />
              </button>
            </div>

            <div className="bg-gray-50 rounded-lg p-4 mb-5 text-sm space-y-2">
              <p>
                <strong>Order ID:</strong>{" "}
                {orderId}
              </p>

              <p>
                <strong>Customer:</strong>{" "}
                {order.customer}
              </p>

              <p>
                <strong>Total Amount:</strong>{" "}
                {money(grandTotal)}
              </p>
            </div>

            {rejectionError && (
              <div className="bg-red-50 border border-red-200 text-red-600 p-3 rounded-lg mb-4 text-sm">
                {rejectionError}
              </div>
            )}

            <form onSubmit={rejectOrder}>
              <label className="block text-sm font-medium mb-2">
                Rejection Reason *
              </label>

              <textarea
                required
                rows={4}
                value={rejectionReason}
                onChange={(e) =>
                  setRejectionReason(
                    e.target.value
                  )
                }
                placeholder="Enter the reason for rejecting this sales order..."
                className="w-full border border-gray-300 rounded-lg p-3 outline-none focus:border-red-500 resize-none"
              />

              <div className="flex justify-end gap-3 mt-5">
                <button
                  type="button"
                  disabled={approvalLoading}
                  onClick={() => {
                    setShowRejectModal(false);
                    setRejectionReason("");
                    setRejectionError("");
                  }}
                  className="border border-gray-300 px-4 py-2 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={
                    approvalLoading ||
                    !canApproveOrReject
                  }
                  className="bg-red-600 text-white px-4 py-2 rounded-lg disabled:opacity-50 cursor-pointer"
                >
                  {approvalLoading
                    ? "Rejecting..."
                    : "Reject Order"}
                </button>
              </div>
            </form>
          </div>
        </ModalFrame>
      )}
    </div>
  );
}
