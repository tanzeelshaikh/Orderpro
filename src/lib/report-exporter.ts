import * as XLSX from "xlsx";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import type {
  ReportColumnDef,
  ReportResultPayload,
} from "@/services/report.service";
import type { OrderProSettings } from "@/services/settings.service";

function formatReportCell(
  value: string | number | null | undefined,
  col: ReportColumnDef,
  currencySymbol = "$"
): string {
  if (value === null || value === undefined || value === "") return "—";

  if (col.format === "currency") {
    const num = typeof value === "number" ? value : Number(value);
    if (!Number.isFinite(num)) return String(value);
    return `${currencySymbol}${num.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }

  if (col.format === "number") {
    const num = typeof value === "number" ? value : Number(value);
    if (!Number.isFinite(num)) return String(value);
    return num.toLocaleString("en-US");
  }

  if (col.format === "percent") {
    const num = typeof value === "number" ? value : Number(value);
    if (!Number.isFinite(num)) return String(value);
    return `${num}%`;
  }

  return String(value);
}

export function exportReportToCsvOrExcel(
  report: ReportResultPayload,
  format: "csv" | "xlsx",
  settings?: OrderProSettings
): Buffer {
  const currencySymbol = settings?.currency.currencySymbol || "$";

  const headers = report.columns.map((c) => c.label);
  const dataRows = report.rows.map((row) =>
    report.columns.map((col) => {
      const raw = row[col.key];
      if (col.format === "currency" || col.format === "number") {
        const n = typeof raw === "number" ? raw : Number(raw ?? 0);
        return Number.isFinite(n) ? n : 0;
      }
      if (col.format === "percent") {
        return `${raw ?? 0}%`;
      }
      return raw === null || raw === undefined ? "" : String(raw);
    })
  );

  const worksheet = XLSX.utils.aoa_to_sheet([headers, ...dataRows]);
  worksheet["!cols"] = report.columns.map((col) => ({
    wch: Math.max(14, col.label.length + 6),
  }));

  if (format === "csv") {
    return Buffer.from(XLSX.utils.sheet_to_csv(worksheet), "utf-8");
  }

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Report");

  // Attach a Summary KPI sheet in Excel exports
  const summarySheet = XLSX.utils.aoa_to_sheet([
    ["Company", settings?.company.companyName || "OrderPro"],
    ["Report", report.reportTitle],
    ["Generated At", report.generatedAt],
    [
      "Date Range",
      `${report.appliedFilters.startDate || "Beginning"} to ${
        report.appliedFilters.endDate || "Present"
      }`,
    ],
    ["Total Orders", report.kpis.totalOrders],
    ["Active Orders", report.kpis.activeOrders],
    ["Units Sold", report.kpis.totalUnitsSold],
    [
      "Total Revenue",
      `${currencySymbol}${report.kpis.totalRevenue.toFixed(2)}`,
    ],
    [
      "Total Discounts",
      `${currencySymbol}${report.kpis.totalDiscounts.toFixed(2)}`,
    ],
  ]);
  summarySheet["!cols"] = [{ wch: 24 }, { wch: 36 }];
  XLSX.utils.book_append_sheet(workbook, summarySheet, "Summary");

  const out = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
  return Buffer.isBuffer(out) ? out : Buffer.from(out);
}

export function exportReportToPdf(
  report: ReportResultPayload,
  settings?: OrderProSettings
): Buffer {
  const companyName = settings?.company.companyName || "OrderPro";
  const currencySymbol = settings?.currency.currencySymbol || "$";

  const orientation = report.columns.length > 6 ? "landscape" : "portrait";
  const doc = new jsPDF({
    orientation,
    unit: "pt",
    format: "a4",
  });

  // Navy Header Banner
  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 74, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(17);
  doc.text(companyName, 36, 32);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.setTextColor(191, 219, 254);
  doc.text(report.reportTitle, 36, 52);

  doc.setFontSize(9);
  doc.setTextColor(203, 213, 225);
  const dateFilterText = `Range: ${
    report.appliedFilters.startDate || "All Dates"
  } → ${report.appliedFilters.endDate || "Present"}`;
  doc.text(dateFilterText, pageWidth - 36, 32, { align: "right" });
  doc.text(
    `Generated: ${new Date(report.generatedAt).toISOString().slice(0, 16).replace("T", " ")} UTC`,
    pageWidth - 36,
    50,
    { align: "right" }
  );

  // KPI Summary Strip
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  const summaryLine = `Revenue: ${currencySymbol}${report.kpis.totalRevenue.toFixed(
    2
  )}   |   Orders: ${report.kpis.totalOrders} (${
    report.kpis.activeOrders
  } active)   |   Units Sold: ${
    report.kpis.totalUnitsSold
  }   |   Rows: ${report.rows.length}`;
  doc.text(summaryLine, 36, 98);

  const head = [report.columns.map((c) => c.label)];
  const body =
    report.rows.length > 0
      ? report.rows.map((row) =>
          report.columns.map((col) =>
            formatReportCell(row[col.key], col, currencySymbol)
          )
        )
      : [[`No matching records found for ${report.reportTitle}.`]];

  autoTable(doc, {
    startY: 112,
    head,
    body,
    margin: { left: 36, right: 36, bottom: 36 },
    styles: {
      font: "helvetica",
      fontSize: 8.5,
      cellPadding: 6,
      textColor: [30, 41, 59],
    },
    headStyles: {
      fillColor: [37, 99, 235],
      textColor: [255, 255, 255],
      fontStyle: "bold",
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
  });

  const arrayBuffer = doc.output("arraybuffer");
  return Buffer.from(arrayBuffer);
}
