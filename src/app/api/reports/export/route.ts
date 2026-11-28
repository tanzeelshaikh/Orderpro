import {
  reportService,
  settingsService,
  type ReportType,
} from "@/services";
import type { OrderStatus } from "@/db/schema";
import {
  exportReportToCsvOrExcel,
  exportReportToPdf,
} from "@/lib/report-exporter";
import { apiError } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const formatRaw = (searchParams.get("format") ?? "csv").toLowerCase();
    const format: "pdf" | "csv" | "xlsx" =
      formatRaw === "pdf"
        ? "pdf"
        : formatRaw === "xlsx"
        ? "xlsx"
        : "csv";

    const reportType = (searchParams.get("reportType") ??
      "daily_sales") as ReportType;
    const startDate = searchParams.get("startDate") ?? undefined;
    const endDate = searchParams.get("endDate") ?? undefined;
    const cityId = searchParams.get("cityId") ?? "all";
    const salesmanId = searchParams.get("salesmanId") ?? "all";
    const customerId = searchParams.get("customerId") ?? "all";
    const categoryId = searchParams.get("categoryId") ?? "all";
    const productId = searchParams.get("productId") ?? "all";
    const status = (searchParams.get("status") ?? "all") as
      | "all"
      | OrderStatus;

    const [report, settings] = await Promise.all([
      reportService.generateReport({
        reportType,
        startDate,
        endDate,
        cityId,
        salesmanId,
        customerId,
        categoryId,
        productId,
        status,
      }),
      settingsService.getSettings(),
    ]);

    const dateStamp = new Date().toISOString().slice(0, 10);
    const filename = `orderpro-${report.reportType}-${dateStamp}.${format}`;

    if (format === "pdf") {
      const pdfBuffer = exportReportToPdf(report, settings);
      return new Response(new Uint8Array(pdfBuffer), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Cache-Control": "no-store",
        },
      });
    }

    const sheetBuffer = exportReportToCsvOrExcel(report, format, settings);
    const contentType =
      format === "xlsx"
        ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        : "text/csv; charset=utf-8";

    return new Response(new Uint8Array(sheetBuffer), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
