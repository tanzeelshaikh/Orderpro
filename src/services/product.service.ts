import {
  and,
  asc,
  desc,
  eq,
  gt,
  ilike,
  isNull,
  lte,
  ne,
  or,
  sql,
} from "drizzle-orm";
import { db } from "@/db";
import {
  categories,
  inventoryMovements,
  orderItems,
  products,
} from "@/db/schema";
import { APP_CONFIG } from "@/config/app.config";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { slugify } from "@/lib/utils";
import {
  buildPaginatedResult,
  executeDbOperation,
  normalizePagination,
  withTransaction,
  type PaginatedResult,
} from "./base.service";

export type ProductStockStatus = "in_stock" | "low_stock" | "out_of_stock";
export type ProductSearchField = "all" | "name" | "sku" | "barcode";
export type ProductSortOption =
  | "newest"
  | "name_asc"
  | "name_desc"
  | "price_asc"
  | "price_desc"
  | "stock_asc"
  | "stock_desc";

export interface ProductDTO {
  id: number;
  name: string;
  sku: string;
  barcode: string | null;
  imageUrl: string | null;
  categoryId: number | null;
  categoryName: string | null;
  categoryIcon: string | null;
  description: string | null;
  purchasePrice: number;
  wholesalePrice: number;
  retailPrice: number;
  currentStock: number;
  minimumStock: number;
  unit: string;
  isActive: boolean;
  stockStatus: ProductStockStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ProductCatalogMetrics {
  totalProducts: number;
  activeProducts: number;
  lowStockCount: number;
  outOfStockCount: number;
  inventoryCostValue: number;
  inventoryRetailValue: number;
}

export interface ProductListResponse extends PaginatedResult<ProductDTO> {
  summary: ProductCatalogMetrics;
}

export interface ProductListParams {
  page?: number;
  pageSize?: number;
  search?: string;
  searchField?: ProductSearchField;
  categoryId?: string; // "all" | "uncategorized" | "<id>"
  status?: "all" | "active" | "inactive";
  stockStatus?: "all" | ProductStockStatus;
  sortBy?: ProductSortOption;
}

export interface ProductInput {
  name: string;
  sku: string;
  barcode?: string | null;
  imageUrl?: string | null;
  categoryId?: number | null;
  description?: string | null;
  purchasePrice: number | string;
  wholesalePrice: number | string;
  retailPrice: number | string;
  currentStock: number | string;
  minimumStock: number | string;
  unit: string;
  isActive?: boolean;
}

export interface DuplicateCheckResult {
  hasBlockingConflict: boolean;
  skuConflict: { id: number; name: string; sku: string } | null;
  barcodeConflict: { id: number; name: string; sku: string; barcode: string } | null;
  nameMatch: { id: number; name: string; sku: string } | null;
}

export interface BulkImportRowInput {
  name: string;
  sku: string;
  barcode?: string | null;
  categoryName?: string | null;
  description?: string | null;
  purchasePrice?: number | string;
  wholesalePrice?: number | string;
  retailPrice?: number | string;
  currentStock?: number | string;
  minimumStock?: number | string;
  unit?: string;
  isActive?: boolean | string;
  imageUrl?: string | null;
}

export interface BulkImportResult {
  importedCount: number;
  updatedCount: number;
  skippedCount: number;
  categoriesCreatedCount: number;
  rowErrors: Array<{
    rowNumber: number;
    sku: string;
    name: string;
    reason: string;
  }>;
}

function computeStockStatus(currentStock: number, minimumStock: number): ProductStockStatus {
  if (currentStock <= 0) return "out_of_stock";
  if (currentStock <= minimumStock) return "low_stock";
  return "in_stock";
}

function parseNonNegativePrice(
  raw: number | string | undefined,
  fieldLabel: string,
  fieldKey: string
): string {
  const num = typeof raw === "string" ? Number.parseFloat(raw) : Number(raw ?? 0);
  if (!Number.isFinite(num) || num < 0) {
    throw new ValidationError(`${fieldLabel} must be a valid non-negative amount.`, {
      [fieldKey]: `${fieldLabel} cannot be negative.`,
    });
  }
  return num.toFixed(2);
}

function parseIntegerStock(
  raw: number | string | undefined,
  fieldLabel: string,
  fieldKey: string,
  allowNegative = false
): number {
  const num = typeof raw === "string" ? Number.parseInt(raw, 10) : Math.trunc(Number(raw ?? 0));
  if (!Number.isFinite(num) || (!allowNegative && num < 0)) {
    throw new ValidationError(`${fieldLabel} must be a whole number zero or greater.`, {
      [fieldKey]: `${fieldLabel} must be 0 or greater.`,
    });
  }
  return num;
}

function mapProductRow(row: {
  id: number;
  name: string;
  sku: string;
  barcode: string | null;
  imageUrl: string | null;
  categoryId: number | null;
  categoryName: string | null;
  categoryIcon: string | null;
  description: string | null;
  costPrice: string;
  wholesalePrice: string;
  sellingPrice: string;
  stockQuantity: number;
  lowStockThreshold: number;
  unit: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}): ProductDTO {
  const currentStock = Number(row.stockQuantity ?? 0);
  const minimumStock = Number(row.lowStockThreshold ?? 0);

  return {
    id: row.id,
    name: row.name,
    sku: row.sku,
    barcode: row.barcode,
    imageUrl: row.imageUrl,
    categoryId: row.categoryId,
    categoryName: row.categoryName ?? null,
    categoryIcon: row.categoryIcon ?? null,
    description: row.description,
    purchasePrice: Number.parseFloat(row.costPrice ?? "0") || 0,
    wholesalePrice: Number.parseFloat(row.wholesalePrice ?? "0") || 0,
    retailPrice: Number.parseFloat(row.sellingPrice ?? "0") || 0,
    currentStock,
    minimumStock,
    unit: row.unit,
    isActive: row.isActive,
    stockStatus: computeStockStatus(currentStock, minimumStock),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function buildProductWhereConditions(params?: ProductListParams) {
  const conditions = [];
  const search = params?.search?.trim() ?? "";
  const searchField = params?.searchField ?? "all";

  if (search) {
    const pattern = `%${search}%`;
    if (searchField === "name") {
      conditions.push(ilike(products.name, pattern));
    } else if (searchField === "sku") {
      conditions.push(ilike(products.sku, pattern));
    } else if (searchField === "barcode") {
      conditions.push(ilike(products.barcode, pattern));
    } else {
      conditions.push(
        or(
          ilike(products.name, pattern),
          ilike(products.sku, pattern),
          ilike(products.barcode, pattern)
        )
      );
    }
  }

  if (params?.categoryId && params.categoryId !== "all") {
    if (params.categoryId === "uncategorized") {
      conditions.push(isNull(products.categoryId));
    } else {
      const numericCatId = Number.parseInt(params.categoryId, 10);
      if (Number.isInteger(numericCatId) && numericCatId > 0) {
        conditions.push(eq(products.categoryId, numericCatId));
      }
    }
  }

  if (params?.status === "active") {
    conditions.push(eq(products.isActive, true));
  } else if (params?.status === "inactive") {
    conditions.push(eq(products.isActive, false));
  }

  if (params?.stockStatus === "out_of_stock") {
    conditions.push(lte(products.stockQuantity, 0));
  } else if (params?.stockStatus === "low_stock") {
    conditions.push(
      and(
        gt(products.stockQuantity, 0),
        lte(products.stockQuantity, products.lowStockThreshold)
      )
    );
  } else if (params?.stockStatus === "in_stock") {
    conditions.push(gt(products.stockQuantity, products.lowStockThreshold));
  }

  return conditions.length > 0 ? and(...conditions) : undefined;
}

function buildOrderBy(sortBy?: ProductSortOption) {
  switch (sortBy) {
    case "name_asc":
      return [asc(products.name), desc(products.id)];
    case "name_desc":
      return [desc(products.name), desc(products.id)];
    case "price_asc":
      return [asc(products.sellingPrice), desc(products.id)];
    case "price_desc":
      return [desc(products.sellingPrice), desc(products.id)];
    case "stock_asc":
      return [asc(products.stockQuantity), asc(products.name)];
    case "stock_desc":
      return [desc(products.stockQuantity), asc(products.name)];
    case "newest":
    default:
      return [desc(products.createdAt), desc(products.id)];
  }
}

export const productService = {
  async listProducts(params?: ProductListParams): Promise<ProductListResponse> {
    return executeDbOperation("productService.listProducts", async () => {
      const { page, pageSize, offset } = normalizePagination(params);
      const whereClause = buildProductWhereConditions(params);
      const orderByClauses = buildOrderBy(params?.sortBy);

      const [rows, filteredTotalRows, catalogMetricsRows] = await Promise.all([
        db
          .select({
            id: products.id,
            name: products.name,
            sku: products.sku,
            barcode: products.barcode,
            imageUrl: products.imageUrl,
            categoryId: products.categoryId,
            categoryName: categories.name,
            categoryIcon: categories.icon,
            description: products.description,
            costPrice: products.costPrice,
            wholesalePrice: products.wholesalePrice,
            sellingPrice: products.sellingPrice,
            stockQuantity: products.stockQuantity,
            lowStockThreshold: products.lowStockThreshold,
            unit: products.unit,
            isActive: products.isActive,
            createdAt: products.createdAt,
            updatedAt: products.updatedAt,
          })
          .from(products)
          .leftJoin(categories, eq(products.categoryId, categories.id))
          .where(whereClause)
          .orderBy(...orderByClauses)
          .limit(pageSize)
          .offset(offset),

        db
          .select({ total: sql<number>`count(*)::int` })
          .from(products)
          .where(whereClause),

        db
          .select({
            totalProducts: sql<number>`count(*)::int`,
            activeProducts: sql<number>`count(*) filter (where ${products.isActive} = true)::int`,
            lowStockCount: sql<number>`count(*) filter (where ${products.stockQuantity} > 0 and ${products.stockQuantity} <= ${products.lowStockThreshold})::int`,
            outOfStockCount: sql<number>`count(*) filter (where ${products.stockQuantity} <= 0)::int`,
            inventoryCostValue: sql<string>`coalesce(sum(greatest(${products.stockQuantity}, 0) * ${products.costPrice}), 0)::text`,
            inventoryRetailValue: sql<string>`coalesce(sum(greatest(${products.stockQuantity}, 0) * ${products.sellingPrice}), 0)::text`,
          })
          .from(products),
      ]);

      const total = Number(filteredTotalRows[0]?.total ?? 0);
      const metrics = catalogMetricsRows[0];
      const paginated = buildPaginatedResult(
        rows.map(mapProductRow),
        total,
        page,
        pageSize
      );

      return {
        ...paginated,
        summary: {
          totalProducts: Number(metrics?.totalProducts ?? 0),
          activeProducts: Number(metrics?.activeProducts ?? 0),
          lowStockCount: Number(metrics?.lowStockCount ?? 0),
          outOfStockCount: Number(metrics?.outOfStockCount ?? 0),
          inventoryCostValue:
            Number.parseFloat(metrics?.inventoryCostValue ?? "0") || 0,
          inventoryRetailValue:
            Number.parseFloat(metrics?.inventoryRetailValue ?? "0") || 0,
        },
      };
    });
  },

  async exportProducts(params?: ProductListParams): Promise<ProductDTO[]> {
    return executeDbOperation("productService.exportProducts", async () => {
      const whereClause = buildProductWhereConditions(params);
      const orderByClauses = buildOrderBy(params?.sortBy);

      const rows = await db
        .select({
          id: products.id,
          name: products.name,
          sku: products.sku,
          barcode: products.barcode,
          imageUrl: products.imageUrl,
          categoryId: products.categoryId,
          categoryName: categories.name,
          categoryIcon: categories.icon,
          description: products.description,
          costPrice: products.costPrice,
          wholesalePrice: products.wholesalePrice,
          sellingPrice: products.sellingPrice,
          stockQuantity: products.stockQuantity,
          lowStockThreshold: products.lowStockThreshold,
          unit: products.unit,
          isActive: products.isActive,
          createdAt: products.createdAt,
          updatedAt: products.updatedAt,
        })
        .from(products)
        .leftJoin(categories, eq(products.categoryId, categories.id))
        .where(whereClause)
        .orderBy(...orderByClauses);

      return rows.map(mapProductRow);
    });
  },

  async getProductById(id: number): Promise<ProductDTO> {
    if (!Number.isInteger(id) || id <= 0) {
      throw new ValidationError("Invalid product ID.");
    }

    return executeDbOperation("productService.getProductById", async () => {
      const rows = await db
        .select({
          id: products.id,
          name: products.name,
          sku: products.sku,
          barcode: products.barcode,
          imageUrl: products.imageUrl,
          categoryId: products.categoryId,
          categoryName: categories.name,
          categoryIcon: categories.icon,
          description: products.description,
          costPrice: products.costPrice,
          wholesalePrice: products.wholesalePrice,
          sellingPrice: products.sellingPrice,
          stockQuantity: products.stockQuantity,
          lowStockThreshold: products.lowStockThreshold,
          unit: products.unit,
          isActive: products.isActive,
          createdAt: products.createdAt,
          updatedAt: products.updatedAt,
        })
        .from(products)
        .leftJoin(categories, eq(products.categoryId, categories.id))
        .where(eq(products.id, id))
        .limit(1);

      const row = rows[0];
      if (!row) {
        throw new NotFoundError("Product");
      }
      return mapProductRow(row);
    });
  },

  async checkDuplicateProduct(params: {
    name?: string;
    sku?: string;
    barcode?: string | null;
    excludeId?: number;
  }): Promise<DuplicateCheckResult> {
    return executeDbOperation("productService.checkDuplicateProduct", async () => {
      const trimmedName = params.name?.trim() ?? "";
      const trimmedSku = params.sku?.trim() ?? "";
      const trimmedBarcode = params.barcode?.trim() ?? "";
      const excludeCondition =
        params.excludeId && Number.isInteger(params.excludeId) && params.excludeId > 0
          ? ne(products.id, params.excludeId)
          : undefined;

      const [skuRows, barcodeRows, nameRows] = await Promise.all([
        trimmedSku
          ? db
              .select({
                id: products.id,
                name: products.name,
                sku: products.sku,
              })
              .from(products)
              .where(
                excludeCondition
                  ? and(
                      sql`lower(${products.sku}) = lower(${trimmedSku})`,
                      excludeCondition
                    )
                  : sql`lower(${products.sku}) = lower(${trimmedSku})`
              )
              .limit(1)
          : Promise.resolve([]),

        trimmedBarcode
          ? db
              .select({
                id: products.id,
                name: products.name,
                sku: products.sku,
                barcode: products.barcode,
              })
              .from(products)
              .where(
                excludeCondition
                  ? and(
                      sql`lower(${products.barcode}) = lower(${trimmedBarcode})`,
                      excludeCondition
                    )
                  : sql`lower(${products.barcode}) = lower(${trimmedBarcode})`
              )
              .limit(1)
          : Promise.resolve([]),

        trimmedName
          ? db
              .select({
                id: products.id,
                name: products.name,
                sku: products.sku,
              })
              .from(products)
              .where(
                excludeCondition
                  ? and(
                      sql`lower(${products.name}) = lower(${trimmedName})`,
                      excludeCondition
                    )
                  : sql`lower(${products.name}) = lower(${trimmedName})`
              )
              .limit(1)
          : Promise.resolve([]),
      ]);

      const skuConflict = skuRows[0] ?? null;
      const barcodeConflict =
        barcodeRows[0] && barcodeRows[0].barcode
          ? {
              id: barcodeRows[0].id,
              name: barcodeRows[0].name,
              sku: barcodeRows[0].sku,
              barcode: barcodeRows[0].barcode,
            }
          : null;
      const nameMatch = nameRows[0] ?? null;

      return {
        hasBlockingConflict: Boolean(skuConflict || barcodeConflict),
        skuConflict,
        barcodeConflict,
        nameMatch,
      };
    });
  },

  async createProduct(input: ProductInput): Promise<ProductDTO> {
    const name = (input.name ?? "").trim();
    const sku = (input.sku ?? "").trim();
    const barcode = input.barcode?.trim() ? input.barcode.trim() : null;
    const unit = (input.unit ?? "").trim() || APP_CONFIG.products.defaultUnit;

    const validationDetails: Record<string, string> = {};
    if (!name) validationDetails.name = "Product name is required.";
    if (!sku) validationDetails.sku = "Product Code / SKU is required.";
    if (!unit) validationDetails.unit = "Unit is required.";
    if (name.length > 180) validationDetails.name = "Maximum 180 characters allowed.";
    if (sku.length > 64) validationDetails.sku = "Maximum 64 characters allowed.";
    if (barcode && barcode.length > 100) {
      validationDetails.barcode = "Barcode must be 100 characters or fewer.";
    }

    if (Object.keys(validationDetails).length > 0) {
      throw new ValidationError("Please correct the highlighted product fields.", validationDetails);
    }

    const costPrice = parseNonNegativePrice(
      input.purchasePrice,
      "Purchase price",
      "purchasePrice"
    );
    const wholesalePrice = parseNonNegativePrice(
      input.wholesalePrice,
      "Wholesale price",
      "wholesalePrice"
    );
    const sellingPrice = parseNonNegativePrice(
      input.retailPrice,
      "Retail price",
      "retailPrice"
    );
    const stockQuantity = parseIntegerStock(
      input.currentStock,
      "Current stock",
      "currentStock"
    );
    const lowStockThreshold = parseIntegerStock(
      input.minimumStock ?? APP_CONFIG.inventory.defaultLowStockThreshold,
      "Minimum stock",
      "minimumStock"
    );

    const dupCheck = await this.checkDuplicateProduct({ name, sku, barcode });
    if (dupCheck.hasBlockingConflict) {
      const conflictDetails: Record<string, string> = {};
      const messages: string[] = [];
      if (dupCheck.skuConflict) {
        conflictDetails.sku = `SKU "${sku}" is already assigned to "${dupCheck.skuConflict.name}".`;
        messages.push(conflictDetails.sku);
      }
      if (dupCheck.barcodeConflict) {
        conflictDetails.barcode = `Barcode "${barcode}" is already assigned to "${dupCheck.barcodeConflict.name}" (${dupCheck.barcodeConflict.sku}).`;
        messages.push(conflictDetails.barcode);
      }
      throw new ConflictError(
        messages.join(" "),
        "DUPLICATE_PRODUCT",
        conflictDetails
      );
    }

    let categoryId: number | null = null;
    if (input.categoryId !== undefined && input.categoryId !== null) {
      const parsedCatId = Number(input.categoryId);
      if (Number.isInteger(parsedCatId) && parsedCatId > 0) {
        const catExists = await db
          .select({ id: categories.id })
          .from(categories)
          .where(eq(categories.id, parsedCatId))
          .limit(1);
        if (catExists.length === 0) {
          throw new ValidationError("Selected category does not exist.", {
            categoryId: "Invalid category selected.",
          });
        }
        categoryId = parsedCatId;
      }
    }

    const createdId = await withTransaction("productService.createProduct", async (tx) => {
      const [inserted] = await tx
        .insert(products)
        .values({
          name,
          sku,
          barcode,
          imageUrl: input.imageUrl?.trim() ? input.imageUrl.trim() : null,
          categoryId,
          description: input.description?.trim() ? input.description.trim() : null,
          costPrice,
          wholesalePrice,
          sellingPrice,
          stockQuantity,
          lowStockThreshold,
          unit: unit.slice(0, 64),
          isActive: input.isActive ?? true,
        })
        .returning({ id: products.id });

      if (stockQuantity > 0) {
        await tx.insert(inventoryMovements).values({
          productId: inserted.id,
          movementType: "in",
          quantityChange: stockQuantity,
          previousStock: 0,
          newStock: stockQuantity,
          referenceId: sku,
          notes: "Initial stock recorded on product creation",
        });
      }

      return inserted.id;
    });

    return this.getProductById(createdId);
  },

  async updateProduct(
    id: number,
    input: Partial<ProductInput>
  ): Promise<ProductDTO> {
    const existing = await this.getProductById(id);

    const name = input.name !== undefined ? input.name.trim() : existing.name;
    const sku = input.sku !== undefined ? input.sku.trim() : existing.sku;
    const barcode =
      input.barcode !== undefined
        ? input.barcode?.trim()
          ? input.barcode.trim()
          : null
        : existing.barcode;
    const unit =
      input.unit !== undefined
        ? input.unit.trim() || APP_CONFIG.products.defaultUnit
        : existing.unit;

    const validationDetails: Record<string, string> = {};
    if (!name) validationDetails.name = "Product name is required.";
    if (!sku) validationDetails.sku = "Product Code / SKU is required.";
    if (name.length > 180) validationDetails.name = "Maximum 180 characters allowed.";
    if (sku.length > 64) validationDetails.sku = "Maximum 64 characters allowed.";
    if (barcode && barcode.length > 100) {
      validationDetails.barcode = "Barcode must be 100 characters or fewer.";
    }

    if (Object.keys(validationDetails).length > 0) {
      throw new ValidationError("Please correct the highlighted product fields.", validationDetails);
    }

    const costPrice =
      input.purchasePrice !== undefined
        ? parseNonNegativePrice(input.purchasePrice, "Purchase price", "purchasePrice")
        : existing.purchasePrice.toFixed(2);
    const wholesalePrice =
      input.wholesalePrice !== undefined
        ? parseNonNegativePrice(input.wholesalePrice, "Wholesale price", "wholesalePrice")
        : existing.wholesalePrice.toFixed(2);
    const sellingPrice =
      input.retailPrice !== undefined
        ? parseNonNegativePrice(input.retailPrice, "Retail price", "retailPrice")
        : existing.retailPrice.toFixed(2);
    const stockQuantity =
      input.currentStock !== undefined
        ? parseIntegerStock(input.currentStock, "Current stock", "currentStock")
        : existing.currentStock;
    const lowStockThreshold =
      input.minimumStock !== undefined
        ? parseIntegerStock(input.minimumStock, "Minimum stock", "minimumStock")
        : existing.minimumStock;

    // Exclude current product ID so editing a product never falsely conflicts with itself
    const dupCheck = await this.checkDuplicateProduct({
      name,
      sku,
      barcode,
      excludeId: id,
    });

    if (dupCheck.hasBlockingConflict) {
      const conflictDetails: Record<string, string> = {};
      const messages: string[] = [];
      if (dupCheck.skuConflict) {
        conflictDetails.sku = `SKU "${sku}" is already assigned to "${dupCheck.skuConflict.name}".`;
        messages.push(conflictDetails.sku);
      }
      if (dupCheck.barcodeConflict) {
        conflictDetails.barcode = `Barcode "${barcode}" is already assigned to "${dupCheck.barcodeConflict.name}" (${dupCheck.barcodeConflict.sku}).`;
        messages.push(conflictDetails.barcode);
      }
      throw new ConflictError(
        messages.join(" "),
        "DUPLICATE_PRODUCT",
        conflictDetails
      );
    }

    let categoryId: number | null = existing.categoryId;
    if (input.categoryId !== undefined) {
      if (input.categoryId === null || Number(input.categoryId) <= 0) {
        categoryId = null;
      } else {
        const parsedCatId = Number(input.categoryId);
        const catExists = await db
          .select({ id: categories.id })
          .from(categories)
          .where(eq(categories.id, parsedCatId))
          .limit(1);
        if (catExists.length === 0) {
          throw new ValidationError("Selected category does not exist.", {
            categoryId: "Invalid category selected.",
          });
        }
        categoryId = parsedCatId;
      }
    }

    await withTransaction("productService.updateProduct", async (tx) => {
      // Update strictly in-place by unique primary key `id` — never inserts duplicates
      await tx
        .update(products)
        .set({
          name,
          sku,
          barcode,
          imageUrl:
            input.imageUrl !== undefined
              ? input.imageUrl?.trim() || null
              : existing.imageUrl,
          categoryId,
          description:
            input.description !== undefined
              ? input.description?.trim() || null
              : existing.description,
          costPrice,
          wholesalePrice,
          sellingPrice,
          stockQuantity,
          lowStockThreshold,
          unit: unit.slice(0, 64),
          isActive:
            input.isActive !== undefined ? Boolean(input.isActive) : existing.isActive,
          updatedAt: new Date(),
        })
        .where(eq(products.id, id));

      if (stockQuantity !== existing.currentStock) {
        await tx.insert(inventoryMovements).values({
          productId: id,
          movementType: "adjustment",
          quantityChange: stockQuantity - existing.currentStock,
          previousStock: existing.currentStock,
          newStock: stockQuantity,
          referenceId: sku,
          notes: "Stock updated via Product Management",
        });
      }
    });

    return this.getProductById(id);
  },

  async deleteProduct(id: number): Promise<{ deletedId: number; sku: string }> {
    const existing = await this.getProductById(id);

    return executeDbOperation("productService.deleteProduct", async () => {
      // Historical order_items retain full product snapshots (name, SKU, barcode,
      // category, unit, and prices) while product_id transitions to NULL safely.
      await db.delete(products).where(eq(products.id, id));
      return { deletedId: id, sku: existing.sku };
    });
  },

  async bulkImportProducts(
    rows: BulkImportRowInput[],
    options?: { duplicateStrategy?: "skip" | "update" }
  ): Promise<BulkImportResult> {
    if (!Array.isArray(rows) || rows.length === 0) {
      throw new ValidationError("No product rows found in the uploaded file.");
    }
    if (rows.length > 2000) {
      throw new ValidationError("Bulk import supports up to 2,000 rows per upload.");
    }

    const duplicateStrategy = options?.duplicateStrategy ?? "skip";

    return executeDbOperation("productService.bulkImportProducts", async () => {
      let importedCount = 0;
      let updatedCount = 0;
      let skippedCount = 0;
      let categoriesCreatedCount = 0;
      const rowErrors: BulkImportResult["rowErrors"] = [];

      // Cache categories by lowercase name
      const allCats = await db
        .select({ id: categories.id, name: categories.name, slug: categories.slug })
        .from(categories);
      const categoryByLowerName = new Map<string, number>();
      const usedSlugs = new Set<string>();

      for (const c of allCats) {
        categoryByLowerName.set(c.name.toLowerCase().trim(), c.id);
        usedSlugs.add(c.slug);
      }

      // Cache existing products by lowercase SKU & lowercase Barcode
      const existingProducts = await db
        .select({
          id: products.id,
          sku: products.sku,
          barcode: products.barcode,
          stockQuantity: products.stockQuantity,
        })
        .from(products);

      const productByLowerSku = new Map<
        string,
        { id: number; sku: string; barcode: string | null; stockQuantity: number }
      >();
      const productIdByLowerBarcode = new Map<string, number>();

      for (const p of existingProducts) {
        productByLowerSku.set(p.sku.toLowerCase().trim(), p);
        if (p.barcode) {
          productIdByLowerBarcode.set(p.barcode.toLowerCase().trim(), p.id);
        }
      }

      const resolveOrCreateCategoryId = async (rawCategoryName?: string | null) => {
        const cleanCat = rawCategoryName?.trim() ?? "";
        if (!cleanCat) return null;

        const key = cleanCat.toLowerCase();
        const cached = categoryByLowerName.get(key);
        if (cached) return cached;

        const baseSlug = slugify(cleanCat);
        let slug = baseSlug;
        let idx = 2;
        while (usedSlugs.has(slug)) {
          slug = `${baseSlug}-${idx}`;
          idx += 1;
        }

        const [createdCat] = await db
          .insert(categories)
          .values({
            name: cleanCat.slice(0, 120),
            slug,
            isActive: true,
          })
          .returning({ id: categories.id });

        usedSlugs.add(slug);
        categoryByLowerName.set(key, createdCat.id);
        categoriesCreatedCount += 1;
        return createdCat.id;
      };

      for (let index = 0; index < rows.length; index += 1) {
        const raw = rows[index];
        const rowNumber = index + 2; // Header is row 1
        const name = String(raw.name ?? "").trim();
        const sku = String(raw.sku ?? "").trim();
        const barcode = raw.barcode ? String(raw.barcode).trim() || null : null;

        if (!name || !sku) {
          skippedCount += 1;
          rowErrors.push({
            rowNumber,
            sku: sku || "—",
            name: name || "—",
            reason: "Missing required Product Name or Product Code / SKU.",
          });
          continue;
        }

        try {
          const costPrice = parseNonNegativePrice(
            raw.purchasePrice ?? 0,
            "Purchase price",
            "purchasePrice"
          );
          const wholesalePrice = parseNonNegativePrice(
            raw.wholesalePrice ?? 0,
            "Wholesale price",
            "wholesalePrice"
          );
          const sellingPrice = parseNonNegativePrice(
            raw.retailPrice ?? 0,
            "Retail price",
            "retailPrice"
          );
          const stockQuantity = parseIntegerStock(
            raw.currentStock ?? 0,
            "Current stock",
            "currentStock"
          );
          const lowStockThreshold = parseIntegerStock(
            raw.minimumStock ?? APP_CONFIG.inventory.defaultLowStockThreshold,
            "Minimum stock",
            "minimumStock"
          );
          const unit =
            String(raw.unit ?? "").trim().slice(0, 64) ||
            APP_CONFIG.products.defaultUnit;

          const isActiveRaw = raw.isActive;
          const isActive =
            typeof isActiveRaw === "boolean"
              ? isActiveRaw
              : typeof isActiveRaw === "string"
              ? !["false", "0", "inactive", "no"].includes(
                  isActiveRaw.trim().toLowerCase()
                )
              : true;

          const existingBySku = productByLowerSku.get(sku.toLowerCase());
          const existingBarcodeOwnerId = barcode
            ? productIdByLowerBarcode.get(barcode.toLowerCase())
            : undefined;

          if (existingBySku) {
            if (duplicateStrategy === "skip") {
              skippedCount += 1;
              rowErrors.push({
                rowNumber,
                sku,
                name,
                reason: `Duplicate SKU "${sku}" skipped.`,
              });
              continue;
            }

            if (
              existingBarcodeOwnerId &&
              existingBarcodeOwnerId !== existingBySku.id
            ) {
              skippedCount += 1;
              rowErrors.push({
                rowNumber,
                sku,
                name,
                reason: `Barcode "${barcode}" already belongs to another product.`,
              });
              continue;
            }

            const categoryId = await resolveOrCreateCategoryId(raw.categoryName);

            await db
              .update(products)
              .set({
                name: name.slice(0, 180),
                barcode,
                categoryId,
                description: raw.description ? String(raw.description).trim() || null : null,
                costPrice,
                wholesalePrice,
                sellingPrice,
                stockQuantity,
                lowStockThreshold,
                unit,
                isActive,
                imageUrl: raw.imageUrl ? String(raw.imageUrl).trim() || null : undefined,
                updatedAt: new Date(),
              })
              .where(eq(products.id, existingBySku.id));

            if (barcode) {
              productIdByLowerBarcode.set(barcode.toLowerCase(), existingBySku.id);
            }
            updatedCount += 1;
            continue;
          }

          // New SKU, check barcode collision
          if (existingBarcodeOwnerId) {
            skippedCount += 1;
            rowErrors.push({
              rowNumber,
              sku,
              name,
              reason: `Duplicate Barcode "${barcode}" already assigned to another SKU.`,
            });
            continue;
          }

          const categoryId = await resolveOrCreateCategoryId(raw.categoryName);

          const [created] = await db
            .insert(products)
            .values({
              name: name.slice(0, 180),
              sku: sku.slice(0, 64),
              barcode: barcode ? barcode.slice(0, 100) : null,
              categoryId,
              description: raw.description ? String(raw.description).trim() || null : null,
              costPrice,
              wholesalePrice,
              sellingPrice,
              stockQuantity,
              lowStockThreshold,
              unit,
              isActive,
              imageUrl: raw.imageUrl ? String(raw.imageUrl).trim() || null : null,
            })
            .returning({ id: products.id });

          if (stockQuantity > 0) {
            await db.insert(inventoryMovements).values({
              productId: created.id,
              movementType: "in",
              quantityChange: stockQuantity,
              previousStock: 0,
              newStock: stockQuantity,
              referenceId: sku,
              notes: "Initial stock via bulk product import",
            });
          }

          productByLowerSku.set(sku.toLowerCase(), {
            id: created.id,
            sku,
            barcode,
            stockQuantity,
          });
          if (barcode) {
            productIdByLowerBarcode.set(barcode.toLowerCase(), created.id);
          }
          importedCount += 1;
        } catch (err) {
          skippedCount += 1;
          rowErrors.push({
            rowNumber,
            sku,
            name,
            reason: err instanceof Error ? err.message : "Invalid row data.",
          });
        }
      }

      return {
        importedCount,
        updatedCount,
        skippedCount,
        categoriesCreatedCount,
        rowErrors,
      };
    });
  },
};
