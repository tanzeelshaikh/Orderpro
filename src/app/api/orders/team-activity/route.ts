import { orderService } from "@/services";
import { apiError, apiSuccess } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const activity = await orderService.getTeamOrderActivity();
    return apiSuccess(activity);
  } catch (error) {
    return apiError(error);
  }
}
