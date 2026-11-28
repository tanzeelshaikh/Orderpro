import React from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, PackageCheck } from "lucide-react";
import { APP_CONFIG } from "@/config/app.config";
import type { DashboardLowStockItem } from "@/services/dashboard.service";
import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ListRowsSkeleton } from "@/components/ui/loading-state";

export interface LowStockCardProps {
  items: DashboardLowStockItem[];
  isLoading?: boolean;
}

export function LowStockCard({ items, isLoading = false }: LowStockCardProps) {
  return (
    <Card className="flex flex-col justify-between">
      <div>
        <CardHeader>
          <div>
            <div className="flex items-center gap-2">
              <CardTitle>Low Stock Alerts</CardTitle>
              <Badge variant="outline">Inventory Monitor</Badge>
            </div>
            <CardDescription>
              Products at or below threshold (default ≤{" "}
              {APP_CONFIG.inventory.defaultLowStockThreshold} units)
            </CardDescription>
          </div>
          <Link href="/inventory">
            <Button
              variant="ghost"
              size="sm"
              rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
            >
              Inventory
            </Button>
          </Link>
        </CardHeader>

        {isLoading ? (
          <ListRowsSkeleton rows={3} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={PackageCheck}
            compact
            title="No low-stock alerts"
            description="Stock alert monitoring is active. Products whose stock falls at or below their configured alert threshold will be flagged here."
            action={
              <Link href="/inventory">
                <Button variant="outline" size="sm">
                  Open Inventory
                </Button>
              </Link>
            }
          />
        ) : (
          <div className="space-y-2.5">
            {items.map((item) => {
              const isOut = item.stockQuantity <= 0;
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-amber-200/70 bg-amber-50/40 px-4 py-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                      <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <Link
                        href={`/products/${item.id}`}
                        className="block text-sm font-semibold text-slate-900 hover:text-blue-600 truncate transition-colors"
                      >
                        {item.name}
                      </Link>
                      <p className="text-xs text-slate-500">
                        SKU: {item.sku} • Min: {item.lowStockThreshold} {item.unit}
                      </p>
                    </div>
                  </div>
                  <Badge variant={isOut ? "danger" : "warning"} dot>
                    {item.stockQuantity} {item.unit}
                  </Badge>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Card>
  );
}
