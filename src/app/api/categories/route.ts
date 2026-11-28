import { categoryService } from "@/services";
import { apiError, apiSuccess } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search") ?? undefined;
    const onlyActive = searchParams.get("onlyActive") === "true";

    const result = await categoryService.listCategories({ search, onlyActive });
    return apiSuccess(result);
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const created = await categoryService.createCategory({
      name: body.name,
      description: body.description,
      icon: body.icon,
      imageUrl: body.imageUrl,
      isActive: body.isActive,
    });
    return apiSuccess(created, 201);
  } catch (error) {
    return apiError(error);
  }
}
