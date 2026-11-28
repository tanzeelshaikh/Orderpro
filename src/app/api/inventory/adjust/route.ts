import { inventoryService, type StockOperationMode } from "@/services";
import { apiError, apiSuccess } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const result = await inventoryService.adjustProductStock({
      productId: Number(body.productId),
      operation: body.operation as StockOperationMode,
      quantity: body.quantity,
      minimumStock: body.minimumStock,
      referenceId: body.referenceId,
      notes: body.notes,
    });
    return apiSuccess(result);
  } catch (error) {
    return apiError(error);
  }
}
