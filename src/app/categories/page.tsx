import React from "react";
import type { Metadata } from "next";
import { categoryService } from "@/services";
import { CategoriesView } from "@/components/categories/categories-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Categories",
};

export default async function CategoriesPage() {
  const initialData = await categoryService.listCategories();
  return <CategoriesView initialData={initialData} />;
}
