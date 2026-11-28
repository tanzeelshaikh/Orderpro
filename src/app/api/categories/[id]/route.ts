import { categoryService } from "@/services";
import { apiError, apiSuccess } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const category = await categoryService.getCategoryById(Number.parseInt(id, 10));
    return apiSuccess(category);
  } catch (error) {
    return apiError(error);
  }
}

async function handleUpdate(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const updated = await categoryService.updateCategory(Number.parseInt(id, 10), {
      name: body.name,
      description: body.description,
      icon: body.icon,
      imageUrl: body.imageUrl,
      isActive: body.isActive,
    });
    return apiSuccess(updated);
  } catch (error) {
    return apiError(error);
  }
}

export const PATCH = handleUpdate;
export const PUT = handleUpdate;

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { searchParams } = new URL(request.url);

    let reassignToCategoryId: number | null | undefined;
    let unassignProducts = searchParams.get("unassignProducts") === "true";

    const queryTarget = searchParams.get("reassignToCategoryId");
    if (queryTarget) {
      reassignToCategoryId = Number.parseInt(queryTarget, 10);
    }

    // Also allow JSON payload on DELETE
    try {
      const contentType = request.headers.get("content-type") ?? "";
      if (contentType.includes("application/json")) {
        const body = await request.json();
        if (body.reassignToCategoryId !== undefined) {
          reassignToCategoryId =
            body.reassignToCategoryId === null
              ? null
              : Number(body.reassignToCategoryId);
        }
        if (body.unassignProducts !== undefined) {
          unassignProducts = Boolean(body.unassignProducts);
        }
      }
    } catch {
      // Ignore empty DELETE body
    }

    const result = await categoryService.deleteCategory(Number.parseInt(id, 10), {
      reassignToCategoryId,
      unassignProducts,
    });
    return apiSuccess(result);
  } catch (error) {
    return apiError(error);
  }
}
