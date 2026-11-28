import { orderService, salesmanAuthService } from "@/services";
import { apiError, apiSuccess } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const order = await orderService.getOrderById(Number.parseInt(id, 10));
    return apiSuccess(order);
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
    const numericId = Number.parseInt(id, 10);
    const body = await request.json();

    const actorHeader = request.headers.get("x-actor-role");
    if (actorHeader === "salesman" || body.actorRole === "salesman") {
      const verified = await salesmanAuthService.requireVerifiedSalesmanRequest(
        request,
        body.salesmanId
      );
      const salesmanUpdated = await orderService.salesmanModifyOrderStatus(
        verified,
        numericId,
        body.status
      );
      return apiSuccess(salesmanUpdated);
    }

    // Lightweight Owner/Admin internalNotes or status-only patch (without rewriting cart items)
    if (!Array.isArray(body.items)) {
      if (body.status !== undefined) {
        const transitioned = await orderService.transitionOrderStatus(
          numericId,
          {
            status: body.status,
            paymentStatus: body.paymentStatus,
            rejectionReason: body.rejectionReason,
            internalNotes: body.internalNotes,
          }
        );
        return apiSuccess(transitioned);
      }

      if (body.internalNotes !== undefined) {
        const updatedNotes = await orderService.updateInternalNotes(
          numericId,
          body.internalNotes
        );
        return apiSuccess(updatedNotes);
      }
    }

    const updated = await orderService.updateOrder(numericId, {
      customerId: Number(body.customerId),
      cityId:
        body.cityId === null || body.cityId === ""
          ? null
          : body.cityId === undefined
          ? undefined
          : Number(body.cityId),
      salesmanId:
        body.salesmanId === null || body.salesmanId === ""
          ? null
          : body.salesmanId === undefined
          ? undefined
          : Number(body.salesmanId),
      status: body.status,
      paymentStatus: body.paymentStatus,
      overallDiscountValue:
        body.overallDiscountValue ?? body.discountAmount ?? 0,
      overallDiscountMode: body.overallDiscountMode ?? "fixed",
      additionalCharges: body.additionalCharges ?? 0,
      notes: body.notes,
      internalNotes: body.internalNotes,
      rejectionReason: body.rejectionReason,
      orderDate: body.orderDate,
      items: Array.isArray(body.items) ? body.items : [],
    });

    return apiSuccess(updated);
  } catch (error) {
    return apiError(error);
  }
}

export const PATCH = handleUpdate;
export const PUT = handleUpdate;

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const result = await orderService.deleteOrder(Number.parseInt(id, 10));
    return apiSuccess(result);
  } catch (error) {
    return apiError(error);
  }
}
