import { orderService, salesmanAuthService } from "@/services";
import type { OrderStatus } from "@/db/schema";
import { apiError, apiSuccess } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const verified = await salesmanAuthService.requireVerifiedSalesmanRequest(
      request
    );
    const { id } = await context.params;
    const order = await orderService.getSalesmanOrderById(
      verified,
      Number.parseInt(id, 10)
    );
    return apiSuccess(order);
  } catch (error) {
    return apiError(error);
  }
}

async function handleSalesmanStatusPatch(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const body = await request.json();
    const verified = await salesmanAuthService.requireVerifiedSalesmanRequest(
      request,
      body.salesmanId
    );
    const { id } = await context.params;
    const updated = await orderService.salesmanModifyOrderStatus(
      verified,
      Number.parseInt(id, 10),
      body.status as OrderStatus
    );
    return apiSuccess(updated);
  } catch (error) {
    return apiError(error);
  }
}

export const PATCH = handleSalesmanStatusPatch;
export const PUT = handleSalesmanStatusPatch;
