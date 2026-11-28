import { orderService } from "@/services";
import { apiError, apiSuccess } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const numericId = Number.parseInt(id, 10);

    let idempotencyKey: string | null = null;
    try {
      const contentType = request.headers.get("content-type") ?? "";
      if (contentType.includes("application/json")) {
        const body = await request.json();
        idempotencyKey = body.idempotencyKey ?? null;
      }
    } catch {
      // Optional JSON body
    }

    const duplicated = await orderService.duplicateOrder(numericId, {
      idempotencyKey,
    });

    return apiSuccess(duplicated, 201);
  } catch (error) {
    return apiError(error);
  }
}
