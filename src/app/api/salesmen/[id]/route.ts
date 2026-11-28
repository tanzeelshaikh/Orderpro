import { salesmanService } from "@/services";
import { apiError, apiSuccess } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const details = await salesmanService.getSalesmanDetailsById(
      Number.parseInt(id, 10)
    );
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

    const updated = await salesmanService.updateSalesman(
      Number.parseInt(id, 10),
      {
        name: body.name,
        phone: body.phone,
        cityId:
          body.cityId === undefined
            ? undefined
            : body.cityId === null || body.cityId === ""
            ? null
            : Number(body.cityId),
        address: body.address,
        notes: body.notes,
        pin: body.pin,
        canSelectAnyCity: body.canSelectAnyCity,
        maxItemDiscountPercent: body.maxItemDiscountPercent,
        maxOrderDiscountPercent: body.maxOrderDiscountPercent,
        isActive: body.isActive,
      }
    );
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
    const result = await salesmanService.deleteSalesman(Number.parseInt(id, 10));
    return apiSuccess(result);
  } catch (error) {
    return apiError(error);
  }
}
