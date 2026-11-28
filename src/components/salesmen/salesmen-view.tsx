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
  ShieldCheck,
  Smartphone,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react";
import type { CityWithStats } from "@/services/city.service";
import type {
  SalesmanDTO,
  SalesmanListResponse,
} from "@/services/salesman.service";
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
import { SalesmanFormModal } from "./salesman-form-modal";
import { SalesmanCityModal } from "./salesman-city-modal";
import { SalesmanPolicyModal } from "./salesman-policy-modal";

export interface SalesmenViewProps {
  initialSalesmen: SalesmanListResponse;
  initialCities: CityWithStats[];
  initialCityFilter?: string;
}

export function SalesmenView({
  initialSalesmen,
  initialCities,
  initialCityFilter = "all",
}: SalesmenViewProps) {
  const toast = useToast();
  const { confirm } = useConfirm();

  const [data, setData] = useState<SalesmanListResponse>(initialSalesmen);
  const [cities, setCities] = useState<CityWithStats[]>(initialCities);

  const [search, setSearch] = useState("");
  const [cityFilter, setCityFilter] = useState<string>(
    initialCityFilter || "all"
  );
  const [statusFilter, setStatusFilter] = useState<
    "all" | "active" | "inactive"
  >("all");
  const [page, setPage] = useState<number>(initialSalesmen.page || 1);

  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingSalesman, setEditingSalesman] = useState<SalesmanDTO | null>(
    null
  );
  const [cityReassignSalesman, setCityReassignSalesman] =
    useState<SalesmanDTO | null>(null);
  const [isPolicyOpen, setIsPolicyOpen] = useState(false);

  const fetchSalesmen = useCallback(
    async (
      overrides?: Partial<{
        search: string;
        cityId: string;
        status: "all" | "active" | "inactive";
        page: number;
      }>
    ) => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const qSearch =
          overrides?.search !== undefined ? overrides.search : search;
        const qCity = overrides?.cityId ?? cityFilter;
        const qStatus = overrides?.status ?? statusFilter;
        const qPage = overrides?.page ?? page;

        const url = new URL("/api/salesmen", window.location.origin);
        if (qSearch.trim()) url.searchParams.set("search", qSearch.trim());
        if (qCity !== "all") url.searchParams.set("cityId", qCity);
        if (qStatus !== "all") url.searchParams.set("status", qStatus);
        url.searchParams.set("page", String(qPage));
        url.searchParams.set("pageSize", "20");

        const response = await fetch(url.toString(), { cache: "no-store" });
        const payload =
          (await response.json()) as ApiResponse<SalesmanListResponse>;
        if (!response.ok || !payload.success || !payload.data) {
          throw new Error(payload.error?.message ?? "Failed to load salesmen.");
        }
        setData(payload.data);
      } catch (err) {
        setLoadError(getErrorMessage(err, "Unable to fetch salesmen."));
      } finally {
        setIsLoading(false);
      }
    },
    [search, cityFilter, statusFilter, page]
  );

  const refreshCities = useCallback(async () => {
    try {
      const res = await fetch("/api/cities", { cache: "no-store" });
      const payload = (await res.json()) as ApiResponse<{
        items: CityWithStats[];
      }>;
      if (res.ok && payload.success && payload.data) {
        setCities(payload.data.items);
      }
    } catch {
      // Background city refresh
    }
  }, []);

  const hasActiveFilters = useMemo(
    () =>
      Boolean(search.trim()) ||
      cityFilter !== "all" ||
      statusFilter !== "all",
    [search, cityFilter, statusFilter]
  );

  const handleResetFilters = () => {
    setSearch("");
    setCityFilter("all");
    setStatusFilter("all");
    setPage(1);
    void fetchSalesmen({
      search: "",
      cityId: "all",
      status: "all",
      page: 1,
    });
  };

  const handleDeleteSalesman = async (rep: SalesmanDTO) => {
    const approved = await confirm({
      title: `Delete "${rep.name}"?`,
      description:
        rep.assignedCustomersCount > 0
          ? `"${rep.name}" (${rep.code}) will be deleted and ${rep.assignedCustomersCount} customer(s) will be set to Unassigned Salesman.`
          : `"${rep.name}" (${rep.code}) will be permanently removed.`,
      confirmLabel: "Delete Salesman",
      cancelLabel: "Cancel",
      tone: "danger",
    });

    if (!approved) return;

    try {
      const res = await fetch(`/api/salesmen/${rep.id}`, { method: "DELETE" });
      const payload = (await res.json()) as ApiResponse<{ deletedId: number }>;
      if (!res.ok || !payload.success) {
        throw new Error(payload.error?.message ?? "Unable to delete salesman.");
      }

      toast.success(
        "Salesman Deleted",
        `"${rep.name}" (${rep.code}) has been removed.`
      );
      await fetchSalesmen();
      await refreshCities();
    } catch (err) {
      toast.error(
        "Delete Prevented",
        getErrorMessage(err, "Unable to delete salesman.")
      );
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Salesman Management"
        description="Manage field sales representatives, reassign city territories, and monitor orders, pending queues, and sales performance."
        badge={{ label: "Sales Team Active", variant: "primary" }}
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
            <Link href="/customers">
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Users className="h-4 w-4" />}
              >
                Customers
              </Button>
            </Link>
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={() => {
                setEditingSalesman(null);
                setIsFormOpen(true);
              }}
            >
              Add Salesman
            </Button>
          </>
        }
      />

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Salesmen"
          value={formatNumber(data.summary.totalSalesmen)}
          subtitle="Registered field representatives"
          icon={UserCheck}
          tone="navy"
          isLoading={isLoading}
        />
        <StatCard
          title="Active Salesmen"
          value={formatNumber(data.summary.activeSalesmen)}
          subtitle="Active in field operations"
          icon={CheckCircle2}
          tone="emerald"
          isLoading={isLoading}
        />
        <StatCard
          title="Covered Cities"
          value={formatNumber(data.summary.coveredCitiesCount)}
          subtitle="Cities with assigned salesmen"
          icon={MapPin}
          tone="sky"
          href="/cities"
          isLoading={isLoading}
        />
        <StatCard
          title="Team Sales Volume"
          value={formatCurrency(data.summary.totalSalesVolume)}
          subtitle="Total attributed sales"
          icon={DollarSign}
          tone="blue"
          isLoading={isLoading}
        />
      </div>

      {/* Search & Filters */}
      <Card className="p-4 sm:p-5">
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-12 items-center">
          <div className="lg:col-span-5">
            <SearchInput
              value={search}
              onChange={setSearch}
              onDebouncedChange={(val) => {
                setPage(1);
                void fetchSalesmen({ search: val, page: 1 });
              }}
              isLoading={isLoading}
              placeholder="Search salesman by name, phone, code, or city..."
            />
          </div>

          <div className="lg:col-span-3">
            <Select
              aria-label="Filter salesmen by assigned city"
              value={cityFilter}
              onChange={(e) => {
                const next = e.target.value;
                setCityFilter(next);
                setPage(1);
                void fetchSalesmen({ cityId: next, page: 1 });
              }}
              options={[
                { value: "all", label: "All Cities" },
                { value: "unassigned", label: "Unassigned City" },
                ...cities.map((c) => ({
                  value: String(c.id),
                  label: `${c.name} (${c.salesmanCount})`,
                })),
              ]}
            />
          </div>

          <div className="lg:col-span-2">
            <Select
              aria-label="Filter salesmen by status"
              value={statusFilter}
              onChange={(e) => {
                const next = e.target.value as "all" | "active" | "inactive";
                setStatusFilter(next);
                setPage(1);
                void fetchSalesmen({ status: next, page: 1 });
              }}
              options={[
                { value: "all", label: "Status: All" },
                { value: "active", label: "Active Only" },
                { value: "inactive", label: "Inactive Only" },
              ]}
            />
          </div>

          <div className="lg:col-span-2 flex items-center justify-between lg:justify-end gap-2">
            <span className="text-xs font-medium text-slate-500">
              {formatNumber(data.total)} rep{data.total === 1 ? "" : "s"}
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
          title="Unable to load salesmen"
          message={loadError}
          onRetry={() => void fetchSalesmen()}
        />
      ) : data.items.length === 0 ? (
        <Card>
          <EmptyState
            icon={UserCheck}
            title={
              hasActiveFilters
                ? "No salesmen match your filters"
                : "No salesmen added yet"
            }
            description={
              hasActiveFilters
                ? "Try clearing your search query or territory filter."
                : "Add your first salesman to assign customer territories and track order performance."
            }
            action={
              hasActiveFilters ? (
                <Button variant="outline" onClick={handleResetFilters}>
                  Clear Filters
                </Button>
              ) : (
                <Button
                  variant="primary"
                  leftIcon={<Plus className="h-4 w-4" />}
                  onClick={() => {
                    setEditingSalesman(null);
                    setIsFormOpen(true);
                  }}
                >
                  Add First Salesman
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
                    <th className="py-3.5 pl-6 pr-4">Salesman</th>
                    <th className="px-4 py-3.5">Assigned City</th>
                    <th className="px-4 py-3.5">Customers</th>
                    <th className="px-4 py-3.5">Orders</th>
                    <th className="px-4 py-3.5">Pending</th>
                    <th className="px-4 py-3.5">Total Sales</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="py-3.5 pl-4 pr-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {data.items.map((rep) => (
                    <tr
                      key={rep.id}
                      className="group hover:bg-blue-50/30 transition-colors"
                    >
                      <td className="py-4 pl-6 pr-4">
                        <div className="flex items-center gap-3.5">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0F172A] text-white font-bold text-sm">
                            {rep.name.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <Link
                              href={`/salesmen/${rep.id}`}
                              className="font-semibold text-slate-900 hover:text-blue-600 transition-colors block truncate"
                            >
                              {rep.name}
                            </Link>
                            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                              <span className="font-mono text-slate-600">
                                {rep.code}
                              </span>
                              {rep.phone && (
                                <span className="inline-flex items-center gap-1">
                                  <Phone className="h-3 w-3" />
                                  {rep.phone}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-4">
                        <div className="inline-flex items-center gap-1.5">
                          {rep.cityName && rep.cityId ? (
                            <Link href={`/cities/${rep.cityId}`}>
                              <Badge variant="primary">
                                <MapPin className="h-3 w-3 mr-1" />
                                {rep.cityName}
                              </Badge>
                            </Link>
                          ) : (
                            <Badge variant="default">Unassigned</Badge>
                          )}
                          <button
                            type="button"
                            onClick={() => setCityReassignSalesman(rep)}
                            title="Change Assigned City"
                            aria-label={`Change assigned city for ${rep.name}`}
                            className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-blue-50 hover:text-blue-600 transition-colors cursor-pointer"
                          >
                            <ArrowRightLeft className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>

                      <td className="px-4 py-4">
                        <Link
                          href={`/customers?salesmanId=${rep.id}`}
                          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          <Users className="h-3 w-3" />
                          <span>{formatNumber(rep.assignedCustomersCount)}</span>
                        </Link>
                      </td>

                      <td className="px-4 py-4 font-semibold text-slate-900 tabular-nums">
                        {formatNumber(rep.totalOrders)}
                      </td>

                      <td className="px-4 py-4">
                        {rep.pendingOrders > 0 ? (
                          <Badge variant="warning" dot>
                            {formatNumber(rep.pendingOrders)}
                          </Badge>
                        ) : (
                          <span className="text-xs text-slate-400">0</span>
                        )}
                      </td>

                      <td className="px-4 py-4 font-bold text-blue-700 tabular-nums whitespace-nowrap">
                        {formatCurrency(rep.totalSales)}
                      </td>

                      <td className="px-4 py-4">
                        <Badge variant={rep.isActive ? "success" : "outline"} dot>
                          {rep.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </td>

                      <td className="py-4 pl-4 pr-6 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <Link href={`/salesmen/${rep.id}`}>
                            <Button
                              size="sm"
                              variant="ghost"
                              title="View Performance & Details"
                              aria-label={`View ${rep.name} details`}
                            >
                              <Eye className="h-4 w-4 text-slate-600" />
                            </Button>
                          </Link>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setEditingSalesman(rep);
                              setIsFormOpen(true);
                            }}
                            leftIcon={<Pencil className="h-3.5 w-3.5" />}
                          >
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => void handleDeleteSalesman(rep)}
                            aria-label={`Delete ${rep.name}`}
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
            {data.items.map((rep) => (
              <Card
                key={rep.id}
                className="p-4 flex flex-col justify-between space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0F172A] text-white font-bold">
                        {rep.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <Link
                          href={`/salesmen/${rep.id}`}
                          className="text-base font-bold text-slate-900 hover:text-blue-600 truncate block"
                        >
                          {rep.name}
                        </Link>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono font-semibold text-slate-600">
                            {rep.code}
                          </span>
                          {rep.phone && <span>{rep.phone}</span>}
                        </div>
                      </div>
                    </div>

                    <Badge variant={rep.isActive ? "success" : "outline"} dot>
                      {rep.isActive ? "Active" : "Inactive"}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setCityReassignSalesman(rep)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50/75 px-3 py-1 text-xs font-semibold text-blue-700 cursor-pointer"
                    >
                      <MapPin className="h-3 w-3" />
                      <span>{rep.cityName || "Assign City"}</span>
                      <ArrowRightLeft className="h-3 w-3 ml-0.5 opacity-70" />
                    </button>

                    <Link
                      href={`/customers?salesmanId=${rep.id}`}
                      className="text-xs font-semibold text-slate-600 hover:text-blue-600"
                    >
                      {formatNumber(rep.assignedCustomersCount)} Customers
                    </Link>
                  </div>

                  {/* Mobile Performance Strip */}
                  <div className="grid grid-cols-3 gap-2 rounded-xl border border-slate-100 bg-slate-50/80 p-2.5 text-center">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Orders
                      </p>
                      <p className="mt-0.5 text-xs font-bold text-slate-900 tabular-nums">
                        {formatNumber(rep.totalOrders)}
                      </p>
                    </div>
                    <div className="border-x border-slate-200/70">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-600">
                        Pending
                      </p>
                      <p className="mt-0.5 text-xs font-bold text-amber-700 tabular-nums">
                        {formatNumber(rep.pendingOrders)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-blue-600">
                        Total Sales
                      </p>
                      <p className="mt-0.5 text-xs font-bold text-blue-700 tabular-nums">
                        {formatCurrency(rep.totalSales)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <Link href={`/salesmen/${rep.id}`} className="flex-1">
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
                      setEditingSalesman(rep);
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
                    onClick={() => void handleDeleteSalesman(rep)}
                    aria-label={`Delete ${rep.name}`}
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
                salesmen)
              </p>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={data.page <= 1 || isLoading}
                  onClick={() => {
                    const prev = Math.max(1, data.page - 1);
                    setPage(prev);
                    void fetchSalesmen({ page: prev });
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
                    void fetchSalesmen({ page: next });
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

      <SalesmanFormModal
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        editingSalesman={editingSalesman}
        cities={cities}
        defaultCityId={
          cityFilter !== "all" && cityFilter !== "unassigned"
            ? Number(cityFilter)
            : null
        }
        onCityCreated={() => void refreshCities()}
        onSaved={() => {
          void fetchSalesmen();
          void refreshCities();
        }}
      />

      <SalesmanCityModal
        isOpen={Boolean(cityReassignSalesman)}
        onClose={() => setCityReassignSalesman(null)}
        salesman={cityReassignSalesman}
        cities={cities}
        onSaved={() => {
          void fetchSalesmen();
          void refreshCities();
        }}
      />

      <SalesmanPolicyModal
        isOpen={isPolicyOpen}
        onClose={() => setIsPolicyOpen(false)}
      />
    </div>
  );
}
