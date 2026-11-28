import { orderService, salesmanAuthService } from "@/services";
import type { OrderStatus } from "@/db/schema";
import { apiError, apiSuccess } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const verified = await salesmanAuthService.requireVerifiedSalesmanRequest(
      request
    );
    const { searchParams } = new URL(request.url);
    const customerId = searchParams.get("customerId") ?? undefined;
    const status = (searchParams.get("status") ?? "all") as
      | "all"
      | OrderStatus;
    const search = searchParams.get("search") ?? undefined;
    const page = Number.parseInt(searchParams.get("page") ?? "1", 10) || 1;
    const pageSize =
      Number.parseInt(searchParams.get("pageSize") ?? "20", 10) || 20;

    const result = await orderService.listOrders({
      page,
      pageSize,
      search,
      status,
      customerId: customerId ?? "all",
      salesmanId: customerId ? "all" : String(verified.salesman.id),
    });

    // Redact private Owner/Admin internalNotes before sending to Salesman device
    const sanitizedItems = result.items.map((item) => ({
      ...item,
      internalNotes: null,
    }));

    return apiSuccess({
      ...result,
      items: sanitizedItems,
    });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const verified = await salesmanAuthService.requireVerifiedSalesmanRequest(
      request,
      body.salesmanId
    );

    const { order, duplicatePrevented } =
      await orderService.createSalesmanOrder(verified, {
        customerId: Number(body.customerId),
        cityId:
          body.cityId === null || body.cityId === "" || body.cityId === undefined
            ? undefined
            : Number(body.cityId),
        salesmanId: verified.salesman.id,
        overallDiscountValue:
          body.overallDiscountValue ?? body.discountAmount ?? 0,
        overallDiscountMode: body.overallDiscountMode ?? "fixed",
        additionalCharges: body.additionalCharges ?? 0,
        notes: body.notes,
        idempotencyKey: body.idempotencyKey ?? null,
        items: Array.isArray(body.items) ? body.items : [],
      });

    return apiSuccess(
      {
        order: { ...order, internalNotes: null },
        duplicatePrevented,
      },
      duplicatePrevented ? 200 : 201
    );
  } catch (error) {
    return apiError(error);
  }
}
