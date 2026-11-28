import {
  productService,
  type ProductSearchField,
  type ProductSortOption,
  type ProductStockStatus,
} from "@/services";
import {
  buildProductsExportBuffer,
  buildSampleTemplateBuffer,
} from "@/lib/product-spreadsheet";
import { apiError } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const format = searchParams.get("format") === "xlsx" ? "xlsx" : "csv";
    const isTemplate = searchParams.get("template") === "true";

    const contentType =
      format === "xlsx"
        ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        : "text/csv; charset=utf-8";

    if (isTemplate) {
      const buffer = buildSampleTemplateBuffer(format);
      const filename = `orderpro-products-template.${format}`;
      return new Response(new Uint8Array(buffer), {
        status: 200,
        headers: {
          "Content-Type": contentType,
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Cache-Control": "no-store",
        },
      });
    }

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

    const items = await productService.exportProducts({
      search,
      searchField,
      categoryId,
      status,
      stockStatus,
      sortBy,
    });

    const buffer = buildProductsExportBuffer(items, format);
    const dateStamp = new Date().toISOString().slice(0, 10);
    const filename = `orderpro-products-${dateStamp}.${format}`;

    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
