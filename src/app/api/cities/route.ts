import { cityService } from "@/services";
import { apiError, apiSuccess } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search") ?? undefined;
    const status = (searchParams.get("status") ?? "all") as
      | "all"
      | "active"
      | "inactive";

    const result = await cityService.listCities({ search, status });
    return apiSuccess(result);
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const created = await cityService.createCity({
      name: body.name,
      description: body.description,
      isActive: body.isActive,
    });
    return apiSuccess(created, 201);
  } catch (error) {
    return apiError(error);
  }
}
