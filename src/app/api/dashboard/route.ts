import { dashboardService } from "@/services";
import { apiError, apiSuccess } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const summary = await dashboardService.getDashboardSummary();
    return apiSuccess(summary);
  } catch (error) {
    return apiError(error);
  }
}
