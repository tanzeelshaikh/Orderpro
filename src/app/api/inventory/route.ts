import { inventoryService, type ProductStockStatus } from "@/services";
import { apiError, apiSuccess } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const page = Number.parseInt(searchParams.get("page") ?? "1", 10) || 1;
    const pageSize =
      Number.parseInt(searchParams.get("pageSize") ?? "20", 10) || 20;
    const search = searchParams.get("search") ?? undefined;
    const categoryId = searchParams.get("categoryId") ?? "all";
    const stockStatus = (searchParams.get("stockStatus") ?? "all") as
      | "all"
      | ProductStockStatus;
    const movPidRaw = searchParams.get("movementProductId");
    const movementProductId = movPidRaw
      ? Number.parseInt(movPidRaw, 10) || undefined
      : undefined;

    const overview = await inventoryService.getInventoryOverview({
      page,
      pageSize,
      search,
      categoryId,
      stockStatus,
      movementProductId,
    });

    return apiSuccess(overview);
  } catch (error) {
    return apiError(error);
  }
}
