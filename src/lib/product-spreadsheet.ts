import * as XLSX from "xlsx";
import type { BulkImportRowInput, ProductDTO } from "@/services/product.service";

export const PRODUCT_EXPORT_COLUMNS = [
  "Product Name",
  "Product Code / SKU",
  "Barcode",
  "Category",
  "Unit",
  "Purchase Price",
  "Wholesale Price",
  "Retail Price",
  "Current Stock",
  "Minimum Stock",
  "Status",
  "Description",
  "Image URL",
] as const;

function normalizeHeaderKey(header: string): string {
  return header
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "");
}

function readCell(
  normalizedRow: Record<string, unknown>,
  candidateKeys: string[]
): string {
  for (const key of candidateKeys) {
    const val = normalizedRow[key];
    if (val !== undefined && val !== null && String(val).trim() !== "") {
      return String(val).trim();
    }
  }
  return "";
}

export function parseSpreadsheetBuffer(buffer: Buffer): BulkImportRowInput[] {
  const workbook = XLSX.read(buffer, { type: "buffer", raw: false });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    return [];
  }

  const sheet = workbook.Sheets[firstSheetName];
  const rawJson = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: "",
  });

  return rawJson
    .map((rawRow): BulkImportRowInput | null => {
      const normalizedRow: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(rawRow)) {
        normalizedRow[normalizeHeaderKey(key)] = value;
      }

      const name = readCell(normalizedRow, [
        "productname",
        "name",
        "itemname",
        "title",
      ]);
      const sku = readCell(normalizedRow, [
        "productcodesku",
        "productcode",
        "sku",
        "code",
        "itemcode",
      ]);

      // Ignore completely blank trailing spreadsheet rows
      if (!name && !sku) {
        const hasAnyValue = Object.values(normalizedRow).some(
          (v) => String(v ?? "").trim().length > 0
        );
        if (!hasAnyValue) return null;
      }

      const barcode = readCell(normalizedRow, [
        "barcode",
        "ean",
        "upc",
        "gtin",
      ]);
      const categoryName = readCell(normalizedRow, [
        "category",
        "categoryname",
        "productcategory",
      ]);
      const unit =
        readCell(normalizedRow, ["unit", "uom", "unitofmeasure"]) || "Piece";
      const purchasePrice =
        readCell(normalizedRow, [
          "purchaseprice",
          "costprice",
          "cost",
          "buyingprice",
        ]) || "0";
      const wholesalePrice =
        readCell(normalizedRow, ["wholesaleprice", "wholesale", "tradeprice"]) ||
        "0";
      const retailPrice =
        readCell(normalizedRow, [
          "retailprice",
          "sellingprice",
          "price",
          "mrp",
          "saleprice",
        ]) || "0";
      const currentStock =
        readCell(normalizedRow, [
          "currentstock",
          "stock",
          "stockquantity",
          "quantity",
          "qty",
        ]) || "0";
      const minimumStock =
        readCell(normalizedRow, [
          "minimumstock",
          "minstock",
          "lowstockthreshold",
          "reorderlevel",
        ]) || "10";
      const statusRaw = readCell(normalizedRow, [
        "status",
        "active",
        "isactive",
      ]);
      const description = readCell(normalizedRow, [
        "description",
        "details",
        "notes",
      ]);
      const imageUrl = readCell(normalizedRow, [
        "imageurl",
        "productimage",
        "image",
      ]);

      const isActive = statusRaw
        ? !["inactive", "false", "0", "no", "archived"].includes(
            statusRaw.toLowerCase()
          )
        : true;

      return {
        name,
        sku,
        barcode: barcode || null,
        categoryName: categoryName || null,
        unit,
        purchasePrice,
        wholesalePrice,
        retailPrice,
        currentStock,
        minimumStock,
        isActive,
        description: description || null,
        imageUrl: imageUrl || null,
      };
    })
    .filter((item): item is BulkImportRowInput => item !== null);
}

export function buildProductsExportBuffer(
  items: ProductDTO[],
  format: "csv" | "xlsx"
): Buffer {
  const worksheetRows = items.map((item) => ({
    "Product Name": item.name,
    "Product Code / SKU": item.sku,
    Barcode: item.barcode ?? "",
    Category: item.categoryName ?? "",
    Unit: item.unit,
    "Purchase Price": Number(item.purchasePrice.toFixed(2)),
    "Wholesale Price": Number(item.wholesalePrice.toFixed(2)),
    "Retail Price": Number(item.retailPrice.toFixed(2)),
    "Current Stock": item.currentStock,
    "Minimum Stock": item.minimumStock,
    Status: item.isActive ? "Active" : "Inactive",
    Description: item.description ?? "",
    "Image URL": item.imageUrl ?? "",
  }));

  const worksheet =
    worksheetRows.length > 0
      ? XLSX.utils.json_to_sheet(worksheetRows, {
          header: [...PRODUCT_EXPORT_COLUMNS],
        })
      : XLSX.utils.aoa_to_sheet([[...PRODUCT_EXPORT_COLUMNS]]);

  worksheet["!cols"] = [
    { wch: 28 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 12 },
    { wch: 15 },
    { wch: 15 },
    { wch: 15 },
    { wch: 14 },
    { wch: 14 },
    { wch: 12 },
    { wch: 34 },
    { wch: 30 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Products");

  if (format === "csv") {
    const csvText = XLSX.utils.sheet_to_csv(worksheet);
    return Buffer.from(csvText, "utf-8");
  }

  const out = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
  return Buffer.isBuffer(out) ? out : Buffer.from(out);
}

export function buildSampleTemplateBuffer(format: "csv" | "xlsx"): Buffer {
  const sampleRows = [
    {
      "Product Name": "Premium Arabica Coffee 500g",
      "Product Code / SKU": "BEV-COF-500",
      Barcode: "8901234560012",
      Category: "Beverages",
      Unit: "Pack",
      "Purchase Price": 8.5,
      "Wholesale Price": 10.75,
      "Retail Price": 13.99,
      "Current Stock": 48,
      "Minimum Stock": 12,
      Status: "Active",
      Description: "Whole bean medium roast coffee pack",
      "Image URL": "",
    },
    {
      "Product Name": "Mineral Sparkling Water (24x330ml)",
      "Product Code / SKU": "BEV-WAT-024",
      Barcode: "8901234560029",
      Category: "Beverages",
      Unit: "Carton",
      "Purchase Price": 11.0,
      "Wholesale Price": 14.0,
      "Retail Price": 18.5,
      "Current Stock": 25,
      "Minimum Stock": 8,
      Status: "Active",
      Description: "24 glass bottles per carton",
      "Image URL": "",
    },
  ];

  const worksheet = XLSX.utils.json_to_sheet(sampleRows, {
    header: [...PRODUCT_EXPORT_COLUMNS],
  });
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "ImportTemplate");

  if (format === "csv") {
    return Buffer.from(XLSX.utils.sheet_to_csv(worksheet), "utf-8");
  }
  const out = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
  return Buffer.isBuffer(out) ? out : Buffer.from(out);
}
