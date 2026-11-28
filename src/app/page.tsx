import React from "react";
import { dashboardService } from "@/services";
import { DashboardView } from "@/components/dashboard/dashboard-view";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const summary = await dashboardService.getDashboardSummary();
  return <DashboardView initialSummary={summary} />;
}
