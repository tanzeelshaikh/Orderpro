import { orderService } from "@/services";
import type { OrderStatus, PaymentStatus } from "@/db/schema";
import { apiError, apiSuccess } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const page = Number.parseInt(searchParams.get("page") ?? "1", 10) || 1;
    const pageSize =
      Number.parseInt(searchParams.get("pageSize") ?? "20", 10) || 20;
    const search = searchParams.get("search") ?? undefined;
    const orderNumber = searchParams.get("orderNumber") ?? undefined;
    const status = (searchParams.get("status") ?? "all") as
      | "all"
      | OrderStatus;
    const paymentStatus = (searchParams.get("paymentStatus") ?? "all") as
      | "all"
      | PaymentStatus;
    const cityId = searchParams.get("cityId") ?? "all";
    const salesmanId = searchParams.get("salesmanId") ?? "all";
    const customerId = searchParams.get("customerId") ?? "all";
    const dateFrom = searchParams.get("dateFrom") ?? undefined;
    const dateTo = searchParams.get("dateTo") ?? undefined;
    const onlyToday = searchParams.get("onlyToday") === "true";
    const createdByRole = (searchParams.get("createdByRole") ?? "all") as
      | "all"
      | "salesman"
      | "admin";

    const result = await orderService.listOrders({
      page,
      pageSize,
      search,
      orderNumber,
      status,
      paymentStatus,
      cityId,
      salesmanId,
      customerId,
      dateFrom,
      dateTo,
      onlyToday,
      createdByRole,
    });

    return apiSuccess(result);
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const created = await orderService.createOrder({
      customerId: Number(body.customerId),
      cityId:
        body.cityId === null || body.cityId === "" || body.cityId === undefined
          ? undefined
          : Number(body.cityId),
      salesmanId:
        body.salesmanId === null ||
        body.salesmanId === "" ||
        body.salesmanId === undefined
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
      idempotencyKey: body.idempotencyKey ?? null,
      orderDate: body.orderDate,
      items: Array.isArray(body.items) ? body.items : [],
    });

    return apiSuccess(created, 201);
  } catch (error) {
    return apiError(error);
  }
}
