import { salesmanPolicyService } from "@/services";
import { apiError, apiSuccess } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const policy = await salesmanPolicyService.getPolicy();
    return apiSuccess(policy);
  } catch (error) {
    return apiError(error);
  }
}

async function handleUpdatePolicy(request: Request) {
  try {
    const body = await request.json();
    const updated = await salesmanPolicyService.updatePolicy({
      allowCitySelection: body.allowCitySelection,
      allowCustomPrice: body.allowCustomPrice,
      allowItemDiscount: body.allowItemDiscount,
      maxItemDiscountPercent: body.maxItemDiscountPercent,
      allowOrderDiscount: body.allowOrderDiscount,
      maxOrderDiscountPercent: body.maxOrderDiscountPercent,
      maxOrderDiscountAmount: body.maxOrderDiscountAmount,
      enforceStockLimit: body.enforceStockLimit,
      defaultOrderStatus: body.defaultOrderStatus,
      allowSalesmanStatusModify: body.allowSalesmanStatusModify,
    });
    return apiSuccess(updated);
  } catch (error) {
    return apiError(error);
  }
}

export const PATCH = handleUpdatePolicy;
export const PUT = handleUpdatePolicy;
