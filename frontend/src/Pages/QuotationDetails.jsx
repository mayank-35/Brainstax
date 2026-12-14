import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import axios from "axios";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";

import {
  ArrowLeft,
  Download,
  Printer,
  FileText,
  CalendarDays,
  Building2,
  Mail,
  Phone,
  User,
  ShoppingCart,
  CheckCircle,
} from "lucide-react";

const BASE_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:5000"
).replace(/\/+$/, "").replace(/\/api$/, "");

const API = `${BASE_URL}/api/quotations`;

const getAuthConfig = () => ({
  headers: {
    Authorization: `Bearer ${
      localStorage.getItem("token") ||
      sessionStorage.getItem("token")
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

const statusColors = {
  Draft: "bg-gray-100 text-gray-700",
  Sent: "bg-blue-100 text-blue-700",
  Approved: "bg-green-100 text-green-700",
  Rejected: "bg-red-100 text-red-700",
  Converted: "bg-purple-100 text-purple-700",
};

export default function QuotationDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const quotationRef = useRef(null);
  const convertingRef = useRef(false);

  const [quotation, setQuotation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [converting, setConverting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    const fetchQuotation = async () => {
      try {
        setLoading(true);
        setError("");
        setSuccess("");
        setQuotation(null);

        const response = await axios.get(
          `${API}/${id}`,
          {
            ...getAuthConfig(),
            signal: controller.signal,
          }
        );

        setQuotation(response.data.quotation);
      } catch (err) {
        if (axios.isCancel(err)) return;

        setError(
          err.response?.data?.message ||
            "Unable to load quotation details"
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    fetchQuotation();

    return () => controller.abort();
  }, [id]);

  const quotationId = quotation
    ? `QT-${quotation._id.slice(-6).toUpperCase()}`
    : "";

  const salesOrderId = quotation?.salesOrderId
    ? `SO-${String(quotation.salesOrderId)
        .slice(-6)
        .toUpperCase()}`
    : "";

  const expiry = quotation?.validUntil
    ? new Date(quotation.validUntil)
    : null;

  if (expiry) {
    expiry.setUTCHours(23, 59, 59, 999);
  }

  const isExpired = expiry
    ? expiry < new Date()
    : true;

  const canConvert =
    quotation?.status === "Approved" &&
    quotation?.quotationType === "Sales" &&
    quotation?.items?.length === 1 &&
    !quotation?.salesOrderId &&
    !isExpired;

  // Convert Quotation to Sales Order

  const convertToSalesOrder = async () => {
    if (
      !quotation ||
      !canConvert ||
      convertingRef.current
    ) {
      return;
    }

    const confirmed = window.confirm(
      `Convert ${quotationId} to a Sales Order?\n\n` +
      `Customer: ${quotation.customer}\n` +
      `Total including GST: ${money(
        quotation.totalAmount
      )}\n\n` +
      "This will create a Sales Order and mark the linked lead as Won."
    );

    if (!confirmed) return;

    convertingRef.current = true;

    try {
      setConverting(true);
      setError("");
      setSuccess("");

      const response = await axios.post(
        `${API}/${id}/convert`,
        {},
        getAuthConfig()
      );

      setQuotation(response.data.quotation);

      setSuccess(
        response.data.message ||
          "Quotation converted successfully"
      );

      navigate("/sales-orders", {
        state: {
          message:
            "Quotation converted to Sales Order successfully",
          salesOrderId:
            response.data.salesOrder?._id,
        },
      });
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to convert quotation. Refresh the page before retrying."
      );
    } finally {
      convertingRef.current = false;
      setConverting(false);
    }
  };

  // Download PDF

  const downloadPDF = () => {
    if (!quotation) return;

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

      // PDF Header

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

      doc.setFontSize(19);
      doc.setFont("helvetica", "bold");

      doc.text(
        "QUOTATION",
        pageWidth - 14,
        18,
        { align: "right" }
      );

      // Customer Information

      doc.setTextColor(40, 40, 40);
      doc.setFontSize(11);
      doc.setFont("helvetica", "bold");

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

      if (salesOrderId) {
        detailLines.push(
          `Sales Order: ${salesOrderId}`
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

      // Products Table

      autoTable(doc, {
        startY: tableStart,

        head: [
          [
            "S.No.",
            "Product",
            "Quantity",
            "Unit Price",
            "Amount",
          ],
        ],

        body: quotation.items.map(
          (item, index) => [
            index + 1,
            item.product,
            item.quantity,
            pdfMoney(item.price),
            pdfMoney(
              item.quantity * item.price
            ),
          ]
        ),

        theme: "grid",

        headStyles: {
          fillColor: [101, 11, 163],
          textColor: [255, 255, 255],
          fontStyle: "bold",
        },

        styles: {
          fontSize: 10,
          cellPadding: 4,
          overflow: "linebreak",
        },

        columnStyles: {
          0: { cellWidth: 15 },
          2: { halign: "center" },
          3: { halign: "right" },
          4: { halign: "right" },
        },

        margin: {
          left: 14,
          right: 14,
          bottom: 20,
        },
      });

      // Amount Summary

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
        `GST (${quotation.gst}%):`,
        120,
        finalY + 8
      );

      doc.text(
        pdfMoney(quotation.gstAmount),
        pageWidth - 14,
        finalY + 8,
        { align: "right" }
      );

      doc.setFillColor(101, 11, 163);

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
        pdfMoney(quotation.totalAmount),
        192,
        finalY + 22,
        { align: "right" }
      );

      // Terms and Conditions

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

      // Footer and Page Numbers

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
        "Unable to generate quotation PDF"
      );
    }
  };

  // Print Quotation

  const printQuotation = () => {
    if (!quotationRef.current) return;

    window.print();
  };

  return (
    <div className="flex min-h-screen bg-gray-50">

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

        <main className="p-6">

          {/* Page Header */}

          <div className="flex flex-wrap items-center justify-between gap-4 mb-6 no-print">

            <div className="flex items-center gap-4">

              <button
                onClick={() =>
                  navigate("/quotations")
                }
                disabled={converting}
                className="p-3 bg-white border border-gray-200 rounded-lg hover:bg-gray-100 disabled:opacity-50"
              >
                <ArrowLeft size={20} />
              </button>

              <div>

                <h1 className="text-2xl font-bold text-gray-800">
                  Quotation Details
                </h1>

                <p className="text-gray-500 mt-1">
                  View and manage sales quotation
                </p>

              </div>

            </div>

            {/* Action Buttons */}

            <div className="flex flex-wrap gap-3">

              <button
                onClick={printQuotation}
                disabled={
                  !quotation ||
                  loading ||
                  converting
                }
                className="flex items-center gap-2 border border-gray-300 bg-white px-4 py-3 rounded-lg hover:bg-gray-100 disabled:opacity-50"
              >
                <Printer size={18} />
                Print
              </button>

              <button
                onClick={downloadPDF}
                disabled={
                  !quotation ||
                  loading ||
                  converting
                }
                className="flex items-center gap-2 bg-purple-800 hover:bg-purple-900 text-white px-4 py-3 rounded-lg disabled:opacity-50"
              >
                <Download size={18} />
                Download PDF
              </button>

              {/* Convert to Sales Order */}

              {quotation?.status === "Approved" && (

                <button
                  onClick={convertToSalesOrder}
                  disabled={
                    !canConvert ||
                    converting ||
                    loading
                  }
                  className="flex items-center gap-2 bg-green-700 hover:bg-green-800 text-white px-4 py-3 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <ShoppingCart size={18} />

                  {converting
                    ? "Converting..."
                    : "Convert to Sales Order"}

                </button>

              )}

              {/* View Sales Orders */}

              {quotation?.status === "Converted" && (

                <button
                  onClick={() =>
                    navigate("/sales-orders")
                  }
                  className="flex items-center gap-2 bg-green-700 hover:bg-green-800 text-white px-4 py-3 rounded-lg"
                >
                  <ShoppingCart size={18} />
                  View Sales Orders
                </button>

              )}

            </div>

          </div>

          {/* Loading */}

          {loading && (

            <div className="bg-white border rounded-xl p-12 text-center text-gray-500">
              Loading quotation details...
            </div>

          )}

          {/* Error Message */}

          {error && (

            <div className="bg-red-100 text-red-700 p-4 rounded-lg mb-4 no-print">
              {error}
            </div>

          )}

          {/* Success Message */}

          {success && (

            <div className="bg-green-100 text-green-700 p-4 rounded-lg mb-4 no-print">
              {success}
            </div>

          )}

          {/* Multiple Product Warning */}

          {quotation?.status === "Approved" &&
            quotation.items.length !== 1 && (

              <div className="bg-yellow-50 border border-yellow-200 text-yellow-800 p-4 rounded-lg mb-4 no-print">
                Multiple-product quotation conversion
                is not enabled yet. This quotation
                cannot be converted using the current
                Sales Order structure.
              </div>

            )}

          {/* Expiry Warning */}

          {quotation?.status === "Approved" &&
            isExpired && (

              <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-lg mb-4 no-print">
                This quotation has expired and cannot
                be converted to a Sales Order.
              </div>

            )}

          {/* Converted Quotation Information */}

          {quotation?.status === "Converted" && (

            <div className="bg-green-50 border border-green-200 rounded-xl p-5 mb-6 flex items-center gap-4 no-print">

              <CheckCircle
                size={30}
                className="text-green-700 shrink-0"
              />

              <div>

                <h3 className="font-semibold text-green-800">
                  Successfully Converted to Sales Order
                </h3>

                <p className="text-sm text-green-700 mt-1">
                  Sales Order ID: {salesOrderId || "-"}
                </p>

                <p className="text-sm text-green-700">
                  Converted On:{" "}
                  {formatDate(
                    quotation.convertedAt
                  )}
                </p>

              </div>

            </div>

          )}

          {/* Quotation Document */}

          {!loading && quotation && (

            <div
              id="quotation-print"
              ref={quotationRef}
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
                    QUOTATION
                  </h2>

                  <p className="text-purple-200 mt-2">
                    {quotationId}
                  </p>

                </div>

              </div>

              <div className="p-8">

                {/* Customer Information */}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-8">

                  <div>

                    <h3 className="text-lg font-bold text-purple-800 mb-4">
                      Quotation To
                    </h3>

                    <div className="space-y-3 text-gray-700">

                      <div className="flex items-center gap-3">

                        <User
                          size={18}
                          className="text-purple-700"
                        />

                        <span className="font-semibold">
                          {quotation.customer}
                        </span>

                      </div>

                      <div className="flex items-center gap-3">

                        <Building2
                          size={18}
                          className="text-purple-700"
                        />

                        {quotation.company || "-"}

                      </div>

                      <div className="flex items-center gap-3">

                        <Mail
                          size={18}
                          className="text-purple-700"
                        />

                        {quotation.email || "-"}

                      </div>

                      <div className="flex items-center gap-3">

                        <Phone
                          size={18}
                          className="text-purple-700"
                        />

                        {quotation.phone || "-"}

                      </div>

                    </div>

                  </div>

                  {/* Quotation Information */}

                  <div>

                    <h3 className="text-lg font-bold text-purple-800 mb-4">
                      Quotation Information
                    </h3>

                    <div className="space-y-3 text-gray-700">

                      <div className="flex items-center gap-3">

                        <FileText
                          size={18}
                          className="text-purple-700"
                        />

                        <span>
                          ID: {quotationId}
                        </span>

                      </div>

                      <div className="flex items-center gap-3">

                        <CalendarDays
                          size={18}
                          className="text-purple-700"
                        />

                        <span>
                          Date:{" "}
                          {formatDate(
                            quotation.quotationDate
                          )}
                        </span>

                      </div>

                      <div className="flex items-center gap-3">

                        <CalendarDays
                          size={18}
                          className="text-purple-700"
                        />

                        <span>
                          Valid Until:{" "}
                          {formatDate(
                            quotation.validUntil
                          )}
                        </span>

                      </div>

                      <div className="flex items-center gap-3">

                        <span>Status:</span>

                        <span
                          className={`px-3 py-1 rounded-full text-xs font-semibold ${
                            statusColors[
                              quotation.status
                            ] || ""
                          }`}
                        >
                          {quotation.status}
                        </span>

                      </div>

                      {/* Linked Sales Order */}

                      {salesOrderId && (

                        <div className="flex items-center gap-3">

                          <ShoppingCart
                            size={18}
                            className="text-green-700"
                          />

                          <span className="font-medium text-green-700">
                            Sales Order: {salesOrderId}
                          </span>

                        </div>

                      )}

                    </div>

                  </div>

                </div>

                {/* Product Table */}

                <div className="overflow-x-auto rounded-lg border border-gray-200">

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

                      {quotation.items.map(
                        (item, index) => (

                          <tr
                            key={item._id || index}
                            className="border-b border-gray-100"
                          >

                            <td className="p-4">
                              {index + 1}
                            </td>

                            <td className="p-4 font-medium">
                              {item.product}
                            </td>

                            <td className="p-4 text-center">
                              {item.quantity}
                            </td>

                            <td className="p-4 text-right">
                              {money(item.price)}
                            </td>

                            <td className="p-4 text-right font-semibold">
                              {money(
                                item.quantity *
                                  item.price
                              )}
                            </td>

                          </tr>

                        )
                      )}

                    </tbody>

                  </table>

                </div>

                {/* Amount Summary */}

                <div className="flex justify-end mt-8">

                  <div className="w-full md:w-96 space-y-4">

                    <div className="flex justify-between text-gray-600">

                      <span>Subtotal</span>

                      <span className="font-medium">
                        {money(
                          quotation.subtotal
                        )}
                      </span>

                    </div>

                    <div className="flex justify-between text-gray-600">

                      <span>
                        GST ({quotation.gst}%)
                      </span>

                      <span className="font-medium">
                        {money(
                          quotation.gstAmount
                        )}
                      </span>

                    </div>

                    <div className="bg-purple-800 text-white p-4 rounded-lg flex justify-between items-center">

                      <span className="font-semibold">
                        Grand Total
                      </span>

                      <span className="text-xl font-bold">
                        {money(
                          quotation.totalAmount
                        )}
                      </span>

                    </div>

                  </div>

                </div>

                {/* Terms and Conditions */}

                <div className="mt-10 border-t border-gray-200 pt-6">

                  <h3 className="text-lg font-bold text-gray-800 mb-3">
                    Terms and Conditions
                  </h3>

                  <p className="text-gray-600 whitespace-pre-wrap">
                    {quotation.notes ||
                      "No additional terms specified."}
                  </p>

                </div>

                {/* Footer */}

                <div className="mt-10 pt-5 border-t border-gray-200 text-center">

                  <p className="text-sm text-gray-500">
                    Generated by Brainstax
                  </p>

                  <p className="text-xs text-gray-400 mt-1">
                    Computer-generated quotation
                  </p>

                </div>

              </div>

            </div>

          )}

        </main>

      </div>

    </div>
  );
}