import { cityService } from "@/services";
import { apiError, apiSuccess } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const details = await cityService.getCityDetailsById(Number.parseInt(id, 10));
    return apiSuccess(details);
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
    const updated = await cityService.updateCity(Number.parseInt(id, 10), {
      name: body.name,
      description: body.description,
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

    let reassignToCityId: number | null | undefined;
    let unassignEntities = searchParams.get("unassignEntities") === "true";

    const queryTarget = searchParams.get("reassignToCityId");
    if (queryTarget) {
      reassignToCityId = Number.parseInt(queryTarget, 10);
    }

    try {
      const contentType = request.headers.get("content-type") ?? "";
      if (contentType.includes("application/json")) {
        const body = await request.json();
        if (body.reassignToCityId !== undefined) {
          reassignToCityId =
            body.reassignToCityId === null
              ? null
              : Number(body.reassignToCityId);
        }
        if (body.unassignEntities !== undefined) {
          unassignEntities = Boolean(body.unassignEntities);
        }
      }
    } catch {
      // Ignore empty DELETE body
    }

    const result = await cityService.deleteCity(Number.parseInt(id, 10), {
      reassignToCityId,
      unassignEntities,
    });
    return apiSuccess(result);
  } catch (error) {
    return apiError(error);
  }
}
