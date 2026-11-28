import { orderService, salesmanAuthService } from "@/services";
import type { OrderStatus, PaymentStatus } from "@/db/schema";
import { apiError, apiSuccess } from "@/lib/errors";

export const dynamic = "force-dynamic";

async function handleStatusTransition(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const numericId = Number.parseInt(id, 10);
    const body = await request.json();

    const action = typeof body.action === "string" ? body.action.trim() : "";
    let targetStatus: OrderStatus = body.status;

    if (action === "approve") {
      targetStatus = "confirmed";
    } else if (action === "reject") {
      targetStatus = "rejected";
    } else if (action === "cancel") {
      targetStatus = "cancelled";
    } else if (action === "dispatch") {
      targetStatus = "dispatched";
    } else if (action === "deliver") {
      targetStatus = "delivered";
    }

    const actorHeader = request.headers.get("x-actor-role");
    if (actorHeader === "salesman" || body.actorRole === "salesman") {
      const verified = await salesmanAuthService.requireVerifiedSalesmanRequest(
        request,
        body.salesmanId
      );
      const updatedBySalesman = await orderService.salesmanModifyOrderStatus(
        verified,
        numericId,
        targetStatus
      );
      return apiSuccess(updatedBySalesman);
    }

    const updated = await orderService.transitionOrderStatus(numericId, {
      status: targetStatus,
      paymentStatus: body.paymentStatus as PaymentStatus | undefined,
      rejectionReason: body.rejectionReason,
      internalNotes: body.internalNotes,
    });

    return apiSuccess(updated);
  } catch (error) {
    return apiError(error);
  }
}

export const PATCH = handleStatusTransition;
export const POST = handleStatusTransition;
