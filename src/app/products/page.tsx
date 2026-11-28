import React from "react";
import type { Metadata } from "next";
import {
  categoryService,
  productService,
  settingsService,
} from "@/services";
import { ProductsView } from "@/components/products/products-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Products",
};

export default async function ProductsPage(props: {
  searchParams: Promise<{ categoryId?: string }>;
}) {
  const resolvedSearch = await props.searchParams;
  const initialCategoryFilter = resolvedSearch.categoryId ?? "all";

  const [initialProducts, categoryResult, sysSettings] = await Promise.all([
    productService.listProducts({
      page: 1,
      pageSize: 20,
      categoryId: initialCategoryFilter,
    }),
    categoryService.listCategories(),
    settingsService.getSettings(),
  ]);

  return (
    <ProductsView
      initialProducts={initialProducts}
      initialCategories={categoryResult.items}
      initialCategoryFilter={initialCategoryFilter}
      unitOptions={sysSettings.units.customUnits}
      defaultUnit={sysSettings.units.defaultUnit}
      defaultMinimumStock={sysSettings.stock.defaultLowStockThreshold}
    />
  );
}
