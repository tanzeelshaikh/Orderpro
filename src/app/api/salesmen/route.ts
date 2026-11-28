import { salesmanService } from "@/services";
import { apiError, apiSuccess } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    if (searchParams.get("mode") === "options") {
      const options = await salesmanService.listAllSalesmenOptions();
      return apiSuccess({ items: options });
    }

    const page = Number.parseInt(searchParams.get("page") ?? "1", 10) || 1;
    const pageSize =
      Number.parseInt(searchParams.get("pageSize") ?? "20", 10) || 20;
    const search = searchParams.get("search") ?? undefined;
    const cityId = searchParams.get("cityId") ?? "all";
    const status = (searchParams.get("status") ?? "all") as
      | "all"
      | "active"
      | "inactive";

    const result = await salesmanService.listSalesmen({
      page,
      pageSize,
      search,
      cityId,
      status,
    });
    return apiSuccess(result);
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const created = await salesmanService.createSalesman({
      name: body.name,
      phone: body.phone,
      cityId:
        body.cityId === null || body.cityId === "" || body.cityId === undefined
          ? null
          : Number(body.cityId),
      address: body.address,
      notes: body.notes,
      pin: body.pin,
      canSelectAnyCity: body.canSelectAnyCity,
      maxItemDiscountPercent: body.maxItemDiscountPercent,
      maxOrderDiscountPercent: body.maxOrderDiscountPercent,
      isActive: body.isActive,
    });
    return apiSuccess(created, 201);
  } catch (error) {
    return apiError(error);
  }
}
