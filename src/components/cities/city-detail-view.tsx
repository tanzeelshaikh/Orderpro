"use client";

import React, { useCallback, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpRight,
  ClipboardList,
  DollarSign,
  MapPin,
  Pencil,
  Phone,
  Store,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react";
import { APP_CONFIG } from "@/config/app.config";
import type { CityDetailsDTO, CityWithStats } from "@/services/city.service";
import type { ApiResponse } from "@/lib/errors";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Card } from "@/components/ui/card";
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
import { CityFormModal } from "./city-form-modal";
import { CityDeleteModal } from "./city-delete-modal";

export type CityDetailTab = "customers" | "salesmen" | "orders";

export interface CityDetailViewProps {
  initialDetails: CityDetailsDTO;
  allCities: CityWithStats[];
  initialTab?: CityDetailTab;
}

export function CityDetailView({
  initialDetails,
  allCities,
  initialTab = "customers",
}: CityDetailViewProps) {
  const router = useRouter();
  const toast = useToast();
  const { confirm } = useConfirm();

  const [details, setDetails] = useState<CityDetailsDTO>(initialDetails);
  const [activeTab, setActiveTab] = useState<CityDetailTab>(initialTab);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isProtectedDeleteOpen, setIsProtectedDeleteOpen] = useState(false);

  const { city, customers, salesmen, orders } = details;

  const refreshDetails = useCallback(async () => {
    try {
      const response = await fetch(`/api/cities/${city.id}`, {
        cache: "no-store",
      });
      const payload = (await response.json()) as ApiResponse<CityDetailsDTO>;
      if (response.ok && payload.success && payload.data) {
        setDetails(payload.data);
      }
    } catch {
      // Non-critical refresh
    }
  }, [city.id]);

  const handleDelete = async () => {
    if (city.customerCount + city.salesmanCount > 0) {
      setIsProtectedDeleteOpen(true);
      return;
    }

    const approved = await confirm({
      title: `Delete "${city.name}"?`,
      description: `Territory "${city.name}" will be permanently removed.`,
      confirmLabel: "Delete City",
      cancelLabel: "Cancel",
      tone: "danger",
    });
    if (!approved) return;

    try {
      const res = await fetch(`/api/cities/${city.id}`, { method: "DELETE" });
      const payload = (await res.json()) as ApiResponse<{ deletedId: number }>;
      if (!res.ok || !payload.success) {
        throw new Error(payload.error?.message ?? "Unable to delete city.");
      }
      toast.success("City Deleted", `"${city.name}" has been deleted.`);
      router.push("/cities");
      router.refresh();
    } catch (err) {
      toast.error("Delete Blocked", getErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={city.name}
        description={
          city.description ||
          "Territory overview for city-wise customers, field salesmen, and regional orders."
        }
        badge={{
          label: city.isActive ? "Active Territory" : "Inactive Territory",
          variant: city.isActive ? "success" : "outline",
        }}
        actions={
          <>
            <Link href="/cities">
              <Button
                variant="outline"
                size="sm"
                leftIcon={<ArrowLeft className="h-4 w-4" />}
              >
                Back to Cities
              </Button>
            </Link>
            <Button
              variant="primary"
              size="sm"
              onClick={() => setIsEditOpen(true)}
              leftIcon={<Pencil className="h-4 w-4" />}
            >
              Edit City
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

      {/* Territory KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="City-wise Customers"
          value={formatNumber(city.customerCount)}
          subtitle={`${city.activeCustomerCount} active customer accounts`}
          icon={Users}
          tone="blue"
        />
        <StatCard
          title="City-wise Salesmen"
          value={formatNumber(city.salesmanCount)}
          subtitle={`${city.activeSalesmanCount} active field reps`}
          icon={UserCheck}
          tone="navy"
        />
        <StatCard
          title="City-wise Orders"
          value={formatNumber(city.orderCount)}
          subtitle="Total regional order count"
          icon={ClipboardList}
          tone="sky"
        />
        <StatCard
          title="City Sales Volume"
          value={formatCurrency(city.totalSales)}
          subtitle="Non-cancelled order revenue"
          icon={DollarSign}
          tone="emerald"
        />
      </div>

      {/* Touch-friendly Segmented Tab Switcher */}
      <div
        role="tablist"
        aria-label="City territory breakdown"
        className="grid grid-cols-3 gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-2xs"
      >
        {(
          [
            {
              id: "customers",
              label: "Customers",
              count: customers.length,
              icon: Users,
            },
            {
              id: "salesmen",
              label: "Salesmen",
              count: salesmen.length,
              icon: UserCheck,
            },
            {
              id: "orders",
              label: "Orders",
              count: orders.length,
              icon: ClipboardList,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "flex items-center justify-center gap-2 min-h-[44px] rounded-xl px-3 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer",
                selected
                  ? "bg-[#0F172A] text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{tab.label}</span>
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[11px] font-bold",
                  selected
                    ? "bg-blue-500/25 text-blue-200"
                    : "bg-slate-100 text-slate-600"
                )}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Tab 1: City-wise Customers */}
      {activeTab === "customers" && (
        <Card noPadding={customers.length > 0} className="overflow-hidden">
          {customers.length === 0 ? (
            <EmptyState
              icon={Users}
              title={`No customers in ${city.name}`}
              description="Assign existing customers or add new customer accounts to this city."
              action={
                <Link href={`/customers?cityId=${city.id}`}>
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
                        className="font-semibold text-slate-900 hover:text-blue-600 transition-colors"
                      >
                        {cust.name}
                      </Link>
                      <Badge variant="primary">{cust.customerType}</Badge>
                      <Badge
                        variant={cust.isActive ? "success" : "outline"}
                        dot
                      >
                        {cust.isActive ? "Active" : "Inactive"}
                      </Badge>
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
                      <span>
                        Salesman:{" "}
                        <strong className="text-slate-700">
                          {cust.salesmanName || "Unassigned"}
                        </strong>
                      </span>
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
                        Details
                      </Button>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* Tab 2: City-wise Salesmen */}
      {activeTab === "salesmen" && (
        <Card noPadding={salesmen.length > 0} className="overflow-hidden">
          {salesmen.length === 0 ? (
            <EmptyState
              icon={UserCheck}
              title={`No salesmen assigned to ${city.name}`}
              description="Assign a field sales representative to manage customer accounts in this city."
              action={
                <Link href={`/salesmen?cityId=${city.id}`}>
                  <Button variant="primary" size="sm">
                    Open Salesmen Module
                  </Button>
                </Link>
              }
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {salesmen.map((rep) => (
                <div
                  key={rep.id}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/salesmen/${rep.id}`}
                        className="font-semibold text-slate-900 hover:text-blue-600 transition-colors"
                      >
                        {rep.name}
                      </Link>
                      <Badge variant="outline">{rep.code}</Badge>
                      <Badge variant={rep.isActive ? "success" : "outline"} dot>
                        {rep.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                      {rep.phone && (
                        <span className="inline-flex items-center gap-1">
                          <Phone className="h-3.5 w-3.5 text-slate-400" />
                          {rep.phone}
                        </span>
                      )}
                      <span>
                        Assigned Customers:{" "}
                        <strong className="text-slate-700">
                          {formatNumber(rep.assignedCustomersCount)}
                        </strong>
                      </span>
                      <span>
                        Total Orders:{" "}
                        <strong className="text-slate-700">
                          {formatNumber(rep.totalOrders)}
                        </strong>
                      </span>
                    </div>
                  </div>

                  <Link href={`/salesmen/${rep.id}`}>
                    <Button
                      size="sm"
                      variant="outline"
                      rightIcon={<ArrowUpRight className="h-3.5 w-3.5" />}
                    >
                      Performance
                    </Button>
                  </Link>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* Tab 3: City-wise Orders */}
      {activeTab === "orders" && (
        <Card noPadding={orders.length > 0} className="overflow-hidden">
          {orders.length === 0 ? (
            <EmptyState
              icon={ClipboardList}
              title={`No orders recorded in ${city.name}`}
              description="Orders placed for customers in this city territory will appear here automatically."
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
                        {ord.salesmanName
                          ? ` • Rep: ${ord.salesmanName}`
                          : ""}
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

      {/* Footer Metadata */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 pt-1">
        <span className="inline-flex items-center gap-1.5">
          <MapPin className="h-3.5 w-3.5" />
          Territory ID #{city.id}
        </span>
        <span>Last Updated: {formatDateTime(city.updatedAt)}</span>
      </div>

      <CityFormModal
        isOpen={isEditOpen}
        onClose={() => setIsEditOpen(false)}
        editingCity={city}
        onSaved={() => void refreshDetails()}
      />

      <CityDeleteModal
        isOpen={isProtectedDeleteOpen}
        onClose={() => setIsProtectedDeleteOpen(false)}
        cityToDelete={city}
        availableCities={allCities}
        onDeleted={() => {
          router.push("/cities");
          router.refresh();
        }}
      />
    </div>
  );
}
