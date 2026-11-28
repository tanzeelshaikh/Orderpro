import { productService } from "@/services";
import { apiError, apiSuccess } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const product = await productService.getProductById(Number.parseInt(id, 10));
    return apiSuccess(product);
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

    const updated = await productService.updateProduct(Number.parseInt(id, 10), {
      name: body.name,
      sku: body.sku,
      barcode: body.barcode,
      imageUrl: body.imageUrl,
      categoryId:
        body.categoryId === undefined
          ? undefined
          : body.categoryId === null || body.categoryId === ""
          ? null
          : Number(body.categoryId),
      description: body.description,
      purchasePrice: body.purchasePrice,
      wholesalePrice: body.wholesalePrice,
      retailPrice: body.retailPrice,
      currentStock: body.currentStock,
      minimumStock: body.minimumStock,
      unit: body.unit,
      isActive: body.isActive,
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
    const result = await productService.deleteProduct(Number.parseInt(id, 10));
    return apiSuccess(result);
  } catch (error) {
    return apiError(error);
  }
}
