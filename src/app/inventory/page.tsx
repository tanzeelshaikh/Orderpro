import React from "react";
import type { Metadata } from "next";
import { categoryService, inventoryService } from "@/services";
import { InventoryView } from "@/components/inventory/inventory-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Inventory Management",
};

export default async function InventoryPage() {
  const [initialData, categoriesResult] = await Promise.all([
    inventoryService.getInventoryOverview({ page: 1, pageSize: 20 }),
    categoryService.listCategories(),
  ]);

  return (
    <InventoryView
      initialData={initialData}
      categories={categoriesResult.items}
    />
  );
}
