import { productService } from "@/services";
import { apiError, apiSuccess } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const name = searchParams.get("name") ?? undefined;
    const sku = searchParams.get("sku") ?? undefined;
    const barcode = searchParams.get("barcode") ?? undefined;
    const excludeIdRaw = searchParams.get("excludeId");
    const excludeId = excludeIdRaw ? Number.parseInt(excludeIdRaw, 10) : undefined;

    const result = await productService.checkDuplicateProduct({
      name,
      sku,
      barcode,
      excludeId,
    });

    return apiSuccess(result);
  } catch (error) {
    return apiError(error);
  }
}
