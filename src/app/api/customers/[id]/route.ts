import { customerService } from "@/services";
import { apiError, apiSuccess } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const details = await customerService.getCustomerDetailsById(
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

    const updated = await customerService.updateCustomer(
      Number.parseInt(id, 10),
      {
        name: body.name,
        shopName: body.shopName,
        phone: body.phone,
        cityId:
          body.cityId === undefined
            ? undefined
            : body.cityId === null || body.cityId === ""
            ? null
            : Number(body.cityId),
        salesmanId:
          body.salesmanId === undefined
            ? undefined
            : body.salesmanId === null || body.salesmanId === ""
            ? null
            : Number(body.salesmanId),
        address: body.address,
        customerType: body.customerType,
        openingBalance: body.openingBalance,
        notes: body.notes,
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
    const result = await customerService.deleteCustomer(
      Number.parseInt(id, 10)
    );
    return apiSuccess(result);
  } catch (error) {
    return apiError(error);
  }
}
