import { and, asc, eq, ilike, isNull, ne, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { categories, products } from "@/db/schema";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { slugify } from "@/lib/utils";
import { executeDbOperation, withTransaction } from "./base.service";

export interface CategoryWithStats {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  icon: string | null;
  imageUrl: string | null;
  isActive: boolean;
  productCount: number;
  activeProductCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CategorySummaryMetrics {
  totalCategories: number;
  activeCategories: number;
  categorizedProducts: number;
  uncategorizedProducts: number;
}

export interface CategoryListResult {
  items: CategoryWithStats[];
  summary: CategorySummaryMetrics;
}

export interface CategoryInput {
  name: string;
  description?: string | null;
  icon?: string | null;
  imageUrl?: string | null;
  isActive?: boolean;
}

export interface DeleteCategoryOptions {
  reassignToCategoryId?: number | null;
  unassignProducts?: boolean;
}

async function generateUniqueCategorySlug(name: string, excludeId?: number): Promise<string> {
  const baseSlug = slugify(name);
  let candidate = baseSlug;
  let suffix = 2;

  while (true) {
    const existing = await db
      .select({ id: categories.id })
      .from(categories)
      .where(
        excludeId
          ? and(eq(categories.slug, candidate), ne(categories.id, excludeId))
          : eq(categories.slug, candidate)
      )
      .limit(1);

    if (existing.length === 0) {
      return candidate;
    }
    candidate = `${baseSlug}-${suffix}`;
    suffix += 1;
  }
}

function mapCategoryRow(row: {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  icon: string | null;
  imageUrl: string | null;
  isActive: boolean;
  productCount: number;
  activeProductCount: number;
  createdAt: Date;
  updatedAt: Date;
}): CategoryWithStats {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    icon: row.icon,
    imageUrl: row.imageUrl,
    isActive: row.isActive,
    productCount: Number(row.productCount ?? 0),
    activeProductCount: Number(row.activeProductCount ?? 0),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export const categoryService = {
  async listCategories(params?: {
    search?: string;
    onlyActive?: boolean;
  }): Promise<CategoryListResult> {
    return executeDbOperation("categoryService.listCategories", async () => {
      const search = params?.search?.trim() ?? "";
      const conditions = [];

      if (params?.onlyActive) {
        conditions.push(eq(categories.isActive, true));
      }

      if (search) {
        const pattern = `%${search}%`;
        conditions.push(
          or(
            ilike(categories.name, pattern),
            ilike(categories.description, pattern),
            ilike(categories.slug, pattern)
          )
        );
      }

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

      const [rows, categoryTotals, productBucketTotals] = await Promise.all([
        db
          .select({
            id: categories.id,
            name: categories.name,
            slug: categories.slug,
            description: categories.description,
            icon: categories.icon,
            imageUrl: categories.imageUrl,
            isActive: categories.isActive,
            createdAt: categories.createdAt,
            updatedAt: categories.updatedAt,
            productCount: sql<number>`count(${products.id})::int`,
            activeProductCount: sql<number>`count(${products.id}) filter (where ${products.isActive} = true)::int`,
          })
          .from(categories)
          .leftJoin(products, eq(products.categoryId, categories.id))
          .where(whereClause)
          .groupBy(categories.id)
          .orderBy(asc(categories.name)),

        db
          .select({
            totalCategories: sql<number>`count(*)::int`,
            activeCategories: sql<number>`count(*) filter (where ${categories.isActive} = true)::int`,
          })
          .from(categories),

        db
          .select({
            categorizedProducts: sql<number>`count(*) filter (where ${products.categoryId} is not null)::int`,
            uncategorizedProducts: sql<number>`count(*) filter (where ${products.categoryId} is null)::int`,
          })
          .from(products),
      ]);

      return {
        items: rows.map(mapCategoryRow),
        summary: {
          totalCategories: Number(categoryTotals[0]?.totalCategories ?? 0),
          activeCategories: Number(categoryTotals[0]?.activeCategories ?? 0),
          categorizedProducts: Number(productBucketTotals[0]?.categorizedProducts ?? 0),
          uncategorizedProducts: Number(productBucketTotals[0]?.uncategorizedProducts ?? 0),
        },
      };
    });
  },

  async getCategoryById(id: number): Promise<CategoryWithStats> {
    if (!Number.isInteger(id) || id <= 0) {
      throw new ValidationError("Invalid category ID.");
    }

    return executeDbOperation("categoryService.getCategoryById", async () => {
      const rows = await db
        .select({
          id: categories.id,
          name: categories.name,
          slug: categories.slug,
          description: categories.description,
          icon: categories.icon,
          imageUrl: categories.imageUrl,
          isActive: categories.isActive,
          createdAt: categories.createdAt,
          updatedAt: categories.updatedAt,
          productCount: sql<number>`count(${products.id})::int`,
          activeProductCount: sql<number>`count(${products.id}) filter (where ${products.isActive} = true)::int`,
        })
        .from(categories)
        .leftJoin(products, eq(products.categoryId, categories.id))
        .where(eq(categories.id, id))
        .groupBy(categories.id)
        .limit(1);

      const row = rows[0];
      if (!row) {
        throw new NotFoundError("Category");
      }
      return mapCategoryRow(row);
    });
  },

  async createCategory(input: CategoryInput): Promise<CategoryWithStats> {
    const trimmedName = (input.name ?? "").trim();
    if (!trimmedName) {
      throw new ValidationError("Category name is required.", {
        name: "Category name is required.",
      });
    }
    if (trimmedName.length > 120) {
      throw new ValidationError("Category name must be 120 characters or fewer.", {
        name: "Maximum 120 characters allowed.",
      });
    }

    return executeDbOperation("categoryService.createCategory", async () => {
      const duplicate = await db
        .select({ id: categories.id, name: categories.name })
        .from(categories)
        .where(sql`lower(${categories.name}) = lower(${trimmedName})`)
        .limit(1);

      if (duplicate.length > 0) {
        throw new ConflictError(
          `A category named "${duplicate[0].name}" already exists.`,
          "DUPLICATE_CATEGORY",
          { name: "Category name is already in use." }
        );
      }

      const slug = await generateUniqueCategorySlug(trimmedName);

      const [inserted] = await db
        .insert(categories)
        .values({
          name: trimmedName,
          slug,
          description: input.description?.trim() ? input.description.trim() : null,
          icon: input.icon?.trim() ? input.icon.trim().slice(0, 64) : null,
          imageUrl: input.imageUrl?.trim() ? input.imageUrl.trim() : null,
          isActive: input.isActive ?? true,
        })
        .returning({ id: categories.id });

      return this.getCategoryById(inserted.id);
    });
  },

  async updateCategory(
    id: number,
    input: Partial<CategoryInput>
  ): Promise<CategoryWithStats> {
    const existing = await this.getCategoryById(id);

    const nextName =
      input.name !== undefined ? input.name.trim() : existing.name;

    if (!nextName) {
      throw new ValidationError("Category name is required.", {
        name: "Category name cannot be empty.",
      });
    }
    if (nextName.length > 120) {
      throw new ValidationError("Category name must be 120 characters or fewer.", {
        name: "Maximum 120 characters allowed.",
      });
    }

    return executeDbOperation("categoryService.updateCategory", async () => {
      const duplicate = await db
        .select({ id: categories.id, name: categories.name })
        .from(categories)
        .where(
          and(
            sql`lower(${categories.name}) = lower(${nextName})`,
            ne(categories.id, id)
          )
        )
        .limit(1);

      if (duplicate.length > 0) {
        throw new ConflictError(
          `Another category named "${duplicate[0].name}" already exists.`,
          "DUPLICATE_CATEGORY",
          { name: "Category name is already in use." }
        );
      }

      const nextSlug =
        nextName.toLowerCase() !== existing.name.toLowerCase()
          ? await generateUniqueCategorySlug(nextName, id)
          : existing.slug;

      await db
        .update(categories)
        .set({
          name: nextName,
          slug: nextSlug,
          description:
            input.description !== undefined
              ? input.description?.trim() || null
              : existing.description,
          icon:
            input.icon !== undefined
              ? input.icon?.trim()?.slice(0, 64) || null
              : existing.icon,
          imageUrl:
            input.imageUrl !== undefined
              ? input.imageUrl?.trim() || null
              : existing.imageUrl,
          isActive:
            input.isActive !== undefined ? Boolean(input.isActive) : existing.isActive,
          updatedAt: new Date(),
        })
        .where(eq(categories.id, id));

      return this.getCategoryById(id);
    });
  },

  async deleteCategory(
    id: number,
    options?: DeleteCategoryOptions
  ): Promise<{ deletedId: number; reassignedProducts: number }> {
    const existing = await this.getCategoryById(id);
    const productCount = existing.productCount;

    if (productCount > 0) {
      const hasValidTarget =
        options?.reassignToCategoryId !== undefined &&
        options?.reassignToCategoryId !== null &&
        Number.isInteger(options.reassignToCategoryId) &&
        options.reassignToCategoryId > 0;

      const shouldUnassign = Boolean(options?.unassignProducts);

      if (!hasValidTarget && !shouldUnassign) {
        throw new ConflictError(
          `Cannot delete "${existing.name}" because ${productCount} product(s) are assigned to it. Reassign those products to another category or move them to Uncategorized first.`,
          "CATEGORY_HAS_PRODUCTS",
          {
            productCount: String(productCount),
            categoryName: existing.name,
          }
        );
      }

      if (hasValidTarget) {
        const targetId = Number(options!.reassignToCategoryId);
        if (targetId === id) {
          throw new ValidationError(
            "Please select a different destination category for reassignment.",
            { reassignToCategoryId: "Destination category must be different." }
          );
        }

        // Verify destination exists
        await this.getCategoryById(targetId);

        return withTransaction("categoryService.deleteAndReassign", async (tx) => {
          await tx
            .update(products)
            .set({
              categoryId: targetId,
              updatedAt: new Date(),
            })
            .where(eq(products.categoryId, id));

          await tx.delete(categories).where(eq(categories.id, id));

          return {
            deletedId: id,
            reassignedProducts: productCount,
          };
        });
      }

      if (shouldUnassign) {
        return withTransaction("categoryService.deleteAndUnassign", async (tx) => {
          await tx
            .update(products)
            .set({
              categoryId: null,
              updatedAt: new Date(),
            })
            .where(eq(products.categoryId, id));

          await tx.delete(categories).where(eq(categories.id, id));

          return {
            deletedId: id,
            reassignedProducts: productCount,
          };
        });
      }
    }

    return executeDbOperation("categoryService.deleteEmptyCategory", async () => {
      // Double-check no products slipped in concurrently
      const attached = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(products)
        .where(
          and(eq(products.categoryId, id), sql`${ isNull(products.categoryId) } is false`)
        );

      if (Number(attached[0]?.count ?? 0) > 0) {
        throw new ConflictError(
          `Category "${existing.name}" now contains products and requires reassignment before deletion.`,
          "CATEGORY_HAS_PRODUCTS"
        );
      }

      await db.delete(categories).where(eq(categories.id, id));
      return { deletedId: id, reassignedProducts: 0 };
    });
  },
};
