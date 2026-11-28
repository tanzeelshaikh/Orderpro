"use client";

import React, { useCallback, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRightLeft,
  ClipboardList,
  DollarSign,
  FileText,
  MapPin,
  Pencil,
  Phone,
  Plus,
  ShoppingBag,
  Store,
  Trash2,
  UserCheck,
  Wallet,
} from "lucide-react";
import { APP_CONFIG } from "@/config/app.config";
import type { CityWithStats } from "@/services/city.service";
import type { CustomerDetailsDTO } from "@/services/customer.service";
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
  formatCurrency,
  formatDateTime,
  formatNumber,
  getErrorMessage,
} from "@/lib/utils";
import {
  CustomerFormModal,
  type SalesmanOptionItem,
} from "./customer-form-modal";
import { CustomerReassignModal } from "./customer-reassign-modal";

export interface CustomerDetailViewProps {
  initialDetails: CustomerDetailsDTO;
  initialCities: CityWithStats[];
  initialSalesmen: SalesmanOptionItem[];
}

export function CustomerDetailView({
  initialDetails,
  initialCities,
  initialSalesmen,
}: CustomerDetailViewProps) {
  const router = useRouter();
  const toast = useToast();
  const { confirm } = useConfirm();

  const [details, setDetails] = useState<CustomerDetailsDTO>(initialDetails);
  const [cities, setCities] = useState<CityWithStats[]>(initialCities);
  const [salesmen] = useState<SalesmanOptionItem[]>(initialSalesmen);

  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isReassignOpen, setIsReassignOpen] = useState(false);

  const { customer, financials, orders } = details;

  const refreshDetails = useCallback(async () => {
    try {
      const res = await fetch(`/api/customers/${customer.id}`, {
        cache: "no-store",
      });
      const payload = (await res.json()) as ApiResponse<CustomerDetailsDTO>;
      if (res.ok && payload.success && payload.data) {
        setDetails(payload.data);
      }
    } catch {
      // Background refresh
    }
  }, [customer.id]);

  const handleDelete = async () => {
    const approved = await confirm({
      title: `Delete "${customer.name}"?`,
      description: `Customer "${customer.name}" (${customer.code}) will be permanently deleted if no historical orders exist.`,
      confirmLabel: "Delete Customer",
      cancelLabel: "Cancel",
      tone: "danger",
    });
    if (!approved) return;

    try {
      const res = await fetch(`/api/customers/${customer.id}`, {
        method: "DELETE",
      });
      const payload = (await res.json()) as ApiResponse<{ deletedId: number }>;
      if (!res.ok || !payload.success) {
        throw new Error(payload.error?.message ?? "Unable to delete customer.");
      }
      toast.success("Customer Deleted", `"${customer.name}" was removed.`);
      router.push("/customers");
      router.refresh();
    } catch (err) {
      toast.error("Delete Prevented", getErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={customer.name}
        description={`${customer.shopName ? `${customer.shopName} • ` : ""}Code: ${
          customer.code
        } • Type: ${customer.customerType}`}
        badge={{
          label: customer.isActive ? "Active Customer" : "Inactive Customer",
          variant: customer.isActive ? "success" : "outline",
        }}
        actions={
          <>
            <Link href="/customers">
              <Button
                variant="outline"
                size="sm"
                leftIcon={<ArrowLeft className="h-4 w-4" />}
              >
                Back to Customers
              </Button>
            </Link>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setIsReassignOpen(true)}
              leftIcon={<ArrowRightLeft className="h-4 w-4" />}
            >
              Change City / Salesman
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => setIsEditOpen(true)}
              leftIcon={<Pencil className="h-4 w-4" />}
            >
              Edit Customer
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

      {/* 4 Financial & Purchasing KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Purchases"
          value={formatCurrency(financials.totalPurchases)}
          subtitle="Lifetime active order value"
          icon={ShoppingBag}
          tone="blue"
        />
        <StatCard
          title="Outstanding Balance"
          value={formatCurrency(financials.outstandingBalance)}
          subtitle="Current receivable balance"
          icon={DollarSign}
          tone={financials.outstandingBalance > 0 ? "amber" : "emerald"}
        />
        <StatCard
          title="Opening Balance"
          value={formatCurrency(financials.openingBalance)}
          subtitle="Initial account balance"
          icon={Wallet}
          tone="slate"
        />
        <StatCard
          title="Previous Orders"
          value={formatNumber(financials.totalOrders)}
          subtitle={`${financials.completedOrders} completed • ${financials.pendingOrders} pending`}
          icon={ClipboardList}
          tone="navy"
        />
      </div>

      {/* Customer Profile + Order History Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Customer & Shop Profile Card */}
        <Card className="lg:col-span-5 space-y-4">
          <CardHeader className="mb-2">
            <div>
              <CardTitle>Customer &amp; Shop Profile</CardTitle>
              <CardDescription>
                Account details, territory &amp; assigned salesman
              </CardDescription>
            </div>
            <Badge variant="primary">{customer.customerType}</Badge>
          </CardHeader>

          <div className="space-y-3 text-sm">
            <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5">
              <span className="text-xs text-slate-500 flex items-center gap-1.5">
                <Store className="h-3.5 w-3.5 text-slate-400" />
                Shop Name
              </span>
              <span className="font-semibold text-slate-900">
                {customer.shopName || "—"}
              </span>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5">
              <span className="text-xs text-slate-500 flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5 text-slate-400" />
                Phone Number
              </span>
              <span className="font-semibold text-slate-900">
                {customer.phone || "—"}
              </span>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5">
              <span className="text-xs text-slate-500 flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-slate-400" />
                City
              </span>
              {customer.cityName && customer.cityId ? (
                <Link
                  href={`/cities/${customer.cityId}`}
                  className="font-semibold text-blue-600 hover:underline"
                >
                  {customer.cityName}
                </Link>
              ) : (
                <span className="text-slate-400">Unassigned</span>
              )}
            </div>

            <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5">
              <span className="text-xs text-slate-500 flex items-center gap-1.5">
                <UserCheck className="h-3.5 w-3.5 text-slate-400" />
                Assigned Salesman
              </span>
              {customer.salesmanName && customer.salesmanId ? (
                <Link
                  href={`/salesmen/${customer.salesmanId}`}
                  className="font-semibold text-blue-600 hover:underline"
                >
                  {customer.salesmanName}
                </Link>
              ) : (
                <span className="text-slate-400">Unassigned</span>
              )}
            </div>

            <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 space-y-1">
              <span className="text-xs text-slate-500 block">Address</span>
              <p className="text-sm text-slate-800 whitespace-pre-wrap">
                {customer.address || (
                  <span className="text-slate-400 italic">
                    No address provided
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
                {customer.notes || (
                  <span className="text-slate-400 italic">No account notes</span>
                )}
              </p>
            </div>

            <div className="pt-1 text-xs text-slate-400 flex items-center justify-between">
              <span>Created: {formatDateTime(customer.createdAt)}</span>
              {financials.lastOrderDate && (
                <span>
                  Last Order: {formatDateTime(financials.lastOrderDate)}
                </span>
              )}
            </div>
          </div>
        </Card>

        {/* Right: Customer Order History / Previous Orders */}
        <Card className="lg:col-span-7 flex flex-col justify-between">
          <div>
            <CardHeader>
              <div>
                <CardTitle>Customer Order History</CardTitle>
                <CardDescription>
                  Previous orders, payment statuses &amp; historical territory
                  attribution
                </CardDescription>
              </div>
              <Link href={`/orders/new?customerId=${customer.id}`}>
                <Button
                  size="sm"
                  variant="outline"
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                >
                  Create Order
                </Button>
              </Link>
            </CardHeader>

            {orders.length === 0 ? (
              <EmptyState
                icon={ClipboardList}
                compact
                title="No previous orders yet"
                description={`Orders placed for ${customer.name} will be recorded here with invoice totals, payment statuses, and preserved historical salesman/city details.`}
              />
            ) : (
              <div className="space-y-2.5">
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
                      className="flex flex-col gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/50 p-4 sm:flex-row sm:items-center sm:justify-between hover:bg-slate-50 transition-colors"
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
                          <Badge variant={payMeta.variant}>
                            {payMeta.label}
                          </Badge>
                        </div>
                        <p className="text-xs text-slate-500">
                          {ord.salesmanName
                            ? `Salesman: ${ord.salesmanName}`
                            : "Direct Order"}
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
          </div>
        </Card>
      </div>

      <CustomerFormModal
        isOpen={isEditOpen}
        onClose={() => setIsEditOpen(false)}
        editingCustomer={customer}
        cities={cities}
        salesmen={salesmen}
        onCityCreated={(newCity) => setCities((prev) => [...prev, newCity])}
        onSaved={() => void refreshDetails()}
      />

      <CustomerReassignModal
        isOpen={isReassignOpen}
        onClose={() => setIsReassignOpen(false)}
        customer={customer}
        cities={cities}
        salesmen={salesmen}
        onSaved={() => void refreshDetails()}
      />
    </div>
  );
}
