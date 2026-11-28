"use client";

import React, { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRightLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  DollarSign,
  Eye,
  FilterX,
  MapPin,
  Pencil,
  Phone,
  Plus,
  ShoppingBag,
  Store,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react";
import { APP_CONFIG } from "@/config/app.config";
import type { CityWithStats } from "@/services/city.service";
import type {
  CustomerDTO,
  CustomerListResponse,
  CustomerSearchField,
  CustomerSortOption,
} from "@/services/customer.service";
import type { ApiResponse } from "@/lib/errors";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Select } from "@/components/forms";
import { SearchInput } from "@/components/search";
import { useToast } from "@/providers/toast-provider";
import { useConfirm } from "@/providers/confirm-provider";
import {
  formatCurrency,
  formatNumber,
  getErrorMessage,
} from "@/lib/utils";
import {
  CustomerFormModal,
  type SalesmanOptionItem,
} from "./customer-form-modal";
import { CustomerReassignModal } from "./customer-reassign-modal";

export interface CustomersViewProps {
  initialCustomers: CustomerListResponse;
  initialCities: CityWithStats[];
  initialSalesmen: SalesmanOptionItem[];
  initialCityFilter?: string;
  initialSalesmanFilter?: string;
}

export function CustomersView({
  initialCustomers,
  initialCities,
  initialSalesmen,
  initialCityFilter = "all",
  initialSalesmanFilter = "all",
}: CustomersViewProps) {
  const toast = useToast();
  const { confirm } = useConfirm();

  const [data, setData] = useState<CustomerListResponse>(initialCustomers);
  const [cities, setCities] = useState<CityWithStats[]>(initialCities);
  const [salesmen, setSalesmen] =
    useState<SalesmanOptionItem[]>(initialSalesmen);

  const [search, setSearch] = useState("");
  const [searchField, setSearchField] = useState<CustomerSearchField>("all");
  const [cityFilter, setCityFilter] = useState<string>(
    initialCityFilter || "all"
  );
  const [salesmanFilter, setSalesmanFilter] = useState<string>(
    initialSalesmanFilter || "all"
  );
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "active" | "inactive"
  >("all");
  const [sortBy, setSortBy] = useState<CustomerSortOption>("newest");
  const [page, setPage] = useState<number>(initialCustomers.page || 1);

  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerDTO | null>(
    null
  );
  const [reassigningCustomer, setReassigningCustomer] =
    useState<CustomerDTO | null>(null);

  const fetchCustomers = useCallback(
    async (
      overrides?: Partial<{
        search: string;
        searchField: CustomerSearchField;
        cityId: string;
        salesmanId: string;
        customerType: string;
        status: "all" | "active" | "inactive";
        sortBy: CustomerSortOption;
        page: number;
      }>
    ) => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const qSearch =
          overrides?.search !== undefined ? overrides.search : search;
        const qField = overrides?.searchField ?? searchField;
        const qCity = overrides?.cityId ?? cityFilter;
        const qSalesman = overrides?.salesmanId ?? salesmanFilter;
        const qType = overrides?.customerType ?? typeFilter;
        const qStatus = overrides?.status ?? statusFilter;
        const qSort = overrides?.sortBy ?? sortBy;
        const qPage = overrides?.page ?? page;

        const url = new URL("/api/customers", window.location.origin);
        if (qSearch.trim()) url.searchParams.set("search", qSearch.trim());
        if (qField !== "all") url.searchParams.set("searchField", qField);
        if (qCity !== "all") url.searchParams.set("cityId", qCity);
        if (qSalesman !== "all") url.searchParams.set("salesmanId", qSalesman);
        if (qType !== "all") url.searchParams.set("customerType", qType);
        if (qStatus !== "all") url.searchParams.set("status", qStatus);
        if (qSort !== "newest") url.searchParams.set("sortBy", qSort);
        url.searchParams.set("page", String(qPage));
        url.searchParams.set("pageSize", "20");

        const response = await fetch(url.toString(), { cache: "no-store" });
        const payload =
          (await response.json()) as ApiResponse<CustomerListResponse>;
        if (!response.ok || !payload.success || !payload.data) {
          throw new Error(
            payload.error?.message ?? "Failed to load customers."
          );
        }
        setData(payload.data);
      } catch (err) {
        setLoadError(getErrorMessage(err, "Unable to fetch customers."));
      } finally {
        setIsLoading(false);
      }
    },
    [
      search,
      searchField,
      cityFilter,
      salesmanFilter,
      typeFilter,
      statusFilter,
      sortBy,
      page,
    ]
  );

  const refreshLookups = useCallback(async () => {
    try {
      const [cityRes, repRes] = await Promise.all([
        fetch("/api/cities", { cache: "no-store" }),
        fetch("/api/salesmen?mode=options", { cache: "no-store" }),
      ]);
      const cityPayload = (await cityRes.json()) as ApiResponse<{
        items: CityWithStats[];
      }>;
      const repPayload = (await repRes.json()) as ApiResponse<{
        items: SalesmanOptionItem[];
      }>;

      if (cityRes.ok && cityPayload.success && cityPayload.data) {
        setCities(cityPayload.data.items);
      }
      if (repRes.ok && repPayload.success && repPayload.data) {
        setSalesmen(repPayload.data.items);
      }
    } catch {
      // Non-critical lookup refresh
    }
  }, []);

  const hasActiveFilters = useMemo(
    () =>
      Boolean(search.trim()) ||
      searchField !== "all" ||
      cityFilter !== "all" ||
      salesmanFilter !== "all" ||
      typeFilter !== "all" ||
      statusFilter !== "all" ||
      sortBy !== "newest",
    [
      search,
      searchField,
      cityFilter,
      salesmanFilter,
      typeFilter,
      statusFilter,
      sortBy,
    ]
  );

  const handleResetFilters = () => {
    setSearch("");
    setSearchField("all");
    setCityFilter("all");
    setSalesmanFilter("all");
    setTypeFilter("all");
    setStatusFilter("all");
    setSortBy("newest");
    setPage(1);
    void fetchCustomers({
      search: "",
      searchField: "all",
      cityId: "all",
      salesmanId: "all",
      customerType: "all",
      status: "all",
      sortBy: "newest",
      page: 1,
    });
  };

  const handleDeleteCustomer = async (cust: CustomerDTO) => {
    const approved = await confirm({
      title: `Delete "${cust.name}"?`,
      description: `Customer "${cust.name}" (${cust.code}) will be permanently removed if no orders are linked.`,
      confirmLabel: "Delete Customer",
      cancelLabel: "Cancel",
      tone: "danger",
    });

    if (!approved) return;

    try {
      const res = await fetch(`/api/customers/${cust.id}`, {
        method: "DELETE",
      });
      const payload = (await res.json()) as ApiResponse<{ deletedId: number }>;
      if (!res.ok || !payload.success) {
        throw new Error(payload.error?.message ?? "Unable to delete customer.");
      }

      toast.success(
        "Customer Deleted",
        `"${cust.name}" (${cust.code}) has been removed.`
      );
      await fetchCustomers();
      await refreshLookups();
    } catch (err) {
      toast.error(
        "Delete Prevented",
        getErrorMessage(err, "Unable to delete customer.")
      );
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customer Management"
        description="Manage customer accounts, shop details, territories, salesman assignments, balances, and purchase history."
        badge={{ label: "Directory Active", variant: "primary" }}
        actions={
          <>
            <Link href="/cities">
              <Button
                variant="outline"
                size="sm"
                leftIcon={<MapPin className="h-4 w-4" />}
              >
                Cities ({cities.length})
              </Button>
            </Link>
            <Link href="/salesmen">
              <Button
                variant="outline"
                size="sm"
                leftIcon={<UserCheck className="h-4 w-4" />}
              >
                Salesmen ({salesmen.length})
              </Button>
            </Link>
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={() => {
                setEditingCustomer(null);
                setIsFormOpen(true);
              }}
            >
              Add Customer
            </Button>
          </>
        }
      />

      {/* KPI Summary Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Customers"
          value={formatNumber(data.summary.totalCustomers)}
          subtitle="Registered customer profiles"
          icon={Users}
          tone="navy"
          isLoading={isLoading}
        />
        <StatCard
          title="Active Customers"
          value={formatNumber(data.summary.activeCustomers)}
          subtitle="Eligible for sales orders"
          icon={CheckCircle2}
          tone="emerald"
          isLoading={isLoading}
        />
        <StatCard
          title="Total Purchases"
          value={formatCurrency(data.summary.totalCustomerPurchases)}
          subtitle="Cumulative customer order volume"
          icon={ShoppingBag}
          tone="blue"
          isLoading={isLoading}
        />
        <StatCard
          title="Outstanding Balance"
          value={formatCurrency(data.summary.totalOutstandingBalance)}
          subtitle="Total receivables balance"
          icon={DollarSign}
          tone="amber"
          isLoading={isLoading}
        />
      </div>

      {/* Search & Multi-Filter Control Card */}
      <Card className="p-4 sm:p-5 space-y-3.5">
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <SearchInput
              value={search}
              onChange={setSearch}
              onDebouncedChange={(val) => {
                setPage(1);
                void fetchCustomers({ search: val, page: 1 });
              }}
              isLoading={isLoading}
              placeholder={
                searchField === "name"
                  ? "Search by Customer Name..."
                  : searchField === "shopName"
                  ? "Search by Shop Name..."
                  : searchField === "phone"
                  ? "Search by Phone Number..."
                  : "Search by Name, Shop Name, or Phone..."
              }
            />
          </div>

          <div className="lg:col-span-3">
            <Select
              aria-label="Customer search field"
              value={searchField}
              onChange={(e) => {
                const next = e.target.value as CustomerSearchField;
                setSearchField(next);
                setPage(1);
                void fetchCustomers({ searchField: next, page: 1 });
              }}
              options={[
                { value: "all", label: "Search: Name, Shop & Phone" },
                { value: "name", label: "Search: Customer Name Only" },
                { value: "shopName", label: "Search: Shop Name Only" },
                { value: "phone", label: "Search: Phone Number Only" },
              ]}
            />
          </div>

          <div className="lg:col-span-2">
            <Select
              aria-label="Filter customers by city"
              value={cityFilter}
              onChange={(e) => {
                const next = e.target.value;
                setCityFilter(next);
                setPage(1);
                void fetchCustomers({ cityId: next, page: 1 });
              }}
              options={[
                { value: "all", label: "All Cities" },
                { value: "unassigned", label: "Unassigned City" },
                ...cities.map((c) => ({
                  value: String(c.id),
                  label: `${c.name} (${c.customerCount})`,
                })),
              ]}
            />
          </div>

          <div className="lg:col-span-2">
            <Select
              aria-label="Filter customers by salesman"
              value={salesmanFilter}
              onChange={(e) => {
                const next = e.target.value;
                setSalesmanFilter(next);
                setPage(1);
                void fetchCustomers({ salesmanId: next, page: 1 });
              }}
              options={[
                { value: "all", label: "All Salesmen" },
                { value: "unassigned", label: "Unassigned Salesman" },
                ...salesmen.map((s) => ({
                  value: String(s.id),
                  label: `${s.name} (${s.code})`,
                })),
              ]}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-12 items-center">
          <div className="lg:col-span-3">
            <Select
              aria-label="Filter by customer type"
              value={typeFilter}
              onChange={(e) => {
                const next = e.target.value;
                setTypeFilter(next);
                setPage(1);
                void fetchCustomers({ customerType: next, page: 1 });
              }}
              options={[
                { value: "all", label: "Type: All Customer Types" },
                ...APP_CONFIG.customers.standardTypes.map((t) => ({
                  value: t,
                  label: `Type: ${t}`,
                })),
              ]}
            />
          </div>

          <div className="lg:col-span-3">
            <Select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => {
                const next = e.target.value as "all" | "active" | "inactive";
                setStatusFilter(next);
                setPage(1);
                void fetchCustomers({ status: next, page: 1 });
              }}
              options={[
                { value: "all", label: "Status: All" },
                { value: "active", label: "Status: Active Only" },
                { value: "inactive", label: "Status: Inactive Only" },
              ]}
            />
          </div>

          <div className="lg:col-span-3">
            <Select
              aria-label="Sort customers"
              value={sortBy}
              onChange={(e) => {
                const next = e.target.value as CustomerSortOption;
                setSortBy(next);
                setPage(1);
                void fetchCustomers({ sortBy: next, page: 1 });
              }}
              options={[
                { value: "newest", label: "Sort: Newest Added" },
                { value: "name_asc", label: "Sort: Name (A–Z)" },
                { value: "name_desc", label: "Sort: Name (Z–A)" },
                { value: "balance_desc", label: "Sort: Highest Balance" },
                { value: "purchases_desc", label: "Sort: Highest Purchases" },
              ]}
            />
          </div>

          <div className="lg:col-span-3 flex items-center justify-between lg:justify-end gap-2">
            <span className="text-xs font-medium text-slate-500">
              {formatNumber(data.total)} customer{data.total === 1 ? "" : "s"}
            </span>
            {hasActiveFilters && (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleResetFilters}
                leftIcon={<FilterX className="h-3.5 w-3.5" />}
              >
                Reset
              </Button>
            )}
          </div>
        </div>
      </Card>

      {loadError ? (
        <ErrorState
          title="Unable to load customers"
          message={loadError}
          onRetry={() => void fetchCustomers()}
        />
      ) : data.items.length === 0 ? (
        <Card>
          <EmptyState
            icon={Users}
            title={
              hasActiveFilters
                ? "No customers match your filters"
                : "No customers added yet"
            }
            description={
              hasActiveFilters
                ? "Try clearing your search query, city filter, or salesman filter."
                : "Add your first customer with shop details, city territory, optional salesman, and opening balance."
            }
            action={
              hasActiveFilters ? (
                <Button variant="outline" onClick={handleResetFilters}>
                  Clear All Filters
                </Button>
              ) : (
                <Button
                  variant="primary"
                  leftIcon={<Plus className="h-4 w-4" />}
                  onClick={() => {
                    setEditingCustomer(null);
                    setIsFormOpen(true);
                  }}
                >
                  Add First Customer
                </Button>
              )
            }
          />
        </Card>
      ) : (
        <>
          {/* Desktop Table */}
          <Card noPadding className="hidden lg:block overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3.5 pl-6 pr-4">Customer &amp; Shop</th>
                    <th className="px-4 py-3.5">Type</th>
                    <th className="px-4 py-3.5">City &amp; Salesman</th>
                    <th className="px-4 py-3.5">Purchases</th>
                    <th className="px-4 py-3.5">Balance</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="py-3.5 pl-4 pr-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {data.items.map((cust) => (
                    <tr
                      key={cust.id}
                      className="group hover:bg-blue-50/30 transition-colors"
                    >
                      <td className="py-4 pl-6 pr-4">
                        <div className="flex items-center gap-3.5">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 border border-blue-100 font-bold text-sm">
                            {cust.name.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <Link
                              href={`/customers/${cust.id}`}
                              className="font-semibold text-slate-900 hover:text-blue-600 transition-colors block truncate"
                            >
                              {cust.name}
                            </Link>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-500">
                              {cust.shopName && (
                                <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                                  <Store className="h-3 w-3 text-slate-400" />
                                  {cust.shopName}
                                </span>
                              )}
                              {cust.phone && (
                                <span className="inline-flex items-center gap-1">
                                  <Phone className="h-3 w-3 text-slate-400" />
                                  {cust.phone}
                                </span>
                              )}
                              <span className="font-mono text-slate-400">
                                {cust.code}
                              </span>
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-4">
                        <Badge variant="primary">{cust.customerType}</Badge>
                      </td>

                      <td className="px-4 py-4">
                        <div className="flex items-center gap-1.5">
                          <div className="space-y-0.5 text-xs">
                            <div className="flex items-center gap-1 text-slate-800 font-medium">
                              <MapPin className="h-3 w-3 text-blue-600 shrink-0" />
                              {cust.cityName && cust.cityId ? (
                                <Link
                                  href={`/cities/${cust.cityId}`}
                                  className="hover:text-blue-600"
                                >
                                  {cust.cityName}
                                </Link>
                              ) : (
                                <span className="text-slate-400">
                                  Unassigned City
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1 text-slate-500">
                              <UserCheck className="h-3 w-3 text-slate-400 shrink-0" />
                              {cust.salesmanName && cust.salesmanId ? (
                                <Link
                                  href={`/salesmen/${cust.salesmanId}`}
                                  className="hover:text-blue-600"
                                >
                                  {cust.salesmanName}
                                </Link>
                              ) : (
                                <span className="text-slate-400">
                                  No Salesman
                                </span>
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => setReassigningCustomer(cust)}
                            title="Change City & Salesman"
                            aria-label={`Change city and salesman for ${cust.name}`}
                            className="ml-1 flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-blue-50 hover:text-blue-600 transition-colors cursor-pointer"
                          >
                            <ArrowRightLeft className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>

                      <td className="px-4 py-4">
                        <span className="font-semibold text-slate-900 tabular-nums block">
                          {formatCurrency(cust.totalPurchases)}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {formatNumber(cust.totalOrders)} order
                          {cust.totalOrders === 1 ? "" : "s"}
                        </span>
                      </td>

                      <td className="px-4 py-4">
                        <span
                          className={
                            cust.outstandingBalance > 0
                              ? "font-bold text-amber-700 tabular-nums"
                              : "font-semibold text-slate-700 tabular-nums"
                          }
                        >
                          {formatCurrency(cust.outstandingBalance)}
                        </span>
                      </td>

                      <td className="px-4 py-4">
                        <Badge
                          variant={cust.isActive ? "success" : "outline"}
                          dot
                        >
                          {cust.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </td>

                      <td className="py-4 pl-4 pr-6 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <Link href={`/customers/${cust.id}`}>
                            <Button
                              size="sm"
                              variant="ghost"
                              title="View Customer Details"
                              aria-label={`View ${cust.name} details`}
                            >
                              <Eye className="h-4 w-4 text-slate-600" />
                            </Button>
                          </Link>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setEditingCustomer(cust);
                              setIsFormOpen(true);
                            }}
                            leftIcon={<Pencil className="h-3.5 w-3.5" />}
                          >
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => void handleDeleteCustomer(cust)}
                            aria-label={`Delete ${cust.name}`}
                            className="text-red-600 hover:bg-red-50 hover:text-red-700"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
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
            {data.items.map((cust) => (
              <Card
                key={cust.id}
                className="p-4 flex flex-col justify-between space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link
                        href={`/customers/${cust.id}`}
                        className="text-base font-bold text-slate-900 hover:text-blue-600 block truncate"
                      >
                        {cust.name}
                      </Link>
                      {cust.shopName && (
                        <p className="mt-0.5 text-xs font-medium text-slate-700 flex items-center gap-1 truncate">
                          <Store className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                          {cust.shopName}
                        </p>
                      )}
                      {cust.phone && (
                        <p className="mt-0.5 text-xs text-slate-500 flex items-center gap-1">
                          <Phone className="h-3 w-3 text-slate-400 shrink-0" />
                          {cust.phone}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <Badge
                        variant={cust.isActive ? "success" : "outline"}
                        dot
                      >
                        {cust.isActive ? "Active" : "Inactive"}
                      </Badge>
                      <Badge variant="primary">{cust.customerType}</Badge>
                    </div>
                  </div>

                  {/* Quick Territory & Salesman Pill */}
                  <button
                    type="button"
                    onClick={() => setReassigningCustomer(cust)}
                    className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 text-left text-xs cursor-pointer hover:border-blue-300"
                  >
                    <div className="min-w-0 truncate">
                      <span className="font-semibold text-slate-800">
                        {cust.cityName || "Unassigned City"}
                      </span>
                      <span className="mx-1.5 text-slate-300">•</span>
                      <span className="text-slate-600">
                        {cust.salesmanName || "No Salesman"}
                      </span>
                    </div>
                    <ArrowRightLeft className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                  </button>

                  {/* Financial Summary Strip */}
                  <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-100 bg-slate-50/80 p-2.5 text-center">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Total Purchases
                      </p>
                      <p className="mt-0.5 text-xs font-bold text-slate-900 tabular-nums">
                        {formatCurrency(cust.totalPurchases)}
                      </p>
                    </div>
                    <div className="border-l border-slate-200/70">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-600">
                        Outstanding
                      </p>
                      <p className="mt-0.5 text-xs font-bold text-amber-700 tabular-nums">
                        {formatCurrency(cust.outstandingBalance)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <Link href={`/customers/${cust.id}`} className="flex-1">
                    <Button
                      size="sm"
                      variant="outline"
                      fullWidth
                      leftIcon={<Eye className="h-3.5 w-3.5" />}
                    >
                      Details
                    </Button>
                  </Link>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setEditingCustomer(cust);
                      setIsFormOpen(true);
                    }}
                    leftIcon={<Pencil className="h-3.5 w-3.5" />}
                    className="flex-1"
                  >
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => void handleDeleteCustomer(cust)}
                    aria-label={`Delete ${cust.name}`}
                    className="text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </Card>
            ))}
          </div>

          {data.totalPages > 1 && (
            <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs sm:text-sm text-slate-600">
                Page <strong>{data.page}</strong> of{" "}
                <strong>{data.totalPages}</strong> ({formatNumber(data.total)}{" "}
                customers)
              </p>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={data.page <= 1 || isLoading}
                  onClick={() => {
                    const prev = Math.max(1, data.page - 1);
                    setPage(prev);
                    void fetchCustomers({ page: prev });
                  }}
                  leftIcon={<ChevronLeft className="h-4 w-4" />}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={data.page >= data.totalPages || isLoading}
                  onClick={() => {
                    const next = data.page + 1;
                    setPage(next);
                    void fetchCustomers({ page: next });
                  }}
                  rightIcon={<ChevronRight className="h-4 w-4" />}
                >
                  Next
                </Button>
              </div>
            </Card>
          )}
        </>
      )}

      <CustomerFormModal
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        editingCustomer={editingCustomer}
        cities={cities}
        salesmen={salesmen}
        defaultCityId={
          cityFilter !== "all" && cityFilter !== "unassigned"
            ? Number(cityFilter)
            : null
        }
        defaultSalesmanId={
          salesmanFilter !== "all" && salesmanFilter !== "unassigned"
            ? Number(salesmanFilter)
            : null
        }
        onCityCreated={() => void refreshLookups()}
        onSaved={() => {
          void fetchCustomers();
          void refreshLookups();
        }}
      />

      <CustomerReassignModal
        isOpen={Boolean(reassigningCustomer)}
        onClose={() => setReassigningCustomer(null)}
        customer={reassigningCustomer}
        cities={cities}
        salesmen={salesmen}
        onSaved={() => {
          void fetchCustomers();
          void refreshLookups();
        }}
      />
    </div>
  );
}
