import {
  and,
  asc,
  desc,
  eq,
  gt,
  ilike,
  isNull,
  lte,
  or,
  sql,
} from "drizzle-orm";
import { db } from "@/db";
import {
  categories,
  inventoryMovements,
  products,
  type InventoryMovementType,
} from "@/db/schema";
import { NotFoundError, ValidationError } from "@/lib/errors";
import {
  buildPaginatedResult,
  executeDbOperation,
  normalizePagination,
  withTransaction,
  type PaginatedResult,
} from "./base.service";
import type { ProductStockStatus } from "./product.service";

export interface InventoryStockItemDTO {
  id: number;
  sku: string;
  barcode: string | null;
  name: string;
  imageUrl: string | null;
  categoryId: number | null;
  categoryName: string | null;
  categoryIcon: string | null;
  unit: string;
  purchasePrice: number;
  wholesalePrice: number;
  retailPrice: number;
  currentStock: number;
  minimumStock: number;
  stockStatus: ProductStockStatus;
  costValuation: number;
  retailValuation: number;
  isActive: boolean;
  updatedAt: string;
}

export interface InventoryMovementDTO {
  id: number;
  productId: number;
  productName: string;
  sku: string;
  unit: string;
  movementType: InventoryMovementType;
  quantityChange: number;
  previousStock: number;
  newStock: number;
  referenceId: string | null;
  notes: string | null;
  createdAt: string;
}

export interface InventoryOverviewSummary {
  totalSkus: number;
  totalUnitsInStock: number;
  healthyStockCount: number;
  lowStockCount: number;
  outOfStockCount: number;
  totalCostValuation: number;
  totalRetailValuation: number;
}

export interface InventoryOverviewResponse
  extends PaginatedResult<InventoryStockItemDTO> {
  summary: InventoryOverviewSummary;
  recentMovements: InventoryMovementDTO[];
}

export type StockOperationMode = "restock" | "deduct" | "set_exact";

export interface AdjustStockInput {
  productId: number;
  operation: StockOperationMode;
  quantity: number | string;
  minimumStock?: number | string;
  referenceId?: string | null;
  notes?: string | null;
}

function resolveStockStatus(
  currentStock: number,
  minimumStock: number
): ProductStockStatus {
  if (currentStock <= 0) return "out_of_stock";
  if (currentStock <= minimumStock) return "low_stock";
  return "in_stock";
}

export const inventoryService = {
  async getInventoryOverview(params?: {
    page?: number;
    pageSize?: number;
    search?: string;
    categoryId?: string;
    stockStatus?: "all" | ProductStockStatus;
    movementProductId?: number;
  }): Promise<InventoryOverviewResponse> {
    return executeDbOperation(
      "inventoryService.getInventoryOverview",
      async () => {
        const { page, pageSize, offset, search } = normalizePagination(params);
        const conditions = [];

        if (search) {
          const pattern = `%${search}%`;
          conditions.push(
            or(
              ilike(products.name, pattern),
              ilike(products.sku, pattern),
              ilike(products.barcode, pattern)
            )
          );
        }

        if (params?.categoryId && params.categoryId !== "all") {
          if (params.categoryId === "uncategorized") {
            conditions.push(isNull(products.categoryId));
          } else {
            const catNum = Number.parseInt(params.categoryId, 10);
            if (Number.isInteger(catNum) && catNum > 0) {
              conditions.push(eq(products.categoryId, catNum));
            }
          }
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

        const whereClause =
          conditions.length > 0 ? and(...conditions) : undefined;

        const movWhere =
          params?.movementProductId && params.movementProductId > 0
            ? eq(inventoryMovements.productId, params.movementProductId)
            : undefined;

        const [rows, totalRows, summaryRows, movementRows] = await Promise.all([
          db
            .select({
              id: products.id,
              sku: products.sku,
              barcode: products.barcode,
              name: products.name,
              imageUrl: products.imageUrl,
              categoryId: products.categoryId,
              categoryName: categories.name,
              categoryIcon: categories.icon,
              unit: products.unit,
              costPrice: products.costPrice,
              wholesalePrice: products.wholesalePrice,
              sellingPrice: products.sellingPrice,
              stockQuantity: products.stockQuantity,
              lowStockThreshold: products.lowStockThreshold,
              isActive: products.isActive,
              updatedAt: products.updatedAt,
            })
            .from(products)
            .leftJoin(categories, eq(products.categoryId, categories.id))
            .where(whereClause)
            .orderBy(asc(products.stockQuantity), asc(products.name))
            .limit(pageSize)
            .offset(offset),

          db
            .select({ total: sql<number>`count(*)::int` })
            .from(products)
            .where(whereClause),

          db
            .select({
              totalSkus: sql<number>`count(*)::int`,
              totalUnitsInStock: sql<number>`coalesce(sum(greatest(${products.stockQuantity}, 0)), 0)::int`,
              healthyStockCount: sql<number>`count(*) filter (where ${products.stockQuantity} > ${products.lowStockThreshold})::int`,
              lowStockCount: sql<number>`count(*) filter (where ${products.stockQuantity} > 0 and ${products.stockQuantity} <= ${products.lowStockThreshold})::int`,
              outOfStockCount: sql<number>`count(*) filter (where ${products.stockQuantity} <= 0)::int`,
              totalCostValuation: sql<string>`coalesce(sum(greatest(${products.stockQuantity}, 0) * ${products.costPrice}), 0)::text`,
              totalRetailValuation: sql<string>`coalesce(sum(greatest(${products.stockQuantity}, 0) * ${products.sellingPrice}), 0)::text`,
            })
            .from(products),

          db
            .select({
              id: inventoryMovements.id,
              productId: inventoryMovements.productId,
              productName: products.name,
              sku: products.sku,
              unit: products.unit,
              movementType: inventoryMovements.movementType,
              quantityChange: inventoryMovements.quantityChange,
              previousStock: inventoryMovements.previousStock,
              newStock: inventoryMovements.newStock,
              referenceId: inventoryMovements.referenceId,
              notes: inventoryMovements.notes,
              createdAt: inventoryMovements.createdAt,
            })
            .from(inventoryMovements)
            .innerJoin(
              products,
              eq(inventoryMovements.productId, products.id)
            )
            .where(movWhere)
            .orderBy(desc(inventoryMovements.createdAt), desc(inventoryMovements.id))
            .limit(40),
        ]);

        const mappedItems: InventoryStockItemDTO[] = rows.map((r) => {
          const currentStock = Number(r.stockQuantity ?? 0);
          const minimumStock = Number(r.lowStockThreshold ?? 0);
          const purchasePrice = Number.parseFloat(r.costPrice ?? "0") || 0;
          const wholesalePrice =
            Number.parseFloat(r.wholesalePrice ?? "0") || 0;
          const retailPrice = Number.parseFloat(r.sellingPrice ?? "0") || 0;
          const safeQty = Math.max(0, currentStock);

          return {
            id: r.id,
            sku: r.sku,
            barcode: r.barcode ?? null,
            name: r.name,
            imageUrl: r.imageUrl ?? null,
            categoryId: r.categoryId ?? null,
            categoryName: r.categoryName ?? null,
            categoryIcon: r.categoryIcon ?? null,
            unit: r.unit,
            purchasePrice,
            wholesalePrice,
            retailPrice,
            currentStock,
            minimumStock,
            stockStatus: resolveStockStatus(currentStock, minimumStock),
            costValuation: Math.round(safeQty * purchasePrice * 100) / 100,
            retailValuation: Math.round(safeQty * retailPrice * 100) / 100,
            isActive: r.isActive,
            updatedAt: r.updatedAt.toISOString(),
          };
        });

        const total = Number(totalRows[0]?.total ?? 0);
        const paginated = buildPaginatedResult(
          mappedItems,
          total,
          page,
          pageSize
        );
        const s = summaryRows[0];

        return {
          ...paginated,
          summary: {
            totalSkus: Number(s?.totalSkus ?? 0),
            totalUnitsInStock: Number(s?.totalUnitsInStock ?? 0),
            healthyStockCount: Number(s?.healthyStockCount ?? 0),
            lowStockCount: Number(s?.lowStockCount ?? 0),
            outOfStockCount: Number(s?.outOfStockCount ?? 0),
            totalCostValuation:
              Number.parseFloat(s?.totalCostValuation ?? "0") || 0,
            totalRetailValuation:
              Number.parseFloat(s?.totalRetailValuation ?? "0") || 0,
          },
          recentMovements: movementRows.map((m) => ({
            id: m.id,
            productId: m.productId,
            productName: m.productName,
            sku: m.sku,
            unit: m.unit,
            movementType: m.movementType,
            quantityChange: Number(m.quantityChange ?? 0),
            previousStock: Number(m.previousStock ?? 0),
            newStock: Number(m.newStock ?? 0),
            referenceId: m.referenceId ?? null,
            notes: m.notes ?? null,
            createdAt: m.createdAt.toISOString(),
          })),
        };
      }
    );
  },

  async adjustProductStock(input: AdjustStockInput): Promise<{
    productId: number;
    sku: string;
    name: string;
    previousStock: number;
    newStock: number;
    quantityChange: number;
    minimumStock: number;
  }> {
    const productId = Number(input.productId);
    if (!Number.isInteger(productId) || productId <= 0) {
      throw new ValidationError("Please select a valid product.", {
        productId: "Product is required.",
      });
    }

    const validOps: StockOperationMode[] = ["restock", "deduct", "set_exact"];
    if (!validOps.includes(input.operation)) {
      throw new ValidationError("Invalid stock adjustment operation.", {
        operation: "Must be restock, deduct, or set_exact.",
      });
    }

    const parsedQty =
      typeof input.quantity === "string"
        ? Number.parseInt(input.quantity, 10)
        : Math.trunc(Number(input.quantity));

    if (!Number.isFinite(parsedQty)) {
      throw new ValidationError("Please enter a valid whole number quantity.", {
        quantity: "Invalid quantity.",
      });
    }

    if (
      (input.operation === "restock" || input.operation === "deduct") &&
      parsedQty <= 0
    ) {
      throw new ValidationError("Adjustment quantity must be 1 or greater.", {
        quantity: "Quantity must be greater than zero.",
      });
    }

    if (input.operation === "set_exact" && parsedQty < 0) {
      throw new ValidationError("Exact stock quantity cannot be negative.", {
        quantity: "Stock cannot be negative.",
      });
    }

    return withTransaction("inventoryService.adjustProductStock", async (tx) => {
      const prodRows = await tx
        .select({
          id: products.id,
          sku: products.sku,
          name: products.name,
          unit: products.unit,
          stockQuantity: products.stockQuantity,
          lowStockThreshold: products.lowStockThreshold,
        })
        .from(products)
        .where(eq(products.id, productId))
        .limit(1);

      const prod = prodRows[0];
      if (!prod) {
        throw new NotFoundError("Product");
      }

      const previousStock = Number(prod.stockQuantity ?? 0);
      let newStock = previousStock;
      let movementType: InventoryMovementType = "adjustment";

      if (input.operation === "restock") {
        newStock = previousStock + parsedQty;
        movementType = "in";
      } else if (input.operation === "deduct") {
        if (parsedQty > previousStock) {
          throw new ValidationError(
            `Cannot deduct ${parsedQty} ${prod.unit} from "${prod.name}": only ${previousStock} ${prod.unit} currently in stock.`,
            { quantity: `Exceeds current stock (${previousStock}).` }
          );
        }
        newStock = previousStock - parsedQty;
        movementType = "out";
      } else {
        newStock = parsedQty;
        movementType = "adjustment";
      }

      const quantityChange = newStock - previousStock;

      let nextMinStock = Number(prod.lowStockThreshold ?? 0);
      if (input.minimumStock !== undefined && input.minimumStock !== "") {
        const parsedMin =
          typeof input.minimumStock === "string"
            ? Number.parseInt(input.minimumStock, 10)
            : Math.trunc(Number(input.minimumStock));
        if (!Number.isFinite(parsedMin) || parsedMin < 0) {
          throw new ValidationError("Minimum stock must be 0 or greater.", {
            minimumStock: "Cannot be negative.",
          });
        }
        nextMinStock = parsedMin;
      }

      await tx
        .update(products)
        .set({
          stockQuantity: newStock,
          lowStockThreshold: nextMinStock,
          updatedAt: new Date(),
        })
        .where(eq(products.id, productId));

      if (quantityChange !== 0 || input.notes?.trim()) {
        await tx.insert(inventoryMovements).values({
          productId,
          movementType,
          quantityChange,
          previousStock,
          newStock,
          referenceId: input.referenceId?.trim()
            ? input.referenceId.trim().slice(0, 64)
            : prod.sku,
          notes: input.notes?.trim()
            ? input.notes.trim()
            : input.operation === "restock"
            ? "Warehouse stock received"
            : input.operation === "deduct"
            ? "Manual stock deduction"
            : "Physical stock count adjustment",
        });
      }

      return {
        productId,
        sku: prod.sku,
        name: prod.name,
        previousStock,
        newStock,
        quantityChange,
        minimumStock: nextMinStock,
      };
    });
  },
};
