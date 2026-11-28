import {
  productService,
  type ProductSearchField,
  type ProductSortOption,
  type ProductStockStatus,
} from "@/services";
import { apiError, apiSuccess } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const page = Number.parseInt(searchParams.get("page") ?? "1", 10) || 1;
    const pageSize =
      Number.parseInt(searchParams.get("pageSize") ?? "20", 10) || 20;
    const search = searchParams.get("search") ?? undefined;
    const searchField = (searchParams.get("searchField") ??
      "all") as ProductSearchField;
    const categoryId = searchParams.get("categoryId") ?? "all";
    const status = (searchParams.get("status") ?? "all") as
      | "all"
      | "active"
      | "inactive";
    const stockStatus = (searchParams.get("stockStatus") ?? "all") as
      | "all"
      | ProductStockStatus;
    const sortBy = (searchParams.get("sortBy") ?? "newest") as ProductSortOption;

    const result = await productService.listProducts({
      page,
      pageSize,
      search,
      searchField,
      categoryId,
      status,
      stockStatus,
      sortBy,
    });

    return apiSuccess(result);
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const created = await productService.createProduct({
      name: body.name,
      sku: body.sku,
      barcode: body.barcode,
      imageUrl: body.imageUrl,
      categoryId:
        body.categoryId === null || body.categoryId === "" || body.categoryId === undefined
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

    return apiSuccess(created, 201);
  } catch (error) {
    return apiError(error);
  }
}
