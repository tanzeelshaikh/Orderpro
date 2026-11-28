import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { categoryService, productService } from "@/services";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { ProductDetailPageView } from "@/components/products/product-detail-page-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Product Details",
};

export default async function ProductDetailPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const numericId = Number.parseInt(id, 10);

  if (!Number.isInteger(numericId) || numericId <= 0) {
    notFound();
  }

  let data: Awaited<
    ReturnType<typeof Promise.all<[ReturnType<typeof productService.getProductById>, ReturnType<typeof categoryService.listCategories>]>>
  >;

  try {
    data = await Promise.all([
      productService.getProductById(numericId),
      categoryService.listCategories(),
    ]);
  } catch (err) {
    if (err instanceof NotFoundError || err instanceof ValidationError) {
      notFound();
    }
    throw err;
  }

  const [product, categoryResult] = data;

  return (
    <ProductDetailPageView
      initialProduct={product}
      initialCategories={categoryResult.items}
    />
  );
}
