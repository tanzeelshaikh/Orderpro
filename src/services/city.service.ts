import { and, asc, desc, eq, ilike, ne, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { cities, customers, orders, salesmen } from "@/db/schema";
import type { OrderStatus, PaymentStatus } from "@/db/schema";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { executeDbOperation, withTransaction } from "./base.service";

export interface CityWithStats {
  id: number;
  name: string;
  description: string | null;
  isActive: boolean;
  customerCount: number;
  activeCustomerCount: number;
  salesmanCount: number;
  activeSalesmanCount: number;
  orderCount: number;
  totalSales: number;
  createdAt: string;
  updatedAt: string;
}

export interface CitySummaryMetrics {
  totalCities: number;
  activeCities: number;
  assignedCustomers: number;
  assignedSalesmen: number;
}

export interface CityListResult {
  items: CityWithStats[];
  summary: CitySummaryMetrics;
}

export interface CityCustomerItem {
  id: number;
  code: string;
  name: string;
  shopName: string | null;
  phone: string | null;
  customerType: string;
  salesmanId: number | null;
  salesmanName: string | null;
  outstandingBalance: number;
  isActive: boolean;
}

export interface CitySalesmanItem {
  id: number;
  code: string;
  name: string;
  phone: string | null;
  assignedCustomersCount: number;
  totalOrders: number;
  isActive: boolean;
}

export interface CityOrderItem {
  id: number;
  orderNumber: string;
  customerId: number;
  customerName: string;
  shopName: string | null;
  salesmanId: number | null;
  salesmanName: string | null;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  totalAmount: number;
  orderDate: string;
}

export interface CityDetailsDTO {
  city: CityWithStats;
  customers: CityCustomerItem[];
  salesmen: CitySalesmanItem[];
  orders: CityOrderItem[];
}

export interface CityInput {
  name: string;
  description?: string | null;
  isActive?: boolean;
}

export interface DeleteCityOptions {
  reassignToCityId?: number | null;
  unassignEntities?: boolean;
}

function mapCityRow(row: {
  id: number;
  name: string;
  description: string | null;
  isActive: boolean;
  customerCount: number;
  activeCustomerCount: number;
  salesmanCount: number;
  activeSalesmanCount: number;
  orderCount: number;
  totalSales: string;
  createdAt: Date;
  updatedAt: Date;
}): CityWithStats {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    isActive: row.isActive,
    customerCount: Number(row.customerCount ?? 0),
    activeCustomerCount: Number(row.activeCustomerCount ?? 0),
    salesmanCount: Number(row.salesmanCount ?? 0),
    activeSalesmanCount: Number(row.activeSalesmanCount ?? 0),
    orderCount: Number(row.orderCount ?? 0),
    totalSales: Number.parseFloat(row.totalSales ?? "0") || 0,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export const cityService = {
  async listCities(params?: {
    search?: string;
    status?: "all" | "active" | "inactive";
  }): Promise<CityListResult> {
    return executeDbOperation("cityService.listCities", async () => {
      const search = params?.search?.trim() ?? "";
      const status = params?.status ?? "all";
      const conditions = [];

      if (status === "active") {
        conditions.push(eq(cities.isActive, true));
      } else if (status === "inactive") {
        conditions.push(eq(cities.isActive, false));
      }

      if (search) {
        const pattern = `%${search}%`;
        conditions.push(
          or(ilike(cities.name, pattern), ilike(cities.description, pattern))
        );
      }

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

      const [rows, cityTotals, customerAssignedTotals, salesmanAssignedTotals] =
        await Promise.all([
          db
            .select({
              id: cities.id,
              name: cities.name,
              description: cities.description,
              isActive: cities.isActive,
              createdAt: cities.createdAt,
              updatedAt: cities.updatedAt,
              customerCount: sql<number>`(
                SELECT count(*)::int
                FROM customers c
                WHERE c.city_id = "cities"."id"
              )`,
              activeCustomerCount: sql<number>`(
                SELECT count(*)::int
                FROM customers c
                WHERE c.city_id = "cities"."id" AND c.is_active = true
              )`,
              salesmanCount: sql<number>`(
                SELECT count(*)::int
                FROM salesmen s
                WHERE s.city_id = "cities"."id"
              )`,
              activeSalesmanCount: sql<number>`(
                SELECT count(*)::int
                FROM salesmen s
                WHERE s.city_id = "cities"."id" AND s.is_active = true
              )`,
              orderCount: sql<number>`(
                SELECT count(*)::int
                FROM orders o
                INNER JOIN customers oc ON oc.id = o.customer_id
                WHERE coalesce(o.city_id, oc.city_id) = "cities"."id"
              )`,
              totalSales: sql<string>`(
                SELECT coalesce(sum(case when o.status not in ('cancelled', 'rejected') then o.total_amount else 0 end), 0)::text
                FROM orders o
                INNER JOIN customers oc ON oc.id = o.customer_id
                WHERE coalesce(o.city_id, oc.city_id) = "cities"."id"
              )`,
            })
            .from(cities)
            .where(whereClause)
            .orderBy(asc(cities.name)),

          db
            .select({
              totalCities: sql<number>`count(*)::int`,
              activeCities: sql<number>`count(*) filter (where ${cities.isActive} = true)::int`,
            })
            .from(cities),

          db
            .select({
              assignedCustomers: sql<number>`count(*) filter (where ${customers.cityId} is not null)::int`,
            })
            .from(customers),

          db
            .select({
              assignedSalesmen: sql<number>`count(*) filter (where ${salesmen.cityId} is not null)::int`,
            })
            .from(salesmen),
        ]);

      return {
        items: rows.map(mapCityRow),
        summary: {
          totalCities: Number(cityTotals[0]?.totalCities ?? 0),
          activeCities: Number(cityTotals[0]?.activeCities ?? 0),
          assignedCustomers: Number(
            customerAssignedTotals[0]?.assignedCustomers ?? 0
          ),
          assignedSalesmen: Number(
            salesmanAssignedTotals[0]?.assignedSalesmen ?? 0
          ),
        },
      };
    });
  },

  async getCitySummaryById(id: number): Promise<CityWithStats> {
    if (!Number.isInteger(id) || id <= 0) {
      throw new ValidationError("Invalid city ID.");
    }

    return executeDbOperation("cityService.getCitySummaryById", async () => {
      const rows = await db
        .select({
          id: cities.id,
          name: cities.name,
          description: cities.description,
          isActive: cities.isActive,
          createdAt: cities.createdAt,
          updatedAt: cities.updatedAt,
          customerCount: sql<number>`(
            SELECT count(*)::int FROM customers c WHERE c.city_id = "cities"."id"
          )`,
          activeCustomerCount: sql<number>`(
            SELECT count(*)::int FROM customers c WHERE c.city_id = "cities"."id" AND c.is_active = true
          )`,
          salesmanCount: sql<number>`(
            SELECT count(*)::int FROM salesmen s WHERE s.city_id = "cities"."id"
          )`,
          activeSalesmanCount: sql<number>`(
            SELECT count(*)::int FROM salesmen s WHERE s.city_id = "cities"."id" AND s.is_active = true
          )`,
          orderCount: sql<number>`(
            SELECT count(*)::int
            FROM orders o
            INNER JOIN customers oc ON oc.id = o.customer_id
            WHERE coalesce(o.city_id, oc.city_id) = "cities"."id"
          )`,
          totalSales: sql<string>`(
            SELECT coalesce(sum(case when o.status not in ('cancelled', 'rejected') then o.total_amount else 0 end), 0)::text
            FROM orders o
            INNER JOIN customers oc ON oc.id = o.customer_id
            WHERE coalesce(o.city_id, oc.city_id) = "cities"."id"
          )`,
        })
        .from(cities)
        .where(eq(cities.id, id))
        .limit(1);

      const row = rows[0];
      if (!row) {
        throw new NotFoundError("City");
      }
      return mapCityRow(row);
    });
  },

  async getCityDetailsById(id: number): Promise<CityDetailsDTO> {
    const city = await this.getCitySummaryById(id);

    return executeDbOperation("cityService.getCityDetailsById", async () => {
      const [customerRows, salesmanRows, orderRows] = await Promise.all([
        db
          .select({
            id: customers.id,
            code: customers.code,
            name: customers.name,
            shopName: customers.businessName,
            phone: customers.phone,
            customerType: customers.customerType,
            salesmanId: customers.salesmanId,
            salesmanName: salesmen.name,
            currentBalance: customers.currentBalance,
            isActive: customers.isActive,
          })
          .from(customers)
          .leftJoin(salesmen, eq(customers.salesmanId, salesmen.id))
          .where(eq(customers.cityId, id))
          .orderBy(asc(customers.name)),

        db
          .select({
            id: salesmen.id,
            code: salesmen.code,
            name: salesmen.name,
            phone: salesmen.phone,
            isActive: salesmen.isActive,
            assignedCustomersCount: sql<number>`(
              SELECT count(*)::int FROM customers c WHERE c.salesman_id = "salesmen"."id"
            )`,
            totalOrders: sql<number>`(
              SELECT count(*)::int FROM orders o WHERE o.salesman_id = "salesmen"."id"
            )`,
          })
          .from(salesmen)
          .where(eq(salesmen.cityId, id))
          .orderBy(asc(salesmen.name)),

        db
          .select({
            id: orders.id,
            orderNumber: orders.orderNumber,
            customerId: orders.customerId,
            customerName: sql<string>`coalesce(${orders.customerNameSnapshot}, ${customers.name})`,
            shopName: sql<string | null>`coalesce(${orders.shopNameSnapshot}, ${customers.businessName})`,
            salesmanId: orders.salesmanId,
            salesmanName: sql<string | null>`coalesce(${orders.salesmanNameSnapshot}, ${salesmen.name})`,
            status: orders.status,
            paymentStatus: orders.paymentStatus,
            totalAmount: orders.totalAmount,
            orderDate: orders.orderDate,
          })
          .from(orders)
          .innerJoin(customers, eq(orders.customerId, customers.id))
          .leftJoin(salesmen, eq(orders.salesmanId, salesmen.id))
          .where(sql`coalesce(${orders.cityId}, ${customers.cityId}) = ${id}`)
          .orderBy(desc(orders.orderDate), desc(orders.id))
          .limit(50),
      ]);

      return {
        city,
        customers: customerRows.map((c) => ({
          id: c.id,
          code: c.code,
          name: c.name,
          shopName: c.shopName ?? null,
          phone: c.phone ?? null,
          customerType: c.customerType,
          salesmanId: c.salesmanId ?? null,
          salesmanName: c.salesmanName ?? null,
          outstandingBalance: Number.parseFloat(c.currentBalance ?? "0") || 0,
          isActive: c.isActive,
        })),
        salesmen: salesmanRows.map((s) => ({
          id: s.id,
          code: s.code,
          name: s.name,
          phone: s.phone ?? null,
          assignedCustomersCount: Number(s.assignedCustomersCount ?? 0),
          totalOrders: Number(s.totalOrders ?? 0),
          isActive: s.isActive,
        })),
        orders: orderRows.map((o) => ({
          id: o.id,
          orderNumber: o.orderNumber,
          customerId: o.customerId,
          customerName: o.customerName,
          shopName: o.shopName ?? null,
          salesmanId: o.salesmanId ?? null,
          salesmanName: o.salesmanName ?? null,
          status: o.status,
          paymentStatus: o.paymentStatus,
          totalAmount: Number.parseFloat(o.totalAmount ?? "0") || 0,
          orderDate: o.orderDate.toISOString(),
        })),
      };
    });
  },

  async createCity(input: CityInput): Promise<CityWithStats> {
    const trimmedName = (input.name ?? "").trim();
    if (!trimmedName) {
      throw new ValidationError("City name is required.", {
        name: "City name is required.",
      });
    }
    if (trimmedName.length > 120) {
      throw new ValidationError("City name must be 120 characters or fewer.", {
        name: "Maximum 120 characters allowed.",
      });
    }

    return executeDbOperation("cityService.createCity", async () => {
      const duplicate = await db
        .select({ id: cities.id, name: cities.name })
        .from(cities)
        .where(sql`lower(${cities.name}) = lower(${trimmedName})`)
        .limit(1);

      if (duplicate.length > 0) {
        throw new ConflictError(
          `A city named "${duplicate[0].name}" already exists.`,
          "DUPLICATE_CITY",
          { name: "City name already exists." }
        );
      }

      const [created] = await db
        .insert(cities)
        .values({
          name: trimmedName,
          description: input.description?.trim() ? input.description.trim() : null,
          isActive: input.isActive ?? true,
        })
        .returning({ id: cities.id });

      return this.getCitySummaryById(created.id);
    });
  },

  async updateCity(
    id: number,
    input: Partial<CityInput>
  ): Promise<CityWithStats> {
    const existing = await this.getCitySummaryById(id);
    const nextName =
      input.name !== undefined ? input.name.trim() : existing.name;

    if (!nextName) {
      throw new ValidationError("City name is required.", {
        name: "City name cannot be empty.",
      });
    }
    if (nextName.length > 120) {
      throw new ValidationError("City name must be 120 characters or fewer.", {
        name: "Maximum 120 characters allowed.",
      });
    }

    return executeDbOperation("cityService.updateCity", async () => {
      const duplicate = await db
        .select({ id: cities.id, name: cities.name })
        .from(cities)
        .where(
          and(
            sql`lower(${cities.name}) = lower(${nextName})`,
            ne(cities.id, id)
          )
        )
        .limit(1);

      if (duplicate.length > 0) {
        throw new ConflictError(
          `Another city named "${duplicate[0].name}" already exists.`,
          "DUPLICATE_CITY",
          { name: "City name already exists." }
        );
      }

      if (nextName !== existing.name) {
        await db
          .update(orders)
          .set({
            cityNameSnapshot: sql`coalesce(${orders.cityNameSnapshot}, ${existing.name})`,
          })
          .where(eq(orders.cityId, id));
      }

      await db
        .update(cities)
        .set({
          name: nextName,
          description:
            input.description !== undefined
              ? input.description?.trim() || null
              : existing.description,
          isActive:
            input.isActive !== undefined ? Boolean(input.isActive) : existing.isActive,
          updatedAt: new Date(),
        })
        .where(eq(cities.id, id));

      return this.getCitySummaryById(id);
    });
  },

  async deleteCity(
    id: number,
    options?: DeleteCityOptions
  ): Promise<{
    deletedId: number;
    reassignedCustomers: number;
    reassignedSalesmen: number;
  }> {
    const existing = await this.getCitySummaryById(id);
    const linkedTotal = existing.customerCount + existing.salesmanCount;

    if (linkedTotal > 0) {
      const hasValidTarget =
        options?.reassignToCityId !== undefined &&
        options?.reassignToCityId !== null &&
        Number.isInteger(options.reassignToCityId) &&
        options.reassignToCityId > 0;
      const shouldUnassign = Boolean(options?.unassignEntities);

      if (!hasValidTarget && !shouldUnassign) {
        throw new ConflictError(
          `Cannot delete "${existing.name}" directly because ${existing.customerCount} customer(s) and ${existing.salesmanCount} salesman/salesmen are assigned to it. Reassign them to another city or unassign them first.`,
          "CITY_HAS_RELATIONS",
          {
            customerCount: String(existing.customerCount),
            salesmanCount: String(existing.salesmanCount),
            cityName: existing.name,
          }
        );
      }

      if (hasValidTarget) {
        const targetCityId = Number(options!.reassignToCityId);
        if (targetCityId === id) {
          throw new ValidationError(
            "Please select a different destination city for reassignment.",
            { reassignToCityId: "Destination city must be different." }
          );
        }

        await this.getCitySummaryById(targetCityId);

        return withTransaction("cityService.deleteAndReassign", async (tx) => {
          // Preserve historical order city name snapshot before removing city record
          await tx
            .update(orders)
            .set({
              cityNameSnapshot: sql`coalesce(${orders.cityNameSnapshot}, ${existing.name})`,
              cityId: null,
            })
            .where(eq(orders.cityId, id));

          await tx
            .update(customers)
            .set({ cityId: targetCityId, updatedAt: new Date() })
            .where(eq(customers.cityId, id));

          await tx
            .update(salesmen)
            .set({ cityId: targetCityId, updatedAt: new Date() })
            .where(eq(salesmen.cityId, id));

          await tx.delete(cities).where(eq(cities.id, id));

          return {
            deletedId: id,
            reassignedCustomers: existing.customerCount,
            reassignedSalesmen: existing.salesmanCount,
          };
        });
      }

      if (shouldUnassign) {
        return withTransaction("cityService.deleteAndUnassign", async (tx) => {
          await tx
            .update(orders)
            .set({
              cityNameSnapshot: sql`coalesce(${orders.cityNameSnapshot}, ${existing.name})`,
              cityId: null,
            })
            .where(eq(orders.cityId, id));

          await tx
            .update(customers)
            .set({ cityId: null, updatedAt: new Date() })
            .where(eq(customers.cityId, id));

          await tx
            .update(salesmen)
            .set({ cityId: null, updatedAt: new Date() })
            .where(eq(salesmen.cityId, id));

          await tx.delete(cities).where(eq(cities.id, id));

          return {
            deletedId: id,
            reassignedCustomers: existing.customerCount,
            reassignedSalesmen: existing.salesmanCount,
          };
        });
      }
    }

    return withTransaction("cityService.deleteEmptyCity", async (tx) => {
      await tx
        .update(orders)
        .set({
          cityNameSnapshot: sql`coalesce(${orders.cityNameSnapshot}, ${existing.name})`,
          cityId: null,
        })
        .where(eq(orders.cityId, id));

      await tx.delete(cities).where(eq(cities.id, id));
      return {
        deletedId: id,
        reassignedCustomers: 0,
        reassignedSalesmen: 0,
      };
    });
  },
};
