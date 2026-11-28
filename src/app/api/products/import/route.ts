import { productService } from "@/services";
import { parseSpreadsheetBuffer } from "@/lib/product-spreadsheet";
import { apiError, apiSuccess, ValidationError } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const contentType = request.headers.get("content-type") ?? "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const fileEntry = formData.get("file");
      const duplicateStrategyRaw = String(
        formData.get("duplicateStrategy") ?? "skip"
      );
      const duplicateStrategy =
        duplicateStrategyRaw === "update" ? "update" : "skip";

      if (!fileEntry || !(fileEntry instanceof File)) {
        throw new ValidationError(
          "Please upload a valid CSV or Excel (.xlsx / .xls) file.",
          { file: "No file uploaded." }
        );
      }

      const fileName = fileEntry.name.toLowerCase();
      if (
        !fileName.endsWith(".csv") &&
        !fileName.endsWith(".xlsx") &&
        !fileName.endsWith(".xls")
      ) {
        throw new ValidationError(
          "Unsupported file format. Please upload a .csv, .xlsx, or .xls file.",
          { file: "Must be .csv, .xlsx, or .xls" }
        );
      }

      const arrayBuffer = await fileEntry.arrayBuffer();
      const rows = parseSpreadsheetBuffer(Buffer.from(arrayBuffer));

      const result = await productService.bulkImportProducts(rows, {
        duplicateStrategy,
      });

      return apiSuccess(result);
    }

    const body = await request.json();
    const duplicateStrategy =
      body.duplicateStrategy === "update" ? "update" : "skip";
    const result = await productService.bulkImportProducts(body.rows ?? [], {
      duplicateStrategy,
    });

    return apiSuccess(result);
  } catch (error) {
    return apiError(error);
  }
}
