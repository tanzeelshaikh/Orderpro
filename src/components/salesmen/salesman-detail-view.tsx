"use client";

import React, { useCallback, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRightLeft,
  ArrowUpRight,
  Award,
  ClipboardList,
  Clock,
  DollarSign,
  FileText,
  MapPin,
  Pencil,
  Phone,
  Store,
  Trash2,
  Users,
} from "lucide-react";
import { APP_CONFIG } from "@/config/app.config";
import type { CityWithStats } from "@/services/city.service";
import type { SalesmanDetailsDTO } from "@/services/salesman.service";
import type { ApiResponse } from "@/lib/errors";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useToast } from "@/providers/toast-provider";
import { useConfirm } from "@/providers/confirm-provider";
import {
  cn,
  formatCurrency,
  formatDateTime,
  formatNumber,
  getErrorMessage,
} from "@/lib/utils";
import { SalesmanFormModal } from "./salesman-form-modal";
import { SalesmanCityModal } from "./salesman-city-modal";

export interface SalesmanDetailViewProps {
  initialDetails: SalesmanDetailsDTO;
  initialCities: CityWithStats[];
}

export function SalesmanDetailView({
  initialDetails,
  initialCities,
}: SalesmanDetailViewProps) {
  const router = useRouter();
  const toast = useToast();
  const { confirm } = useConfirm();

  const [details, setDetails] = useState<SalesmanDetailsDTO>(initialDetails);
  const [cities, setCities] = useState<CityWithStats[]>(initialCities);
  const [activeTab, setActiveTab] = useState<"customers" | "orders">(
    "customers"
  );
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isChangeCityOpen, setIsChangeCityOpen] = useState(false);

  const { salesman, performance, customers, orders } = details;

  const refreshDetails = useCallback(async () => {
    try {
      const res = await fetch(`/api/salesmen/${salesman.id}`, {
        cache: "no-store",
      });
      const payload = (await res.json()) as ApiResponse<SalesmanDetailsDTO>;
      if (res.ok && payload.success && payload.data) {
        setDetails(payload.data);
      }
    } catch {
      // Non-critical background refresh
    }
  }, [salesman.id]);

  const handleDelete = async () => {
    const approved = await confirm({
      title: `Delete "${salesman.name}"?`,
      description: `Salesman "${salesman.name}" (${salesman.code}) will be permanently removed if no historical orders exist.`,
      confirmLabel: "Delete Salesman",
      cancelLabel: "Cancel",
      tone: "danger",
    });
    if (!approved) return;

    try {
      const res = await fetch(`/api/salesmen/${salesman.id}`, {
        method: "DELETE",
      });
      const payload = (await res.json()) as ApiResponse<{ deletedId: number }>;
      if (!res.ok || !payload.success) {
        throw new Error(payload.error?.message ?? "Unable to delete salesman.");
      }
      toast.success("Salesman Deleted", `"${salesman.name}" was removed.`);
      router.push("/salesmen");
      router.refresh();
    } catch (err) {
      toast.error("Delete Prevented", getErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={salesman.name}
        description={`Staff Code: ${salesman.code} • Assigned City: ${
          salesman.cityName || "Unassigned"
        }`}
        badge={{
          label: salesman.isActive ? "Active Salesman" : "Inactive Salesman",
          variant: salesman.isActive ? "success" : "outline",
        }}
        actions={
          <>
            <Link href="/salesmen">
              <Button
                variant="outline"
                size="sm"
                leftIcon={<ArrowLeft className="h-4 w-4" />}
              >
                Back to Salesmen
              </Button>
            </Link>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setIsChangeCityOpen(true)}
              leftIcon={<ArrowRightLeft className="h-4 w-4" />}
            >
              Change City
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => setIsEditOpen(true)}
              leftIcon={<Pencil className="h-4 w-4" />}
            >
              Edit Salesman
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void handleDelete()}
              leftIcon={<Trash2 className="h-4 w-4 text-red-600" />}
              className="text-red-600 hover:bg-red-50 hover:text-red-700"
            >
              Delete
            </Button>
          </>
        }
      />

      {/* 4 Required Salesman KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Orders"
          value={formatNumber(performance.totalOrders)}
          subtitle="All attributed orders"
          icon={ClipboardList}
          tone="navy"
        />
        <StatCard
          title="Total Sales"
          value={formatCurrency(performance.totalSales)}
          subtitle="Cumulative non-cancelled sales"
          icon={DollarSign}
          tone="blue"
        />
        <StatCard
          title="Pending Orders"
          value={formatNumber(performance.pendingOrders)}
          subtitle="Awaiting fulfillment"
          icon={Clock}
          tone="amber"
        />
        <StatCard
          title="Performance Rate"
          value={`${performance.completionRate}%`}
          subtitle={`${formatNumber(performance.completedOrders)} completed orders`}
          icon={Award}
          tone="emerald"
        />
      </div>

      {/* Profile + Performance Analytics Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Profile Card */}
        <Card className="lg:col-span-5 space-y-4">
          <CardHeader className="mb-2">
            <div>
              <CardTitle>Salesman Profile</CardTitle>
              <CardDescription>
                Contact details, territory &amp; field notes
              </CardDescription>
            </div>
            <Badge variant="outline">{salesman.code}</Badge>
          </CardHeader>

          <div className="space-y-3 text-sm">
            <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5">
              <span className="text-xs text-slate-500 flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5 text-slate-400" />
                Phone Number
              </span>
              <span className="font-semibold text-slate-900">
                {salesman.phone || "—"}
              </span>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5">
              <span className="text-xs text-slate-500 flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-slate-400" />
                Assigned City
              </span>
              {salesman.cityName && salesman.cityId ? (
                <Link
                  href={`/cities/${salesman.cityId}`}
                  className="font-semibold text-blue-600 hover:underline"
                >
                  {salesman.cityName}
                </Link>
              ) : (
                <span className="text-slate-400">Unassigned</span>
              )}
            </div>

            <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 space-y-1">
              <span className="text-xs text-slate-500 block">Address</span>
              <p className="text-sm text-slate-800 whitespace-pre-wrap">
                {salesman.address || (
                  <span className="text-slate-400 italic">
                    No address recorded
                  </span>
                )}
              </p>
            </div>

            <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 space-y-1">
              <span className="text-xs text-slate-500 flex items-center gap-1.5">
                <FileText className="h-3.5 w-3.5 text-slate-400" />
                Notes
              </span>
              <p className="text-sm text-slate-700 whitespace-pre-wrap">
                {salesman.notes || (
                  <span className="text-slate-400 italic">No notes added</span>
                )}
              </p>
            </div>
          </div>
        </Card>

        {/* Performance Breakdown Card */}
        <Card className="lg:col-span-7 flex flex-col justify-between space-y-5">
          <div>
            <CardHeader>
              <div>
                <CardTitle>Salesman Performance Breakdown</CardTitle>
                <CardDescription>
                  Order fulfillment efficiency, monthly sales &amp; customer
                  coverage
                </CardDescription>
              </div>
              <Badge variant="primary">Live Metrics</Badge>
            </CardHeader>

            {/* Fulfillment Progress Bar */}
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-slate-700">Order Completion Rate</span>
                <span className="text-blue-700">
                  {performance.completionRate}% ({performance.completedOrders} /{" "}
                  {performance.totalOrders})
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-blue-600 to-emerald-500 transition-all duration-300"
                  style={{ width: `${performance.completionRate}%` }}
                />
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200/80 bg-white p-3.5">
                <p className="text-xs text-slate-500">Monthly Sales (MTD)</p>
                <p className="mt-1 text-base font-bold text-blue-700 tabular-nums">
                  {formatCurrency(performance.monthlySales)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-white p-3.5">
                <p className="text-xs text-slate-500">Avg. Order Value</p>
                <p className="mt-1 text-base font-bold text-slate-900 tabular-nums">
                  {formatCurrency(performance.averageOrderValue)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-white p-3.5">
                <p className="text-xs text-slate-500">Assigned Customers</p>
                <p className="mt-1 text-base font-bold text-slate-900 tabular-nums">
                  {formatNumber(performance.assignedCustomersCount)}{" "}
                  <span className="text-xs font-normal text-slate-400">
                    ({performance.activeCustomersCount} active)
                  </span>
                </p>
              </div>
              <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/40 p-3.5">
                <p className="text-xs text-emerald-700 font-medium">
                  Completed Orders
                </p>
                <p className="mt-1 text-base font-bold text-emerald-800 tabular-nums">
                  {formatNumber(performance.completedOrders)}
                </p>
              </div>
              <div className="rounded-xl border border-amber-200/70 bg-amber-50/40 p-3.5">
                <p className="text-xs text-amber-700 font-medium">
                  Pending Orders
                </p>
                <p className="mt-1 text-base font-bold text-amber-800 tabular-nums">
                  {formatNumber(performance.pendingOrders)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5">
                <p className="text-xs text-slate-500">Cancelled Orders</p>
                <p className="mt-1 text-base font-bold text-slate-700 tabular-nums">
                  {formatNumber(performance.cancelledOrders)}
                </p>
              </div>
            </div>
          </div>

          <p className="text-xs text-slate-400">
            Historical orders remain preserved even when this salesman is
            reassigned to another city or their profile details are updated.
          </p>
        </Card>
      </div>

      {/* Assigned Customers & Historical Orders Tabs */}
      <div
        role="tablist"
        aria-label="Salesman portfolio and orders"
        className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-2xs max-w-md"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "customers"}
          onClick={() => setActiveTab("customers")}
          className={cn(
            "flex items-center justify-center gap-2 min-h-[44px] rounded-xl px-3 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer",
            activeTab === "customers"
              ? "bg-[#0F172A] text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-50"
          )}
        >
          <Users className="h-4 w-4" />
          <span>Assigned Customers ({customers.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "orders"}
          onClick={() => setActiveTab("orders")}
          className={cn(
            "flex items-center justify-center gap-2 min-h-[44px] rounded-xl px-3 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer",
            activeTab === "orders"
              ? "bg-[#0F172A] text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-50"
          )}
        >
          <ClipboardList className="h-4 w-4" />
          <span>Order History ({orders.length})</span>
        </button>
      </div>

      {activeTab === "customers" ? (
        <Card noPadding={customers.length > 0} className="overflow-hidden">
          {customers.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No customers assigned yet"
              description={`Assign customers to ${salesman.name} from the Customer Management module.`}
              action={
                <Link href={`/customers?salesmanId=${salesman.id}`}>
                  <Button variant="primary" size="sm">
                    Open Customers Module
                  </Button>
                </Link>
              }
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {customers.map((cust) => (
                <div
                  key={cust.id}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/customers/${cust.id}`}
                        className="font-semibold text-slate-900 hover:text-blue-600"
                      >
                        {cust.name}
                      </Link>
                      <Badge variant="primary">{cust.customerType}</Badge>
                      {cust.cityName && (
                        <Badge variant="outline">{cust.cityName}</Badge>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                      {cust.shopName && (
                        <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                          <Store className="h-3.5 w-3.5 text-slate-400" />
                          {cust.shopName}
                        </span>
                      )}
                      {cust.phone && (
                        <span className="inline-flex items-center gap-1">
                          <Phone className="h-3.5 w-3.5 text-slate-400" />
                          {cust.phone}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4">
                    <div className="sm:text-right">
                      <span className="block text-[11px] text-slate-400">
                        Outstanding Balance
                      </span>
                      <span className="text-sm font-bold text-slate-900 tabular-nums">
                        {formatCurrency(cust.outstandingBalance)}
                      </span>
                    </div>
                    <Link href={`/customers/${cust.id}`}>
                      <Button
                        size="sm"
                        variant="outline"
                        rightIcon={<ArrowUpRight className="h-3.5 w-3.5" />}
                      >
                        View
                      </Button>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      ) : (
        <Card noPadding={orders.length > 0} className="overflow-hidden">
          {orders.length === 0 ? (
            <EmptyState
              icon={ClipboardList}
              title="No orders attributed yet"
              description="Orders handled by this salesman will be listed here with preserved historical snapshots."
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {orders.map((ord) => {
                const statusMeta =
                  APP_CONFIG.orders.statuses[ord.status] ??
                  APP_CONFIG.orders.statuses.pending;
                const payMeta =
                  APP_CONFIG.orders.paymentStatuses[ord.paymentStatus] ??
                  APP_CONFIG.orders.paymentStatuses.unpaid;

                return (
                  <div
                    key={ord.id}
                    className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/orders/${ord.id}`}
                          className="font-mono font-bold text-slate-900 hover:text-blue-600 transition-colors"
                        >
                          {ord.orderNumber}
                        </Link>
                        <Badge variant={statusMeta.variant} dot>
                          {statusMeta.label}
                        </Badge>
                        <Badge variant={payMeta.variant}>{payMeta.label}</Badge>
                      </div>
                      <p className="text-xs text-slate-500">
                        Customer:{" "}
                        <Link
                          href={`/customers/${ord.customerId}`}
                          className="font-semibold text-slate-800 hover:text-blue-600"
                        >
                          {ord.customerName}
                        </Link>
                        {ord.shopName ? ` (${ord.shopName})` : ""}
                        {ord.cityName ? ` • City: ${ord.cityName}` : ""}
                      </p>
                    </div>

                    <div className="flex items-center justify-between sm:block sm:text-right">
                      <p className="text-sm font-bold text-slate-900 tabular-nums">
                        {formatCurrency(ord.totalAmount)}
                      </p>
                      <p className="text-xs text-slate-400">
                        {formatDateTime(ord.orderDate)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}

      <SalesmanFormModal
        isOpen={isEditOpen}
        onClose={() => setIsEditOpen(false)}
        editingSalesman={salesman}
        cities={cities}
        onCityCreated={(newCity) => setCities((prev) => [...prev, newCity])}
        onSaved={() => void refreshDetails()}
      />

      <SalesmanCityModal
        isOpen={isChangeCityOpen}
        onClose={() => setIsChangeCityOpen(false)}
        salesman={salesman}
        cities={cities}
        onSaved={() => void refreshDetails()}
      />
    </div>
  );
}
