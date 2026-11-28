import React from "react";
import type { Metadata } from "next";
import {
  categoryService,
  cityService,
  productService,
  salesmanAuthService,
  salesmanService,
} from "@/services";
import { SalesmanOrderTerminal } from "@/components/salesman-orders/salesman-order-terminal";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Salesman Order Terminal",
};

export default async function SalesmanOrderPage() {
  const [
    initialSession,
    allSalesmenOptions,
    citiesResult,
    categoriesResult,
    productsResult,
  ] = await Promise.all([
    salesmanAuthService.getServerComponentSession(),
    salesmanService.listAllSalesmenOptions(),
    cityService.listCities(),
    categoryService.listCategories({ onlyActive: true }),
    productService.listProducts({ page: 1, pageSize: 60, status: "active" }),
  ]);

  const activeSalesmen = allSalesmenOptions.filter((s) => s.isActive);

  return (
    <SalesmanOrderTerminal
      initialSession={initialSession}
      activeSalesmen={activeSalesmen}
      cities={citiesResult.items}
      categories={categoriesResult.items}
      initialProducts={productsResult.items}
    />
  );
}
