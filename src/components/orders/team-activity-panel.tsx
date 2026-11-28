"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Award,
  ClipboardList,
  Clock,
  DollarSign,
  Eye,
  MapPin,
  Smartphone,
  UserCheck,
} from "lucide-react";
import type { TeamOrderActivitySummary } from "@/services/order.service";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StatCard } from "@/components/ui/stat-card";
import { EmptyState } from "@/components/ui/empty-state";
import {
  formatCurrency,
  formatDateTime,
  formatNumber,
} from "@/lib/utils";

export interface TeamActivityPanelProps {
  activity: TeamOrderActivitySummary;
  isSyncing: boolean;
  onSelectSalesmanOrders: (salesmanId: number) => void;
}

export function TeamActivityPanel({
  activity,
  isSyncing,
  onSelectSalesmanOrders,
}: TeamActivityPanelProps) {
  const { teamTotals, salesmen } = activity;

  return (
    <div className="space-y-5">
      {/* Team Control Summary KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Salesman Team Orders"
          value={formatNumber(teamTotals.totalTeamOrders)}
          subtitle={`${formatNumber(teamTotals.todaysTeamOrders)} placed today`}
          icon={ClipboardList}
          tone="navy"
          isLoading={isSyncing}
        />
        <StatCard
          title="Submitted Field Orders"
          value={formatNumber(teamTotals.submittedFieldOrders)}
          subtitle="Sent from Android terminals"
          icon={Smartphone}
          tone="blue"
          isLoading={isSyncing}
        />
        <StatCard
          title="Team Pending Queue"
          value={formatNumber(teamTotals.pendingTeamOrders)}
          subtitle="Awaiting Owner approval"
          icon={Clock}
          tone="amber"
          isLoading={isSyncing}
        />
        <StatCard
          title="Team Active Sales"
          value={formatCurrency(teamTotals.totalTeamSales)}
          subtitle={`Today: ${formatCurrency(teamTotals.todaysTeamSales)}`}
          icon={DollarSign}
          tone="emerald"
          isLoading={isSyncing}
        />
      </div>

      {salesmen.length === 0 ? (
        <Card>
          <EmptyState
            icon={UserCheck}
            title="No salesmen registered yet"
            description="Add salesmen in the Salesmen module to track team field orders and performance."
            action={
              <Link href="/salesmen">
                <Button variant="primary">Manage Salesmen</Button>
              </Link>
            }
          />
        </Card>
      ) : (
        <>
          {/* Desktop Team Activity Table */}
          <Card noPadding className="hidden lg:block overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3.5 pl-6 pr-4">Salesman &amp; Territory</th>
                    <th className="px-4 py-3.5 text-right">Submitted</th>
                    <th className="px-4 py-3.5 text-right">Order Count</th>
                    <th className="px-4 py-3.5 text-right">Pending</th>
                    <th className="px-4 py-3.5 text-right">Order Totals</th>
                    <th className="px-4 py-3.5">Performance</th>
                    <th className="py-3.5 pl-4 pr-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {salesmen.map((rep) => (
                    <tr
                      key={rep.id}
                      className="hover:bg-blue-50/30 transition-colors"
                    >
                      <td className="py-4 pl-6 pr-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0F172A] text-white font-bold text-sm">
                            {rep.name.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <Link
                                href={`/salesmen/${rep.id}`}
                                className="font-semibold text-slate-900 hover:text-blue-600"
                              >
                                {rep.name}
                              </Link>
                              <Badge
                                variant={rep.isActive ? "success" : "outline"}
                                dot
                              >
                                {rep.isActive ? "Active" : "Inactive"}
                              </Badge>
                            </div>
                            <p className="mt-0.5 text-xs text-slate-500 flex items-center gap-2">
                              <span className="font-mono">{rep.code}</span>
                              <span>•</span>
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3 w-3 text-blue-600" />
                                {rep.cityName || "Unassigned"}
                              </span>
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-4 text-right">
                        <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-blue-700 tabular-nums">
                          <Smartphone className="h-3 w-3" />
                          {formatNumber(rep.submittedOrders)}
                        </span>
                      </td>

                      <td className="px-4 py-4 text-right">
                        <span className="font-bold text-slate-900 tabular-nums block">
                          {formatNumber(rep.totalOrders)}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {formatNumber(rep.todaysOrders)} today
                        </span>
                      </td>

                      <td className="px-4 py-4 text-right">
                        {rep.pendingOrders > 0 ? (
                          <Badge variant="warning" dot>
                            {formatNumber(rep.pendingOrders)} pending
                          </Badge>
                        ) : (
                          <span className="text-xs text-slate-400">0</span>
                        )}
                      </td>

                      <td className="px-4 py-4 text-right whitespace-nowrap">
                        <span className="font-extrabold text-slate-900 tabular-nums block">
                          {formatCurrency(rep.totalSales)}
                        </span>
                        <span className="text-[11px] text-emerald-700 font-medium tabular-nums">
                          Today: {formatCurrency(rep.todaysSales)}
                        </span>
                      </td>

                      <td className="px-4 py-4 min-w-[180px]">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-slate-600 flex items-center gap-1">
                              <Award className="h-3.5 w-3.5 text-emerald-600" />
                              Delivered: {rep.deliveredOrders}
                            </span>
                            <span className="font-bold text-slate-900 tabular-nums">
                              {rep.fulfillmentRate}%
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-blue-600 to-emerald-500"
                              style={{ width: `${rep.fulfillmentRate}%` }}
                            />
                          </div>
                          <p className="text-[11px] text-slate-400">
                            Approved: {rep.approvalRate}% • Avg:{" "}
                            {formatCurrency(rep.averageOrderValue)}
                          </p>
                        </div>
                      </td>

                      <td className="py-4 pl-4 pr-6 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => onSelectSalesmanOrders(rep.id)}
                            leftIcon={<Eye className="h-3.5 w-3.5" />}
                          >
                            View Orders
                          </Button>
                          <Link href={`/salesmen/${rep.id}`}>
                            <Button
                              size="sm"
                              variant="ghost"
                              title="Salesman Profile"
                              aria-label={`Open ${rep.name} profile`}
                            >
                              <ArrowUpRight className="h-4 w-4 text-slate-600" />
                            </Button>
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Mobile & Tablet Cards */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:hidden">
            {salesmen.map((rep) => (
              <Card
                key={rep.id}
                className="p-4 flex flex-col justify-between space-y-3.5"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-base font-bold text-slate-900">
                        {rep.name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {rep.code} • {rep.cityName || "Unassigned"}
                      </p>
                    </div>
                    <Badge
                      variant={rep.pendingOrders > 0 ? "warning" : "success"}
                      dot
                    >
                      {rep.pendingOrders > 0
                        ? `${rep.pendingOrders} Pending`
                        : "Up to date"}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-xl border border-slate-100 bg-slate-50/80 p-2.5 text-center">
                    <div>
                      <p className="text-[10px] font-bold uppercase text-slate-400">
                        Orders
                      </p>
                      <p className="mt-0.5 text-xs font-bold text-slate-900 tabular-nums">
                        {formatNumber(rep.totalOrders)}
                      </p>
                    </div>
                    <div className="border-x border-slate-200/70">
                      <p className="text-[10px] font-bold uppercase text-blue-600">
                        App Sent
                      </p>
                      <p className="mt-0.5 text-xs font-bold text-blue-700 tabular-nums">
                        {formatNumber(rep.submittedOrders)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase text-emerald-600">
                        Sales
                      </p>
                      <p className="mt-0.5 text-xs font-bold text-slate-900 tabular-nums">
                        {formatCurrency(rep.totalSales)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>
                      Fulfillment:{" "}
                      <strong className="text-slate-900">
                        {rep.fulfillmentRate}%
                      </strong>{" "}
                      ({rep.deliveredOrders} delivered)
                    </span>
                    {rep.lastOrderAt && (
                      <span className="text-[11px] text-slate-400">
                        {formatDateTime(rep.lastOrderAt)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                  <Button
                    size="sm"
                    variant="secondary"
                    fullWidth
                    onClick={() => onSelectSalesmanOrders(rep.id)}
                    leftIcon={<Eye className="h-3.5 w-3.5" />}
                  >
                    View Salesman Orders
                  </Button>
                  <Link href={`/salesmen/${rep.id}`}>
                    <Button size="sm" variant="outline">
                      Profile
                    </Button>
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
