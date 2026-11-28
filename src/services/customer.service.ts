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
import { APP_CONFIG } from "@/config/app.config";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import {
  buildPaginatedResult,
  executeDbOperation,
  normalizePagination,
  withTransaction,
  type PaginatedResult,
} from "./base.service";

export type CustomerSearchField = "all" | "name" | "shopName" | "phone";
export type CustomerSortOption =
  | "newest"
  | "name_asc"
  | "name_desc"
  | "balance_desc"
  | "purchases_desc";

export interface CustomerDTO {
  id: number;
  code: string;
  name: string;
  shopName: string | null;
  phone: string | null;
  cityId: number | null;
  cityName: string | null;
  salesmanId: number | null;
  salesmanName: string | null;
  address: string | null;
  customerType: string;
  openingBalance: number;
  outstandingBalance: number;
  notes: string | null;
  isActive: boolean;
  totalOrders: number;
  totalPurchases: number;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerSummaryMetrics {
  totalCustomers: number;
  activeCustomers: number;
  totalOutstandingBalance: number;
  totalCustomerPurchases: number;
}

export interface CustomerListResponse extends PaginatedResult<CustomerDTO> {
  summary: CustomerSummaryMetrics;
}

export interface CustomerListParams {
  page?: number;
  pageSize?: number;
  search?: string;
  searchField?: CustomerSearchField;
  cityId?: string; // "all" | "unassigned" | "<id>"
  salesmanId?: string; // "all" | "unassigned" | "<id>"
  customerType?: string; // "all" | "<type>"
  status?: "all" | "active" | "inactive";
  sortBy?: CustomerSortOption;
}

export interface CustomerOrderHistoryItem {
  id: number;
  orderNumber: string;
  salesmanId: number | null;
  salesmanName: string | null;
  cityName: string | null;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  notes: string | null;
  orderDate: string;
}

export interface CustomerDetailsDTO {
  customer: CustomerDTO;
  financials: {
    openingBalance: number;
    outstandingBalance: number;
    totalPurchases: number;
    totalOrders: number;
    pendingOrders: number;
    completedOrders: number;
    lastOrderDate: string | null;
  };
  orders: CustomerOrderHistoryItem[];
}

export interface CustomerInput {
  name: string;
  shopName?: string | null;
  phone?: string | null;
  cityId?: number | null;
  salesmanId?: number | null;
  address?: string | null;
  customerType?: string;
  openingBalance?: number | string;
  notes?: string | null;
  isActive?: boolean;
}

function parseBalanceAmount(
  raw: number | string | undefined,
  fieldLabel: string,
  fieldKey: string
): number {
  const num = typeof raw === "string" ? Number.parseFloat(raw) : Number(raw ?? 0);
  if (!Number.isFinite(num)) {
    throw new ValidationError(`${fieldLabel} must be a valid number.`, {
      [fieldKey]: `Invalid ${fieldLabel.toLowerCase()}.`,
    });
  }
  return Math.round(num * 100) / 100;
}

async function generateUniqueCustomerCode(): Promise<string> {
  const maxRow = await db
    .select({ maxId: sql<number>`coalesce(max(${customers.id}), 0)::int` })
    .from(customers);
  let nextNum = Number(maxRow[0]?.maxId ?? 0) + 1001;

  while (true) {
    const candidate = `CUS-${nextNum}`;
    const existing = await db
      .select({ id: customers.id })
      .from(customers)
      .where(eq(customers.code, candidate))
      .limit(1);
    if (existing.length === 0) {
      return candidate;
    }
    nextNum += 1;
  }
}

function mapCustomerRow(row: {
  id: number;
  code: string;
  name: string;
  shopName: string | null;
  phone: string | null;
  cityId: number | null;
  cityName: string | null;
  salesmanId: number | null;
  salesmanName: string | null;
  address: string | null;
  customerType: string;
  openingBalance: string;
  currentBalance: string;
  notes: string | null;
  isActive: boolean;
  totalOrders: number;
  totalPurchases: string;
  createdAt: Date;
  updatedAt: Date;
}): CustomerDTO {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    shopName: row.shopName ?? null,
    phone: row.phone ?? null,
    cityId: row.cityId ?? null,
    cityName: row.cityName ?? null,
    salesmanId: row.salesmanId ?? null,
    salesmanName: row.salesmanName ?? null,
    address: row.address ?? null,
    customerType: row.customerType || APP_CONFIG.customers.defaultType,
    openingBalance: Number.parseFloat(row.openingBalance ?? "0") || 0,
    outstandingBalance: Number.parseFloat(row.currentBalance ?? "0") || 0,
    notes: row.notes ?? null,
    isActive: row.isActive,
    totalOrders: Number(row.totalOrders ?? 0),
    totalPurchases: Number.parseFloat(row.totalPurchases ?? "0") || 0,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function buildCustomerWhereConditions(params?: CustomerListParams) {
  const conditions = [];
  const search = params?.search?.trim() ?? "";
  const searchField = params?.searchField ?? "all";

  if (search) {
    const pattern = `%${search}%`;
    if (searchField === "name") {
      conditions.push(ilike(customers.name, pattern));
    } else if (searchField === "shopName") {
      conditions.push(ilike(customers.businessName, pattern));
    } else if (searchField === "phone") {
      conditions.push(ilike(customers.phone, pattern));
    } else {
      conditions.push(
        or(
          ilike(customers.name, pattern),
          ilike(customers.businessName, pattern),
          ilike(customers.phone, pattern),
          ilike(customers.code, pattern)
        )
      );
    }
  }

  if (params?.cityId && params.cityId !== "all") {
    if (params.cityId === "unassigned") {
      conditions.push(isNull(customers.cityId));
    } else {
      const parsedCityId = Number.parseInt(params.cityId, 10);
      if (Number.isInteger(parsedCityId) && parsedCityId > 0) {
        conditions.push(eq(customers.cityId, parsedCityId));
      }
    }
  }

  if (params?.salesmanId && params.salesmanId !== "all") {
    if (params.salesmanId === "unassigned") {
      conditions.push(isNull(customers.salesmanId));
    } else {
      const parsedSalesmanId = Number.parseInt(params.salesmanId, 10);
      if (Number.isInteger(parsedSalesmanId) && parsedSalesmanId > 0) {
        conditions.push(eq(customers.salesmanId, parsedSalesmanId));
      }
    }
  }

  if (params?.customerType && params.customerType !== "all") {
    conditions.push(
      sql`lower(${customers.customerType}) = lower(${params.customerType.trim()})`
    );
  }

  if (params?.status === "active") {
    conditions.push(eq(customers.isActive, true));
  } else if (params?.status === "inactive") {
    conditions.push(eq(customers.isActive, false));
  }

  return conditions.length > 0 ? and(...conditions) : undefined;
}

export const customerService = {
  async listCustomers(params?: CustomerListParams): Promise<CustomerListResponse> {
    return executeDbOperation("customerService.listCustomers", async () => {
      const { page, pageSize, offset } = normalizePagination(params);
      const whereClause = buildCustomerWhereConditions(params);

      const totalPurchasesSubquery = sql<string>`(
        SELECT coalesce(sum(case when o.status not in ('cancelled', 'rejected') then o.total_amount else 0 end), 0)::text
        FROM orders o
        WHERE o.customer_id = "customers"."id"
      )`;

      const orderByClauses = (() => {
        switch (params?.sortBy) {
          case "name_asc":
            return [asc(customers.name), desc(customers.id)];
          case "name_desc":
            return [desc(customers.name), desc(customers.id)];
          case "balance_desc":
            return [desc(customers.currentBalance), asc(customers.name)];
          case "purchases_desc":
            return [
              desc(
                sql`(SELECT coalesce(sum(case when o.status not in ('cancelled', 'rejected') then o.total_amount else 0 end), 0) FROM orders o WHERE o.customer_id = "customers"."id")`
              ),
              asc(customers.name),
            ];
          case "newest":
          default:
            return [desc(customers.createdAt), desc(customers.id)];
        }
      })();

      const [rows, totalRows, summaryRows] = await Promise.all([
        db
          .select({
            id: customers.id,
            code: customers.code,
            name: customers.name,
            shopName: customers.businessName,
            phone: customers.phone,
            cityId: customers.cityId,
            cityName: cities.name,
            salesmanId: customers.salesmanId,
            salesmanName: salesmen.name,
            address: customers.address,
            customerType: customers.customerType,
            openingBalance: customers.openingBalance,
            currentBalance: customers.currentBalance,
            notes: customers.notes,
            isActive: customers.isActive,
            createdAt: customers.createdAt,
            updatedAt: customers.updatedAt,
            totalOrders: sql<number>`(
              SELECT count(*)::int FROM orders o WHERE o.customer_id = "customers"."id"
            )`,
            totalPurchases: totalPurchasesSubquery,
          })
          .from(customers)
          .leftJoin(cities, eq(customers.cityId, cities.id))
          .leftJoin(salesmen, eq(customers.salesmanId, salesmen.id))
          .where(whereClause)
          .orderBy(...orderByClauses)
          .limit(pageSize)
          .offset(offset),

        db
          .select({ total: sql<number>`count(*)::int` })
          .from(customers)
          .where(whereClause),

        db
          .select({
            totalCustomers: sql<number>`count(*)::int`,
            activeCustomers: sql<number>`count(*) filter (where ${customers.isActive} = true)::int`,
            totalOutstandingBalance: sql<string>`coalesce(sum(${customers.currentBalance}), 0)::text`,
            totalCustomerPurchases: sql<string>`(
              SELECT coalesce(sum(case when o.status not in ('cancelled', 'rejected') then o.total_amount else 0 end), 0)::text
              FROM orders o
            )`,
          })
          .from(customers),
      ]);

      const total = Number(totalRows[0]?.total ?? 0);
      const paginated = buildPaginatedResult(
        rows.map(mapCustomerRow),
        total,
        page,
        pageSize
      );

      return {
        ...paginated,
        summary: {
          totalCustomers: Number(summaryRows[0]?.totalCustomers ?? 0),
          activeCustomers: Number(summaryRows[0]?.activeCustomers ?? 0),
          totalOutstandingBalance:
            Number.parseFloat(summaryRows[0]?.totalOutstandingBalance ?? "0") ||
            0,
          totalCustomerPurchases:
            Number.parseFloat(summaryRows[0]?.totalCustomerPurchases ?? "0") || 0,
        },
      };
    });
  },

  async getCustomerSummaryById(id: number): Promise<CustomerDTO> {
    if (!Number.isInteger(id) || id <= 0) {
      throw new ValidationError("Invalid customer ID.");
    }

    return executeDbOperation("customerService.getCustomerSummaryById", async () => {
      const rows = await db
        .select({
          id: customers.id,
          code: customers.code,
          name: customers.name,
          shopName: customers.businessName,
          phone: customers.phone,
          cityId: customers.cityId,
          cityName: cities.name,
          salesmanId: customers.salesmanId,
          salesmanName: salesmen.name,
          address: customers.address,
          customerType: customers.customerType,
          openingBalance: customers.openingBalance,
          currentBalance: customers.currentBalance,
          notes: customers.notes,
          isActive: customers.isActive,
          createdAt: customers.createdAt,
          updatedAt: customers.updatedAt,
          totalOrders: sql<number>`(
            SELECT count(*)::int FROM orders o WHERE o.customer_id = "customers"."id"
          )`,
          totalPurchases: sql<string>`(
            SELECT coalesce(sum(case when o.status not in ('cancelled', 'rejected') then o.total_amount else 0 end), 0)::text
            FROM orders o
            WHERE o.customer_id = "customers"."id"
          )`,
        })
        .from(customers)
        .leftJoin(cities, eq(customers.cityId, cities.id))
        .leftJoin(salesmen, eq(customers.salesmanId, salesmen.id))
        .where(eq(customers.id, id))
        .limit(1);

      const row = rows[0];
      if (!row) {
        throw new NotFoundError("Customer");
      }
      return mapCustomerRow(row);
    });
  },

  async getCustomerDetailsById(id: number): Promise<CustomerDetailsDTO> {
    const customer = await this.getCustomerSummaryById(id);

    return executeDbOperation("customerService.getCustomerDetailsById", async () => {
      const [orderAggregateRows, orderRows] = await Promise.all([
        db
          .select({
            totalOrders: sql<number>`count(*)::int`,
            pendingOrders: sql<number>`count(*) filter (where ${orders.status} = 'pending')::int`,
            completedOrders: sql<number>`count(*) filter (where ${orders.status} in ('delivered', 'completed'))::int`,
            totalPurchases: sql<string>`coalesce(sum(case when ${orders.status} not in ('cancelled', 'rejected') then ${orders.totalAmount} else 0 end), 0)::text`,
            lastOrderDate: sql<Date | null>`max(${orders.orderDate})`,
          })
          .from(orders)
          .where(eq(orders.customerId, id)),

        db
          .select({
            id: orders.id,
            orderNumber: orders.orderNumber,
            salesmanId: orders.salesmanId,
            salesmanName: sql<string | null>`coalesce(${orders.salesmanNameSnapshot}, ${salesmen.name})`,
            cityName: sql<string | null>`coalesce(${orders.cityNameSnapshot}, ${cities.name})`,
            status: orders.status,
            paymentStatus: orders.paymentStatus,
            subtotal: orders.subtotal,
            discountAmount: orders.discountAmount,
            taxAmount: orders.taxAmount,
            totalAmount: orders.totalAmount,
            notes: orders.notes,
            orderDate: orders.orderDate,
          })
          .from(orders)
          .leftJoin(salesmen, eq(orders.salesmanId, salesmen.id))
          .leftJoin(cities, eq(orders.cityId, cities.id))
          .where(eq(orders.customerId, id))
          .orderBy(desc(orders.orderDate), desc(orders.id))
          .limit(100),
      ]);

      const agg = orderAggregateRows[0];
      const lastOrderRaw = agg?.lastOrderDate;
      const lastOrderIso = lastOrderRaw
        ? lastOrderRaw instanceof Date
          ? lastOrderRaw.toISOString()
          : new Date(String(lastOrderRaw)).toISOString()
        : null;

      return {
        customer,
        financials: {
          openingBalance: customer.openingBalance,
          outstandingBalance: customer.outstandingBalance,
          totalPurchases: Number.parseFloat(agg?.totalPurchases ?? "0") || 0,
          totalOrders: Number(agg?.totalOrders ?? 0),
          pendingOrders: Number(agg?.pendingOrders ?? 0),
          completedOrders: Number(agg?.completedOrders ?? 0),
          lastOrderDate: lastOrderIso,
        },
        orders: orderRows.map((o) => ({
          id: o.id,
          orderNumber: o.orderNumber,
          salesmanId: o.salesmanId ?? null,
          salesmanName: o.salesmanName ?? null,
          cityName: o.cityName ?? null,
          status: o.status,
          paymentStatus: o.paymentStatus,
          subtotal: Number.parseFloat(o.subtotal ?? "0") || 0,
          discountAmount: Number.parseFloat(o.discountAmount ?? "0") || 0,
          taxAmount: Number.parseFloat(o.taxAmount ?? "0") || 0,
          totalAmount: Number.parseFloat(o.totalAmount ?? "0") || 0,
          notes: o.notes ?? null,
          orderDate: o.orderDate.toISOString(),
        })),
      };
    });
  },

  async createCustomer(input: CustomerInput): Promise<CustomerDTO> {
    const trimmedName = (input.name ?? "").trim();
    const trimmedShop = input.shopName?.trim() ? input.shopName.trim() : null;
    const trimmedPhone = input.phone?.trim() ? input.phone.trim() : null;
    const customerType =
      (input.customerType ?? "").trim().slice(0, 40) ||
      APP_CONFIG.customers.defaultType;

    const fieldErrors: Record<string, string> = {};
    if (!trimmedName) fieldErrors.name = "Customer name is required.";
    if (trimmedName.length > 160) {
      fieldErrors.name = "Customer name must be 160 characters or fewer.";
    }
    if (trimmedShop && trimmedShop.length > 180) {
      fieldErrors.shopName = "Shop name must be 180 characters or fewer.";
    }
    if (trimmedPhone && trimmedPhone.length > 40) {
      fieldErrors.phone = "Phone number must be 40 characters or fewer.";
    }

    if (Object.keys(fieldErrors).length > 0) {
      throw new ValidationError(
        "Please fix the highlighted customer fields.",
        fieldErrors
      );
    }

    const openingBalanceNum = parseBalanceAmount(
      input.openingBalance ?? 0,
      "Opening balance",
      "openingBalance"
    );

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
          throw new ValidationError("Selected city does not exist.", {
            cityId: "Invalid city selected.",
          });
        }
        resolvedCityId = parsedCityId;
      }
    }

    let resolvedSalesmanId: number | null = null;
    if (input.salesmanId !== undefined && input.salesmanId !== null) {
      const parsedSalesmanId = Number(input.salesmanId);
      if (Number.isInteger(parsedSalesmanId) && parsedSalesmanId > 0) {
        const salesmanRow = await db
          .select({ id: salesmen.id })
          .from(salesmen)
          .where(eq(salesmen.id, parsedSalesmanId))
          .limit(1);
        if (salesmanRow.length === 0) {
          throw new ValidationError(
            "Selected assigned salesman does not exist.",
            { salesmanId: "Invalid salesman selected." }
          );
        }
        resolvedSalesmanId = parsedSalesmanId;
      }
    }

    const createdId = await executeDbOperation(
      "customerService.createCustomer",
      async () => {
        const code = await generateUniqueCustomerCode();
        const formattedBalance = openingBalanceNum.toFixed(2);

        const [inserted] = await db
          .insert(customers)
          .values({
            code,
            name: trimmedName,
            businessName: trimmedShop,
            phone: trimmedPhone,
            cityId: resolvedCityId,
            salesmanId: resolvedSalesmanId,
            address: input.address?.trim() ? input.address.trim() : null,
            customerType,
            openingBalance: formattedBalance,
            currentBalance: formattedBalance,
            notes: input.notes?.trim() ? input.notes.trim() : null,
            isActive: input.isActive ?? true,
          })
          .returning({ id: customers.id });

        return inserted.id;
      }
    );

    return this.getCustomerSummaryById(createdId);
  },

  async updateCustomer(
    id: number,
    input: Partial<CustomerInput>
  ): Promise<CustomerDTO> {
    const existing = await this.getCustomerSummaryById(id);

    const nextName =
      input.name !== undefined ? input.name.trim() : existing.name;
    const nextShop =
      input.shopName !== undefined
        ? input.shopName?.trim()
          ? input.shopName.trim()
          : null
        : existing.shopName;
    const nextPhone =
      input.phone !== undefined
        ? input.phone?.trim()
          ? input.phone.trim()
          : null
        : existing.phone;
    const nextType =
      input.customerType !== undefined
        ? input.customerType.trim().slice(0, 40) ||
          APP_CONFIG.customers.defaultType
        : existing.customerType;

    const fieldErrors: Record<string, string> = {};
    if (!nextName) fieldErrors.name = "Customer name is required.";
    if (nextName.length > 160) {
      fieldErrors.name = "Customer name must be 160 characters or fewer.";
    }
    if (nextShop && nextShop.length > 180) {
      fieldErrors.shopName = "Shop name must be 180 characters or fewer.";
    }
    if (nextPhone && nextPhone.length > 40) {
      fieldErrors.phone = "Phone number must be 40 characters or fewer.";
    }
    if (Object.keys(fieldErrors).length > 0) {
      throw new ValidationError(
        "Please fix the highlighted customer fields.",
        fieldErrors
      );
    }

    const nextOpeningBalance =
      input.openingBalance !== undefined
        ? parseBalanceAmount(
            input.openingBalance,
            "Opening balance",
            "openingBalance"
          )
        : existing.openingBalance;

    const openingDelta = nextOpeningBalance - existing.openingBalance;
    const nextOutstandingBalance =
      Math.round((existing.outstandingBalance + openingDelta) * 100) / 100;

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
          throw new ValidationError("Selected city does not exist.", {
            cityId: "Invalid city selected.",
          });
        }
        nextCityId = parsedCityId;
      }
    }

    let nextSalesmanId: number | null = existing.salesmanId;
    if (input.salesmanId !== undefined) {
      if (input.salesmanId === null || Number(input.salesmanId) <= 0) {
        nextSalesmanId = null;
      } else {
        const parsedSalesmanId = Number(input.salesmanId);
        const salesmanRow = await db
          .select({ id: salesmen.id })
          .from(salesmen)
          .where(eq(salesmen.id, parsedSalesmanId))
          .limit(1);
        if (salesmanRow.length === 0) {
          throw new ValidationError(
            "Selected assigned salesman does not exist.",
            { salesmanId: "Invalid salesman selected." }
          );
        }
        nextSalesmanId = parsedSalesmanId;
      }
    }

    await withTransaction("customerService.updateCustomer", async (tx) => {
      // Preserve historical order snapshots BEFORE changing customer's city, salesman, name, or shop name
      if (
        nextCityId !== existing.cityId ||
        nextSalesmanId !== existing.salesmanId ||
        nextName !== existing.name ||
        nextShop !== existing.shopName
      ) {
        await tx
          .update(orders)
          .set({
            customerNameSnapshot: sql`coalesce(${orders.customerNameSnapshot}, ${existing.name})`,
            shopNameSnapshot: existing.shopName
              ? sql`coalesce(${orders.shopNameSnapshot}, ${existing.shopName})`
              : orders.shopNameSnapshot,
            cityId: sql`coalesce(${orders.cityId}, ${existing.cityId}::int)`,
            cityNameSnapshot: existing.cityName
              ? sql`coalesce(${orders.cityNameSnapshot}, ${existing.cityName})`
              : orders.cityNameSnapshot,
            salesmanId: sql`coalesce(${orders.salesmanId}, ${existing.salesmanId}::int)`,
            salesmanNameSnapshot: existing.salesmanName
              ? sql`coalesce(${orders.salesmanNameSnapshot}, ${existing.salesmanName})`
              : orders.salesmanNameSnapshot,
          })
          .where(eq(orders.customerId, id));
      }

      await tx
        .update(customers)
        .set({
          name: nextName,
          businessName: nextShop,
          phone: nextPhone,
          cityId: nextCityId,
          salesmanId: nextSalesmanId,
          address:
            input.address !== undefined
              ? input.address?.trim() || null
              : existing.address,
          customerType: nextType,
          openingBalance: nextOpeningBalance.toFixed(2),
          currentBalance: nextOutstandingBalance.toFixed(2),
          notes:
            input.notes !== undefined
              ? input.notes?.trim() || null
              : existing.notes,
          isActive:
            input.isActive !== undefined ? Boolean(input.isActive) : existing.isActive,
          updatedAt: new Date(),
        })
        .where(eq(customers.id, id));
    });

    return this.getCustomerSummaryById(id);
  },

  async deleteCustomer(id: number): Promise<{ deletedId: number; code: string }> {
    const existing = await this.getCustomerSummaryById(id);

    if (existing.totalOrders > 0) {
      throw new ConflictError(
        `Cannot delete "${existing.name}" because ${existing.totalOrders} historical order(s) are linked to this customer. Set the customer status to Inactive instead.`,
        "CUSTOMER_HAS_ORDERS",
        { totalOrders: String(existing.totalOrders) }
      );
    }

    return executeDbOperation("customerService.deleteCustomer", async () => {
      await db.delete(customers).where(eq(customers.id, id));
      return { deletedId: id, code: existing.code };
    });
  },
};
