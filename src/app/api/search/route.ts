import { ilike, or } from "drizzle-orm";
import { db } from "@/db";
import { cities, customers, orders, products, salesmen } from "@/db/schema";
import { apiError, apiSuccess } from "@/lib/errors";

export const dynamic = "force-dynamic";

export interface GlobalSearchRecord {
  id: string;
  entityType: "order" | "product" | "customer" | "salesman" | "city";
  title: string;
  subtitle: string;
  href: string;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") ?? "").trim();

    if (q.length < 2) {
      return apiSuccess({ results: [] as GlobalSearchRecord[] });
    }

    const pattern = `%${q}%`;

    const [orderRows, prodRows, custRows, repRows, cityRows] =
      await Promise.all([
        db
          .select({
            id: orders.id,
            orderNumber: orders.orderNumber,
            customerName: orders.customerNameSnapshot,
            status: orders.status,
          })
          .from(orders)
          .where(
            or(
              ilike(orders.orderNumber, pattern),
              ilike(orders.customerNameSnapshot, pattern),
              ilike(orders.shopNameSnapshot, pattern)
            )
          )
          .limit(5),

        db
          .select({
            id: products.id,
            name: products.name,
            sku: products.sku,
            unit: products.unit,
          })
          .from(products)
          .where(
            or(
              ilike(products.name, pattern),
              ilike(products.sku, pattern),
              ilike(products.barcode, pattern)
            )
          )
          .limit(5),

        db
          .select({
            id: customers.id,
            name: customers.name,
            shopName: customers.businessName,
            code: customers.code,
          })
          .from(customers)
          .where(
            or(
              ilike(customers.name, pattern),
              ilike(customers.businessName, pattern),
              ilike(customers.phone, pattern),
              ilike(customers.code, pattern)
            )
          )
          .limit(5),

        db
          .select({
            id: salesmen.id,
            name: salesmen.name,
            code: salesmen.code,
          })
          .from(salesmen)
          .where(
            or(ilike(salesmen.name, pattern), ilike(salesmen.code, pattern))
          )
          .limit(4),

        db
          .select({
            id: cities.id,
            name: cities.name,
          })
          .from(cities)
          .where(ilike(cities.name, pattern))
          .limit(4),
      ]);

    const results: GlobalSearchRecord[] = [
      ...orderRows.map((o) => ({
        id: `order-${o.id}`,
        entityType: "order" as const,
        title: o.orderNumber,
        subtitle: `Order • ${o.customerName || "Customer"} (${o.status})`,
        href: `/orders/${o.id}`,
      })),
      ...prodRows.map((p) => ({
        id: `prod-${p.id}`,
        entityType: "product" as const,
        title: p.name,
        subtitle: `Product • SKU: ${p.sku} (${p.unit})`,
        href: `/products/${p.id}`,
      })),
      ...custRows.map((c) => ({
        id: `cust-${c.id}`,
        entityType: "customer" as const,
        title: c.name,
        subtitle: `Customer • ${c.shopName ? `${c.shopName} • ` : ""}${c.code}`,
        href: `/customers/${c.id}`,
      })),
      ...repRows.map((s) => ({
        id: `rep-${s.id}`,
        entityType: "salesman" as const,
        title: s.name,
        subtitle: `Salesman • ${s.code}`,
        href: `/salesmen/${s.id}`,
      })),
      ...cityRows.map((ci) => ({
        id: `city-${ci.id}`,
        entityType: "city" as const,
        title: ci.name,
        subtitle: "Territory City",
        href: `/cities/${ci.id}`,
      })),
    ];

    return apiSuccess({ results });
  } catch (error) {
    return apiError(error);
  }
}
