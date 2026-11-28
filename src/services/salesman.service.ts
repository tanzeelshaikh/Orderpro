import {
  and,
  asc,
  desc,
  eq,
  ilike,
  isNull,
  or,
  sql,
} from "drizzle-orm";
import { db } from "@/db";
import { cities, customers, orders, salesmen } from "@/db/schema";
import type { OrderStatus, PaymentStatus } from "@/db/schema";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import {
  buildPaginatedResult,
  executeDbOperation,
  normalizePagination,
  withTransaction,
  type PaginatedResult,
} from "./base.service";
import { hashSalesmanPin } from "./salesman-auth.service";

export interface SalesmanDTO {
  id: number;
  code: string;
  name: string;
  phone: string | null;
  cityId: number | null;
  cityName: string | null;
  address: string | null;
  notes: string | null;
  hasCustomPin: boolean;
  canSelectAnyCity: boolean;
  maxItemDiscountPercent: number | null;
  maxOrderDiscountPercent: number | null;
  isActive: boolean;
  assignedCustomersCount: number;
  totalOrders: number;
  pendingOrders: number;
  completedOrders: number;
  totalSales: number;
  createdAt: string;
  updatedAt: string;
}

export interface SalesmanSummaryMetrics {
  totalSalesmen: number;
  activeSalesmen: number;
  coveredCitiesCount: number;
  totalSalesVolume: number;
}

export interface SalesmanListResponse extends PaginatedResult<SalesmanDTO> {
  summary: SalesmanSummaryMetrics;
}

export interface SalesmanListParams {
  page?: number;
  pageSize?: number;
  search?: string;
  cityId?: string; // "all" | "unassigned" | "<id>"
  status?: "all" | "active" | "inactive";
}

export interface SalesmanPerformanceMetrics {
  totalOrders: number;
  pendingOrders: number;
  completedOrders: number;
  cancelledOrders: number;
  totalSales: number;
  monthlySales: number;
  averageOrderValue: number;
  completionRate: number;
  assignedCustomersCount: number;
  activeCustomersCount: number;
}

export interface SalesmanCustomerItem {
  id: number;
  code: string;
  name: string;
  shopName: string | null;
  phone: string | null;
  cityId: number | null;
  cityName: string | null;
  customerType: string;
  outstandingBalance: number;
  isActive: boolean;
}

export interface SalesmanOrderItem {
  id: number;
  orderNumber: string;
  customerId: number;
  customerName: string;
  shopName: string | null;
  cityName: string | null;
  salesmanNameAtOrder: string | null;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  totalAmount: number;
  orderDate: string;
}

export interface SalesmanDetailsDTO {
  salesman: SalesmanDTO;
  performance: SalesmanPerformanceMetrics;
  customers: SalesmanCustomerItem[];
  orders: SalesmanOrderItem[];
}

export interface SalesmanInput {
  name: string;
  phone?: string | null;
  cityId?: number | null;
  address?: string | null;
  notes?: string | null;
  pin?: string | null;
  canSelectAnyCity?: boolean;
  maxItemDiscountPercent?: number | string | null;
  maxOrderDiscountPercent?: number | string | null;
  isActive?: boolean;
}

function parseOptionalDiscountOverride(
  raw: number | string | null | undefined,
  fieldLabel: string,
  fieldKey: string
): string | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null || String(raw).trim() === "") return null;
  const num = typeof raw === "string" ? Number.parseFloat(raw) : Number(raw);
  if (!Number.isFinite(num) || num < 0 || num > 100) {
    throw new ValidationError(`${fieldLabel} must be between 0% and 100%.`, {
      [fieldKey]: "Must be between 0 and 100.",
    });
  }
  return num.toFixed(2);
}

async function generateUniqueSalesmanCode(): Promise<string> {
  const maxRow = await db
    .select({ maxId: sql<number>`coalesce(max(${salesmen.id}), 0)::int` })
    .from(salesmen);
  let nextNum = Number(maxRow[0]?.maxId ?? 0) + 1001;

  while (true) {
    const candidate = `SLS-${nextNum}`;
    const existing = await db
      .select({ id: salesmen.id })
      .from(salesmen)
      .where(eq(salesmen.code, candidate))
      .limit(1);
    if (existing.length === 0) {
      return candidate;
    }
    nextNum += 1;
  }
}

function mapSalesmanRow(row: {
  id: number;
  code: string;
  name: string;
  phone: string | null;
  cityId: number | null;
  cityName: string | null;
  address: string | null;
  notes: string | null;
  pinHash: string | null;
  canSelectAnyCity: boolean;
  maxItemDiscountPercent: string | null;
  maxOrderDiscountPercent: string | null;
  isActive: boolean;
  assignedCustomersCount: number;
  totalOrders: number;
  pendingOrders: number;
  completedOrders: number;
  totalSales: string;
  createdAt: Date;
  updatedAt: Date;
}): SalesmanDTO {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    phone: row.phone ?? null,
    cityId: row.cityId ?? null,
    cityName: row.cityName ?? null,
    address: row.address ?? null,
    notes: row.notes ?? null,
    hasCustomPin: Boolean(row.pinHash),
    canSelectAnyCity: Boolean(row.canSelectAnyCity),
    maxItemDiscountPercent:
      row.maxItemDiscountPercent !== null
        ? Number.parseFloat(row.maxItemDiscountPercent)
        : null,
    maxOrderDiscountPercent:
      row.maxOrderDiscountPercent !== null
        ? Number.parseFloat(row.maxOrderDiscountPercent)
        : null,
    isActive: row.isActive,
    assignedCustomersCount: Number(row.assignedCustomersCount ?? 0),
    totalOrders: Number(row.totalOrders ?? 0),
    pendingOrders: Number(row.pendingOrders ?? 0),
    completedOrders: Number(row.completedOrders ?? 0),
    totalSales: Number.parseFloat(row.totalSales ?? "0") || 0,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export const salesmanService = {
  async listSalesmen(params?: SalesmanListParams): Promise<SalesmanListResponse> {
    return executeDbOperation("salesmanService.listSalesmen", async () => {
      const { page, pageSize, offset, search } = normalizePagination(params);
      const conditions = [];

      if (params?.status === "active") {
        conditions.push(eq(salesmen.isActive, true));
      } else if (params?.status === "inactive") {
        conditions.push(eq(salesmen.isActive, false));
      }

      if (params?.cityId && params.cityId !== "all") {
        if (params.cityId === "unassigned") {
          conditions.push(isNull(salesmen.cityId));
        } else {
          const parsedCityId = Number.parseInt(params.cityId, 10);
          if (Number.isInteger(parsedCityId) && parsedCityId > 0) {
            conditions.push(eq(salesmen.cityId, parsedCityId));
          }
        }
      }

      if (search) {
        const pattern = `%${search}%`;
        conditions.push(
          or(
            ilike(salesmen.name, pattern),
            ilike(salesmen.phone, pattern),
            ilike(salesmen.code, pattern),
            ilike(cities.name, pattern)
          )
        );
      }

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

      const [rows, totalRows, summaryRows] = await Promise.all([
        db
          .select({
            id: salesmen.id,
            code: salesmen.code,
            name: salesmen.name,
            phone: salesmen.phone,
            cityId: salesmen.cityId,
            cityName: cities.name,
            address: salesmen.address,
            notes: salesmen.notes,
            pinHash: salesmen.pinHash,
            canSelectAnyCity: salesmen.canSelectAnyCity,
            maxItemDiscountPercent: salesmen.maxItemDiscountPercent,
            maxOrderDiscountPercent: salesmen.maxOrderDiscountPercent,
            isActive: salesmen.isActive,
            createdAt: salesmen.createdAt,
            updatedAt: salesmen.updatedAt,
            assignedCustomersCount: sql<number>`(
              SELECT count(*)::int FROM customers c WHERE c.salesman_id = "salesmen"."id"
            )`,
            totalOrders: sql<number>`(
              SELECT count(*)::int FROM orders o WHERE o.salesman_id = "salesmen"."id"
            )`,
            pendingOrders: sql<number>`(
              SELECT count(*)::int FROM orders o WHERE o.salesman_id = "salesmen"."id" AND o.status = 'pending'
            )`,
            completedOrders: sql<number>`(
              SELECT count(*)::int FROM orders o WHERE o.salesman_id = "salesmen"."id" AND o.status in ('delivered', 'completed')
            )`,
            totalSales: sql<string>`(
              SELECT coalesce(sum(case when o.status not in ('cancelled', 'rejected') then o.total_amount else 0 end), 0)::text
              FROM orders o
              WHERE o.salesman_id = "salesmen"."id"
            )`,
          })
          .from(salesmen)
          .leftJoin(cities, eq(salesmen.cityId, cities.id))
          .where(whereClause)
          .orderBy(asc(salesmen.name), desc(salesmen.id))
          .limit(pageSize)
          .offset(offset),

        db
          .select({ total: sql<number>`count(*)::int` })
          .from(salesmen)
          .leftJoin(cities, eq(salesmen.cityId, cities.id))
          .where(whereClause),

        db
          .select({
            totalSalesmen: sql<number>`count(*)::int`,
            activeSalesmen: sql<number>`count(*) filter (where ${salesmen.isActive} = true)::int`,
            coveredCitiesCount: sql<number>`count(distinct ${salesmen.cityId}) filter (where ${salesmen.cityId} is not null)::int`,
            totalSalesVolume: sql<string>`(
              SELECT coalesce(sum(case when o.status not in ('cancelled', 'rejected') then o.total_amount else 0 end), 0)::text
              FROM orders o
              WHERE o.salesman_id is not null
            )`,
          })
          .from(salesmen),
      ]);

      const total = Number(totalRows[0]?.total ?? 0);
      const paginated = buildPaginatedResult(
        rows.map(mapSalesmanRow),
        total,
        page,
        pageSize
      );

      return {
        ...paginated,
        summary: {
          totalSalesmen: Number(summaryRows[0]?.totalSalesmen ?? 0),
          activeSalesmen: Number(summaryRows[0]?.activeSalesmen ?? 0),
          coveredCitiesCount: Number(summaryRows[0]?.coveredCitiesCount ?? 0),
          totalSalesVolume:
            Number.parseFloat(summaryRows[0]?.totalSalesVolume ?? "0") || 0,
        },
      };
    });
  },

  async listAllSalesmenOptions(): Promise<
    Array<{
      id: number;
      code: string;
      name: string;
      phone: string | null;
      cityId: number | null;
      cityName: string | null;
      isActive: boolean;
    }>
  > {
    return executeDbOperation("salesmanService.listAllSalesmenOptions", async () => {
      const rows = await db
        .select({
          id: salesmen.id,
          code: salesmen.code,
          name: salesmen.name,
          phone: salesmen.phone,
          cityId: salesmen.cityId,
          cityName: cities.name,
          isActive: salesmen.isActive,
        })
        .from(salesmen)
        .leftJoin(cities, eq(salesmen.cityId, cities.id))
        .orderBy(desc(salesmen.isActive), asc(salesmen.name));

      return rows.map((r) => ({
        id: r.id,
        code: r.code,
        name: r.name,
        phone: r.phone ?? null,
        cityId: r.cityId ?? null,
        cityName: r.cityName ?? null,
        isActive: r.isActive,
      }));
    });
  },

  async getSalesmanSummaryById(id: number): Promise<SalesmanDTO> {
    if (!Number.isInteger(id) || id <= 0) {
      throw new ValidationError("Invalid salesman ID.");
    }

    return executeDbOperation("salesmanService.getSalesmanSummaryById", async () => {
      const rows = await db
        .select({
          id: salesmen.id,
          code: salesmen.code,
          name: salesmen.name,
          phone: salesmen.phone,
          cityId: salesmen.cityId,
          cityName: cities.name,
          address: salesmen.address,
          notes: salesmen.notes,
          pinHash: salesmen.pinHash,
          canSelectAnyCity: salesmen.canSelectAnyCity,
          maxItemDiscountPercent: salesmen.maxItemDiscountPercent,
          maxOrderDiscountPercent: salesmen.maxOrderDiscountPercent,
          isActive: salesmen.isActive,
          createdAt: salesmen.createdAt,
          updatedAt: salesmen.updatedAt,
          assignedCustomersCount: sql<number>`(
            SELECT count(*)::int FROM customers c WHERE c.salesman_id = "salesmen"."id"
          )`,
          totalOrders: sql<number>`(
            SELECT count(*)::int FROM orders o WHERE o.salesman_id = "salesmen"."id"
          )`,
          pendingOrders: sql<number>`(
            SELECT count(*)::int FROM orders o WHERE o.salesman_id = "salesmen"."id" AND o.status = 'pending'
          )`,
          completedOrders: sql<number>`(
            SELECT count(*)::int FROM orders o WHERE o.salesman_id = "salesmen"."id" AND o.status in ('delivered', 'completed')
          )`,
          totalSales: sql<string>`(
            SELECT coalesce(sum(case when o.status not in ('cancelled', 'rejected') then o.total_amount else 0 end), 0)::text
            FROM orders o
            WHERE o.salesman_id = "salesmen"."id"
          )`,
        })
        .from(salesmen)
        .leftJoin(cities, eq(salesmen.cityId, cities.id))
        .where(eq(salesmen.id, id))
        .limit(1);

      const row = rows[0];
      if (!row) {
        throw new NotFoundError("Salesman");
      }
      return mapSalesmanRow(row);
    });
  },

  async getSalesmanDetailsById(id: number): Promise<SalesmanDetailsDTO> {
    const salesman = await this.getSalesmanSummaryById(id);

    return executeDbOperation("salesmanService.getSalesmanDetailsById", async () => {
      const now = new Date();
      const startOfMonthIso = new Date(
        now.getFullYear(),
        now.getMonth(),
        1,
        0,
        0,
        0,
        0
      ).toISOString();

      const [perfRows, customerStatsRows, customerRows, orderRows] =
        await Promise.all([
          db
            .select({
              totalOrders: sql<number>`count(*)::int`,
              pendingOrders: sql<number>`count(*) filter (where ${orders.status} = 'pending')::int`,
              completedOrders: sql<number>`count(*) filter (where ${orders.status} in ('delivered', 'completed'))::int`,
              cancelledOrders: sql<number>`count(*) filter (where ${orders.status} in ('cancelled', 'rejected'))::int`,
              activeOrdersCount: sql<number>`count(*) filter (where ${orders.status} not in ('cancelled', 'rejected'))::int`,
              totalSales: sql<string>`coalesce(sum(case when ${orders.status} not in ('cancelled', 'rejected') then ${orders.totalAmount} else 0 end), 0)::text`,
              monthlySales: sql<string>`coalesce(sum(case when ${orders.status} not in ('cancelled', 'rejected') and ${orders.orderDate} >= ${startOfMonthIso}::timestamptz then ${orders.totalAmount} else 0 end), 0)::text`,
            })
            .from(orders)
            .where(eq(orders.salesmanId, id)),

          db
            .select({
              assignedCustomersCount: sql<number>`count(*)::int`,
              activeCustomersCount: sql<number>`count(*) filter (where ${customers.isActive} = true)::int`,
            })
            .from(customers)
            .where(eq(customers.salesmanId, id)),

          db
            .select({
              id: customers.id,
              code: customers.code,
              name: customers.name,
              shopName: customers.businessName,
              phone: customers.phone,
              cityId: customers.cityId,
              cityName: cities.name,
              customerType: customers.customerType,
              currentBalance: customers.currentBalance,
              isActive: customers.isActive,
            })
            .from(customers)
            .leftJoin(cities, eq(customers.cityId, cities.id))
            .where(eq(customers.salesmanId, id))
            .orderBy(asc(customers.name)),

          db
            .select({
              id: orders.id,
              orderNumber: orders.orderNumber,
              customerId: orders.customerId,
              customerName: sql<string>`coalesce(${orders.customerNameSnapshot}, ${customers.name})`,
              shopName: sql<string | null>`coalesce(${orders.shopNameSnapshot}, ${customers.businessName})`,
              cityName: sql<string | null>`coalesce(${orders.cityNameSnapshot}, ${cities.name})`,
              salesmanNameAtOrder: orders.salesmanNameSnapshot,
              status: orders.status,
              paymentStatus: orders.paymentStatus,
              totalAmount: orders.totalAmount,
              orderDate: orders.orderDate,
            })
            .from(orders)
            .innerJoin(customers, eq(orders.customerId, customers.id))
            .leftJoin(
              cities,
              sql`${cities.id} = coalesce(${orders.cityId}, ${customers.cityId})`
            )
            .where(eq(orders.salesmanId, id))
            .orderBy(desc(orders.orderDate), desc(orders.id))
            .limit(50),
        ]);

      const perf = perfRows[0];
      const custStats = customerStatsRows[0];
      const totalOrders = Number(perf?.totalOrders ?? 0);
      const pendingOrders = Number(perf?.pendingOrders ?? 0);
      const completedOrders = Number(perf?.completedOrders ?? 0);
      const cancelledOrders = Number(perf?.cancelledOrders ?? 0);
      const nonCancelledCount = Number(perf?.activeOrdersCount ?? 0);
      const totalSales = Number.parseFloat(perf?.totalSales ?? "0") || 0;
      const monthlySales = Number.parseFloat(perf?.monthlySales ?? "0") || 0;

      const averageOrderValue =
        nonCancelledCount > 0 ? totalSales / nonCancelledCount : 0;
      const completionRate =
        totalOrders > 0 ? Math.round((completedOrders / totalOrders) * 100) : 0;

      return {
        salesman,
        performance: {
          totalOrders,
          pendingOrders,
          completedOrders,
          cancelledOrders,
          totalSales,
          monthlySales,
          averageOrderValue,
          completionRate,
          assignedCustomersCount: Number(
            custStats?.assignedCustomersCount ?? 0
          ),
          activeCustomersCount: Number(custStats?.activeCustomersCount ?? 0),
        },
        customers: customerRows.map((c) => ({
          id: c.id,
          code: c.code,
          name: c.name,
          shopName: c.shopName ?? null,
          phone: c.phone ?? null,
          cityId: c.cityId ?? null,
          cityName: c.cityName ?? null,
          customerType: c.customerType,
          outstandingBalance: Number.parseFloat(c.currentBalance ?? "0") || 0,
          isActive: c.isActive,
        })),
        orders: orderRows.map((o) => ({
          id: o.id,
          orderNumber: o.orderNumber,
          customerId: o.customerId,
          customerName: o.customerName,
          shopName: o.shopName ?? null,
          cityName: o.cityName ?? null,
          salesmanNameAtOrder: o.salesmanNameAtOrder ?? null,
          status: o.status,
          paymentStatus: o.paymentStatus,
          totalAmount: Number.parseFloat(o.totalAmount ?? "0") || 0,
          orderDate: o.orderDate.toISOString(),
        })),
      };
    });
  },

  async createSalesman(input: SalesmanInput): Promise<SalesmanDTO> {
    const trimmedName = (input.name ?? "").trim();
    const trimmedPhone = input.phone?.trim() ? input.phone.trim() : null;

    const fieldErrors: Record<string, string> = {};
    if (!trimmedName) fieldErrors.name = "Salesman name is required.";
    if (trimmedName.length > 150) {
      fieldErrors.name = "Salesman name must be 150 characters or fewer.";
    }
    if (trimmedPhone && trimmedPhone.length > 40) {
      fieldErrors.phone = "Phone number must be 40 characters or fewer.";
    }
    if (Object.keys(fieldErrors).length > 0) {
      throw new ValidationError(
        "Please fix the highlighted salesman fields.",
        fieldErrors
      );
    }

    let resolvedCityId: number | null = null;
    if (input.cityId !== undefined && input.cityId !== null) {
      const parsedCityId = Number(input.cityId);
      if (Number.isInteger(parsedCityId) && parsedCityId > 0) {
        const cityRow = await db
          .select({ id: cities.id })
          .from(cities)
          .where(eq(cities.id, parsedCityId))
          .limit(1);
        if (cityRow.length === 0) {
          throw new ValidationError("Selected assigned city does not exist.", {
            cityId: "Invalid city selected.",
          });
        }
        resolvedCityId = parsedCityId;
      }
    }

    const rawPin = input.pin?.trim() ?? "";
    if (rawPin && (rawPin.length < 4 || rawPin.length > 24)) {
      throw new ValidationError(
        "Salesman Access PIN must be between 4 and 24 characters.",
        { pin: "Must be 4–24 characters." }
      );
    }

    const maxItemPct = parseOptionalDiscountOverride(
      input.maxItemDiscountPercent,
      "Max product discount %",
      "maxItemDiscountPercent"
    );
    const maxOrderPct = parseOptionalDiscountOverride(
      input.maxOrderDiscountPercent,
      "Max order discount %",
      "maxOrderDiscountPercent"
    );

    const createdId = await executeDbOperation(
      "salesmanService.createSalesman",
      async () => {
        const code = await generateUniqueSalesmanCode();
        const [inserted] = await db
          .insert(salesmen)
          .values({
            code,
            name: trimmedName,
            phone: trimmedPhone,
            cityId: resolvedCityId,
            address: input.address?.trim() ? input.address.trim() : null,
            notes: input.notes?.trim() ? input.notes.trim() : null,
            pinHash: rawPin ? hashSalesmanPin(rawPin) : null,
            canSelectAnyCity: input.canSelectAnyCity ?? false,
            maxItemDiscountPercent: maxItemPct ?? null,
            maxOrderDiscountPercent: maxOrderPct ?? null,
            isActive: input.isActive ?? true,
          })
          .returning({ id: salesmen.id });

        return inserted.id;
      }
    );

    return this.getSalesmanSummaryById(createdId);
  },

  async updateSalesman(
    id: number,
    input: Partial<SalesmanInput>
  ): Promise<SalesmanDTO> {
    const existing = await this.getSalesmanSummaryById(id);

    const nextName =
      input.name !== undefined ? input.name.trim() : existing.name;
    const nextPhone =
      input.phone !== undefined
        ? input.phone?.trim()
          ? input.phone.trim()
          : null
        : existing.phone;

    const fieldErrors: Record<string, string> = {};
    if (!nextName) fieldErrors.name = "Salesman name is required.";
    if (nextName.length > 150) {
      fieldErrors.name = "Salesman name must be 150 characters or fewer.";
    }
    if (nextPhone && nextPhone.length > 40) {
      fieldErrors.phone = "Phone number must be 40 characters or fewer.";
    }
    if (Object.keys(fieldErrors).length > 0) {
      throw new ValidationError(
        "Please fix the highlighted salesman fields.",
        fieldErrors
      );
    }

    let nextCityId: number | null = existing.cityId;
    if (input.cityId !== undefined) {
      if (input.cityId === null || Number(input.cityId) <= 0) {
        nextCityId = null;
      } else {
        const parsedCityId = Number(input.cityId);
        const cityRow = await db
          .select({ id: cities.id })
          .from(cities)
          .where(eq(cities.id, parsedCityId))
          .limit(1);
        if (cityRow.length === 0) {
          throw new ValidationError("Selected assigned city does not exist.", {
            cityId: "Invalid city selected.",
          });
        }
        nextCityId = parsedCityId;
      }
    }

    await withTransaction("salesmanService.updateSalesman", async (tx) => {
      // Preserve historical order information on existing orders before mutating salesman details or city
      if (nextName !== existing.name || nextCityId !== existing.cityId) {
        await tx
          .update(orders)
          .set({
            salesmanNameSnapshot: sql`coalesce(${orders.salesmanNameSnapshot}, ${existing.name})`,
            cityId: sql`coalesce(${orders.cityId}, ${existing.cityId}::int)`,
            cityNameSnapshot: existing.cityName
              ? sql`coalesce(${orders.cityNameSnapshot}, ${existing.cityName})`
              : orders.cityNameSnapshot,
          })
          .where(eq(orders.salesmanId, id));
      }

      const nextPin = input.pin?.trim() ?? "";
      if (nextPin && (nextPin.length < 4 || nextPin.length > 24)) {
        throw new ValidationError(
          "Salesman Access PIN must be between 4 and 24 characters.",
          { pin: "Must be 4–24 characters." }
        );
      }

      const nextMaxItemPct = parseOptionalDiscountOverride(
        input.maxItemDiscountPercent,
        "Max product discount %",
        "maxItemDiscountPercent"
      );
      const nextMaxOrderPct = parseOptionalDiscountOverride(
        input.maxOrderDiscountPercent,
        "Max order discount %",
        "maxOrderDiscountPercent"
      );

      await tx
        .update(salesmen)
        .set({
          name: nextName,
          phone: nextPhone,
          cityId: nextCityId,
          address:
            input.address !== undefined
              ? input.address?.trim() || null
              : existing.address,
          notes:
            input.notes !== undefined
              ? input.notes?.trim() || null
              : existing.notes,
          ...(nextPin ? { pinHash: hashSalesmanPin(nextPin) } : {}),
          ...(input.canSelectAnyCity !== undefined
            ? { canSelectAnyCity: Boolean(input.canSelectAnyCity) }
            : {}),
          ...(nextMaxItemPct !== undefined
            ? { maxItemDiscountPercent: nextMaxItemPct }
            : {}),
          ...(nextMaxOrderPct !== undefined
            ? { maxOrderDiscountPercent: nextMaxOrderPct }
            : {}),
          isActive:
            input.isActive !== undefined ? Boolean(input.isActive) : existing.isActive,
          updatedAt: new Date(),
        })
        .where(eq(salesmen.id, id));
    });

    return this.getSalesmanSummaryById(id);
  },

  async deleteSalesman(id: number): Promise<{ deletedId: number; code: string }> {
    const existing = await this.getSalesmanSummaryById(id);

    if (existing.totalOrders > 0) {
      throw new ConflictError(
        `Cannot delete "${existing.name}" because ${existing.totalOrders} historical order(s) are attributed to this salesman. Set their status to Inactive instead to preserve historical sales records.`,
        "SALESMAN_HAS_ORDERS",
        { totalOrders: String(existing.totalOrders) }
      );
    }

    return withTransaction("salesmanService.deleteSalesman", async (tx) => {
      // Safely unassign any customers currently linked to this salesman
      await tx
        .update(customers)
        .set({ salesmanId: null, updatedAt: new Date() })
        .where(eq(customers.salesmanId, id));

      await tx.delete(salesmen).where(eq(salesmen.id, id));
      return { deletedId: id, code: existing.code };
    });
  },
};
