import React from "react";
import type { Metadata } from "next";
import {
  categoryService,
  cityService,
  customerService,
  productService,
  REPORT_CATALOG,
  reportService,
  salesmanService,
  type ReportType,
} from "@/services";
import { ReportsView } from "@/components/reports/reports-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Reports & Business Analytics",
};

export default async function ReportsPage(props: {
  searchParams: Promise<{ reportType?: string }>;
}) {
  const query = await props.searchParams;
  const requestedType = query.reportType as ReportType | undefined;
  const initialType: ReportType =
    requestedType && requestedType in REPORT_CATALOG
      ? requestedType
      : "daily_sales";

  const [
    initialReport,
    citiesResult,
    salesmenOptions,
    customersResult,
    categoriesResult,
    productsResult,
  ] = await Promise.all([
    reportService.generateReport({ reportType: initialType }),
    cityService.listCities(),
    salesmanService.listAllSalesmenOptions(),
    customerService.listCustomers({ page: 1, pageSize: 100 }),
    categoryService.listCategories(),
    productService.listProducts({ page: 1, pageSize: 100 }),
  ]);

  return (
    <ReportsView
      initialReport={initialReport}
      cities={citiesResult.items}
      salesmen={salesmenOptions}
      customers={customersResult.items}
      categories={categoriesResult.items}
      products={productsResult.items}
    />
  );
}
