import React from "react";
import Link from "next/link";
import { ArrowRight, ClipboardList, Plus } from "lucide-react";
import { APP_CONFIG } from "@/config/app.config";
import type { DashboardRecentOrder } from "@/services/dashboard.service";
import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ListRowsSkeleton } from "@/components/ui/loading-state";
import { formatCurrency, formatDateTime } from "@/lib/utils";

export interface RecentOrdersCardProps {
  orders: DashboardRecentOrder[];
  isLoading?: boolean;
}

export function RecentOrdersCard({
  orders,
  isLoading = false,
}: RecentOrdersCardProps) {
  return (
    <Card className="flex flex-col justify-between">
      <div>
        <CardHeader>
          <div>
            <CardTitle>Recent Orders</CardTitle>
            <CardDescription>
              Latest sales orders recorded in PostgreSQL
            </CardDescription>
          </div>
          <Link href="/orders">
            <Button
              variant="ghost"
              size="sm"
              rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
            >
              View All
            </Button>
          </Link>
        </CardHeader>

        {isLoading ? (
          <ListRowsSkeleton rows={4} />
        ) : orders.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            compact
            title="No orders recorded yet"
            description="New customer orders will appear here in real time with status badges, assigned salesman, and invoice totals."
            action={
              <Link href="/orders/new">
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Plus className="h-4 w-4" />}
                >
                  Create Order
                </Button>
              </Link>
            }
            secondaryAction={
              <Link href="/orders">
                <Button variant="outline" size="sm">
                  Orders Workspace
                </Button>
              </Link>
            }
          />
        ) : (
          <div className="space-y-2.5">
            {orders.map((order) => {
              const statusMeta =
                APP_CONFIG.orders.statuses[order.status] ??
                APP_CONFIG.orders.statuses.pending;

              return (
                <div
                  key={order.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/75 bg-slate-50/40 px-4 py-3 transition-colors hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/orders/${order.id}`}
                        className="text-sm font-mono font-semibold text-slate-900 hover:text-blue-600 transition-colors"
                      >
                        {order.orderNumber}
                      </Link>
                      <Badge variant={statusMeta.variant} dot>
                        {statusMeta.label}
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 truncate">
                      {order.customerName}
                      {order.salesmanName ? ` • Rep: ${order.salesmanName}` : ""}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-sm font-bold text-slate-900 tabular-nums">
                      {formatCurrency(order.totalAmount)}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {formatDateTime(order.orderDate)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Card>
  );
}
