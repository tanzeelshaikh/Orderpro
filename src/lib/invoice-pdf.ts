import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { APP_CONFIG } from "@/config/app.config";
import type { OrderDetailsDTO } from "@/services/order.service";
import type { OrderProSettings } from "@/services/settings.service";

function fmtMoney(amount: number, symbol = "$"): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${symbol}${safe.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function exportInvoiceToPdf(
  order: OrderDetailsDTO,
  settings: OrderProSettings,
  customerAccountBalance?: number | null
): Buffer {
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "pt",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const sym = settings.currency.currencySymbol || "$";
  const invoiceNumber = `${settings.invoice.invoicePrefix || "INV-"}${String(
    order.id
  ).padStart(4, "0")}`;
  const statusLabel =
    APP_CONFIG.orders.statuses[order.status]?.label ?? order.status;
  const payLabel =
    APP_CONFIG.orders.paymentStatuses[order.paymentStatus]?.label ??
    order.paymentStatus;

  // Top Navy Header Banner
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 96, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text(settings.company.companyName || "OrderPro", 40, 36);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(203, 213, 225);
  const companyLines = [
    settings.company.address,
    [settings.company.phone, settings.company.email].filter(Boolean).join(" • "),
  ].filter(Boolean);

  let headerY = 54;
  for (const line of companyLines) {
    doc.text(line.slice(0, 85), 40, headerY);
    headerY += 14;
  }

  // Right Invoice Badge
  doc.setTextColor(96, 165, 250);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text(
    settings.invoice.invoiceTitle || "SALES INVOICE",
    pageWidth - 40,
    36,
    { align: "right" }
  );

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(10);
  doc.text(`Invoice #: ${invoiceNumber}`, pageWidth - 40, 54, {
    align: "right",
  });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(203, 213, 225);
  doc.text(`Order #: ${order.orderNumber}`, pageWidth - 40, 68, {
    align: "right",
  });
  doc.text(
    `Date: ${new Date(order.orderDate).toISOString().slice(0, 10)}`,
    pageWidth - 40,
    82,
    { align: "right" }
  );

  // Bill-To & Order Metadata Section
  doc.setTextColor(100, 116, 139);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text("BILL TO", 40, 122);
  doc.text("ORDER DETAILS", pageWidth / 2 + 20, 122);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(11);
  doc.text(order.customerName, 40, 138);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  let billY = 152;
  if (order.shopName) {
    doc.text(`Shop: ${order.shopName}`, 40, billY);
    billY += 13;
  }
  if (order.customerPhone) {
    doc.text(`Phone: ${order.customerPhone}`, 40, billY);
    billY += 13;
  }
  if (order.customerAddress) {
    doc.text(`Address: ${order.customerAddress.slice(0, 60)}`, 40, billY);
    billY += 13;
  }

  let metaY = 138;
  doc.text(
    `Territory City: ${order.cityName || "Unassigned"}`,
    pageWidth / 2 + 20,
    metaY
  );
  metaY += 14;
  doc.text(
    `Salesman: ${order.salesmanName || "Direct / Admin"}`,
    pageWidth / 2 + 20,
    metaY
  );
  metaY += 14;
  doc.text(`Order Status: ${statusLabel}`, pageWidth / 2 + 20, metaY);
  metaY += 14;
  doc.text(`Payment Status: ${payLabel}`, pageWidth / 2 + 20, metaY);

  const tableStartY = Math.max(billY, metaY) + 18;

  // Itemized Products Table
  autoTable(doc, {
    startY: tableStartY,
    head: [
      [
        "#",
        "Product & SKU",
        "Unit",
        "Qty",
        "Unit Price",
        "Discount",
        "Line Total",
      ],
    ],
    body: order.items.map((it, idx) => [
      String(idx + 1),
      `${it.productName}\nSKU: ${it.sku}${
        it.notes ? ` • Note: ${it.notes}` : ""
      }`,
      it.unit,
      String(it.quantity),
      fmtMoney(it.unitPrice, sym),
      it.discountAmount > 0 ? `-${fmtMoney(it.discountAmount, sym)}` : "—",
      fmtMoney(it.lineTotal, sym),
    ]),
    margin: { left: 40, right: 40 },
    styles: {
      font: "helvetica",
      fontSize: 9,
      cellPadding: 6,
      textColor: [30, 41, 59],
    },
    headStyles: {
      fillColor: [37, 99, 235],
      textColor: [255, 255, 255],
      fontStyle: "bold",
    },
    columnStyles: {
      0: { halign: "center", cellWidth: 26 },
      3: { halign: "right", cellWidth: 42 },
      4: { halign: "right", cellWidth: 68 },
      5: { halign: "right", cellWidth: 64 },
      6: { halign: "right", cellWidth: 76, fontStyle: "bold" },
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
  });

  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY ?? tableStartY + 80;

  let summaryY = finalY + 24;
  if (summaryY > 680) {
    doc.addPage();
    summaryY = 50;
  }

  // Notes on Left
  if (order.notes) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text("ORDER NOTES", 40, summaryY);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(51, 65, 85);
    doc.text(order.notes.slice(0, 140), 40, summaryY + 14, {
      maxWidth: 230,
    });
  }

  // Totals Box on Right
  const rightLabelX = pageWidth - 195;
  const rightValX = pageWidth - 40;
  let totY = summaryY;

  const drawTotalRow = (label: string, val: string, bold = false) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(bold ? 11.5 : 9.5);
    doc.setTextColor(bold ? 15 : 71, bold ? 23 : 85, bold ? 42 : 105);
    doc.text(label, rightLabelX, totY);
    doc.text(val, rightValX, totY, { align: "right" });
    totY += bold ? 18 : 15;
  };

  drawTotalRow("Items Gross:", fmtMoney(order.itemsGrossTotal, sym));
  if (order.itemDiscountTotal > 0) {
    drawTotalRow(
      "Item Discounts:",
      `-${fmtMoney(order.itemDiscountTotal, sym)}`
    );
  }
  drawTotalRow("Subtotal:", fmtMoney(order.subtotal, sym));
  if (order.discountAmount > 0) {
    drawTotalRow("Overall Discount:", `-${fmtMoney(order.discountAmount, sym)}`);
  }
  if (order.taxAmount > 0) {
    drawTotalRow(
      `${settings.tax.taxLabel || "Tax"}${
        settings.tax.taxInclusivePricing ? " (Incl.)" : ""
      }:`,
      fmtMoney(order.taxAmount, sym)
    );
  }
  if (order.additionalCharges > 0) {
    drawTotalRow(
      "Additional Charges:",
      `+${fmtMoney(order.additionalCharges, sym)}`
    );
  }

  doc.setDrawColor(203, 213, 225);
  doc.line(rightLabelX, totY - 8, rightValX, totY - 8);
  totY += 6;

  drawTotalRow("GRAND TOTAL:", fmtMoney(order.totalAmount, sym), true);

  const balanceDue =
    order.status === "cancelled" ||
    order.status === "rejected" ||
    order.paymentStatus === "paid"
      ? 0
      : Math.max(0, order.totalAmount - order.paidAmount);

  drawTotalRow("Amount Paid:", fmtMoney(order.paidAmount, sym));
  drawTotalRow("Invoice Balance Due:", fmtMoney(balanceDue, sym));

  if (
    settings.invoice.showCustomerBalanceOnInvoice &&
    customerAccountBalance !== undefined &&
    customerAccountBalance !== null
  ) {
    drawTotalRow(
      "Total Account Balance:",
      fmtMoney(customerAccountBalance, sym)
    );
  }

  // Footer Terms & Thank-You Note
  const footerY = Math.max(totY + 24, 760);
  if (footerY < 815) {
    doc.setDrawColor(226, 232, 240);
    doc.line(40, footerY - 12, pageWidth - 40, footerY - 12);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(37, 99, 235);
    doc.text(
      settings.invoice.invoiceFooterNote || "Thank you for your business!",
      40,
      footerY
    );
    if (settings.invoice.termsAndConditions) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(
        settings.invoice.termsAndConditions.slice(0, 140),
        40,
        footerY + 13
      );
    }
  }

  return Buffer.from(doc.output("arraybuffer"));
}
