import { reportService, type ReportType } from "@/services";
import type { OrderStatus } from "@/db/schema";
import { apiError, apiSuccess } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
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

    const payload = await reportService.generateReport({
      reportType,
      startDate,
      endDate,
      cityId,
      salesmanId,
      customerId,
      categoryId,
      productId,
      status,
    });

    return apiSuccess(payload);
  } catch (error) {
    return apiError(error);
  }
}
