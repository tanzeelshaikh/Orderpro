"use client";

import React, { useCallback, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ClipboardList,
  Eye,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react";
import type { CityListResult, CityWithStats } from "@/services/city.service";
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
import { CityFormModal } from "./city-form-modal";
import { CityDeleteModal } from "./city-delete-modal";

export interface CitiesViewProps {
  initialData: CityListResult;
}

export function CitiesView({ initialData }: CitiesViewProps) {
  const toast = useToast();
  const { confirm } = useConfirm();

  const [data, setData] = useState<CityListResult>(initialData);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "active" | "inactive"
  >("all");
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingCity, setEditingCity] = useState<CityWithStats | null>(null);
  const [protectedDeleteCity, setProtectedDeleteCity] =
    useState<CityWithStats | null>(null);

  const fetchCities = useCallback(
    async (
      overrides?: Partial<{
        search: string;
        status: "all" | "active" | "inactive";
      }>
    ) => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const qSearch =
          overrides?.search !== undefined ? overrides.search : searchQuery;
        const qStatus = overrides?.status ?? statusFilter;

        const url = new URL("/api/cities", window.location.origin);
        if (qSearch.trim()) url.searchParams.set("search", qSearch.trim());
        if (qStatus !== "all") url.searchParams.set("status", qStatus);

        const response = await fetch(url.toString(), { cache: "no-store" });
        const payload = (await response.json()) as ApiResponse<CityListResult>;
        if (!response.ok || !payload.success || !payload.data) {
          throw new Error(payload.error?.message ?? "Failed to load cities.");
        }
        setData(payload.data);
      } catch (err) {
        setLoadError(getErrorMessage(err, "Unable to fetch cities."));
      } finally {
        setIsLoading(false);
      }
    },
    [searchQuery, statusFilter]
  );

  const handleOpenAdd = () => {
    setEditingCity(null);
    setIsFormOpen(true);
  };

  const handleOpenEdit = (city: CityWithStats) => {
    setEditingCity(city);
    setIsFormOpen(true);
  };

  const handleDeleteRequest = async (city: CityWithStats) => {
    if (city.customerCount + city.salesmanCount > 0) {
      setProtectedDeleteCity(city);
      return;
    }

    const approved = await confirm({
      title: `Delete "${city.name}"?`,
      description:
        "This city currently has 0 assigned customers and 0 assigned salesmen and will be permanently removed.",
      confirmLabel: "Delete City",
      cancelLabel: "Cancel",
      tone: "danger",
    });

    if (!approved) return;

    try {
      const response = await fetch(`/api/cities/${city.id}`, {
        method: "DELETE",
      });
      const payload = (await response.json()) as ApiResponse<{
        deletedId: number;
      }>;

      if (!response.ok || !payload.success) {
        if (payload.error?.code === "CITY_HAS_RELATIONS") {
          await fetchCities();
          toast.warning("City Has Assigned Records", payload.error.message);
          return;
        }
        throw new Error(payload.error?.message ?? "Failed to delete city.");
      }

      toast.success("City Deleted", `"${city.name}" was removed.`);
      await fetchCities();
    } catch (err) {
      toast.error("Delete Failed", getErrorMessage(err, "Unable to delete city."));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="City Management"
        description="Define sales cities and territories, inspect city-wise customers, salesmen, and regional order activity."
        badge={{ label: "Territories Active", variant: "primary" }}
        actions={
          <>
            <Link href="/salesmen">
              <Button
                variant="outline"
                size="sm"
                leftIcon={<UserCheck className="h-4 w-4" />}
              >
                Salesmen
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
              onClick={handleOpenAdd}
            >
              Add City
            </Button>
          </>
        }
      />

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Cities"
          value={formatNumber(data.summary.totalCities)}
          subtitle="Registered territories"
          icon={MapPin}
          tone="navy"
          isLoading={isLoading}
        />
        <StatCard
          title="Active Cities"
          value={formatNumber(data.summary.activeCities)}
          subtitle="Enabled for assignments"
          icon={CheckCircle2}
          tone="emerald"
          isLoading={isLoading}
        />
        <StatCard
          title="City-Assigned Customers"
          value={formatNumber(data.summary.assignedCustomers)}
          subtitle="Customers mapped to cities"
          icon={Users}
          tone="blue"
          href="/customers"
          isLoading={isLoading}
        />
        <StatCard
          title="City-Assigned Salesmen"
          value={formatNumber(data.summary.assignedSalesmen)}
          subtitle="Field reps mapped to cities"
          icon={UserCheck}
          tone="sky"
          href="/salesmen"
          isLoading={isLoading}
        />
      </div>

      {/* Search & Filter Bar */}
      <Card className="p-4 sm:p-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 items-center">
          <div className="sm:col-span-6">
            <SearchInput
              value={searchQuery}
              onChange={setSearchQuery}
              onDebouncedChange={(val) => void fetchCities({ search: val })}
              isLoading={isLoading}
              placeholder="Search city name or description..."
            />
          </div>

          <div className="sm:col-span-3">
            <Select
              aria-label="Filter cities by status"
              value={statusFilter}
              onChange={(e) => {
                const next = e.target.value as "all" | "active" | "inactive";
                setStatusFilter(next);
                void fetchCities({ status: next });
              }}
              options={[
                { value: "all", label: "Status: All Cities" },
                { value: "active", label: "Status: Active Only" },
                { value: "inactive", label: "Status: Inactive Only" },
              ]}
            />
          </div>

          <div className="sm:col-span-3 flex items-center justify-between sm:justify-end gap-2.5">
            <span className="text-xs font-medium text-slate-500">
              {data.items.length} cit{data.items.length === 1 ? "y" : "ies"}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void fetchCities()}
              isLoading={isLoading}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Refresh
            </Button>
          </div>
        </div>
      </Card>

      {loadError ? (
        <ErrorState
          title="Failed to load cities"
          message={loadError}
          onRetry={() => void fetchCities()}
        />
      ) : data.items.length === 0 ? (
        <Card>
          <EmptyState
            icon={MapPin}
            title={
              searchQuery.trim() || statusFilter !== "all"
                ? "No matching cities found"
                : "No cities added yet"
            }
            description={
              searchQuery.trim() || statusFilter !== "all"
                ? "Try clearing your search or status filter, or create a new city."
                : "Add your first city territory to organize customers, salesmen, and regional sales orders."
            }
            action={
              <Button
                variant="primary"
                leftIcon={<Plus className="h-4 w-4" />}
                onClick={handleOpenAdd}
              >
                Add City
              </Button>
            }
            secondaryAction={
              searchQuery.trim() || statusFilter !== "all" ? (
                <Button
                  variant="outline"
                  onClick={() => {
                    setSearchQuery("");
                    setStatusFilter("all");
                    void fetchCities({ search: "", status: "all" });
                  }}
                >
                  Clear Filters
                </Button>
              ) : undefined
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
                  <tr className="border-b border-slate-200/80 bg-slate-50/80 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3.5 pl-6 pr-4">City</th>
                    <th className="px-4 py-3.5">Description</th>
                    <th className="px-4 py-3.5">Customers</th>
                    <th className="px-4 py-3.5">Salesmen</th>
                    <th className="px-4 py-3.5">Orders &amp; Sales</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="py-3.5 pl-4 pr-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {data.items.map((city) => (
                    <tr
                      key={city.id}
                      className="group hover:bg-blue-50/30 transition-colors"
                    >
                      <td className="py-4 pl-6 pr-4">
                        <Link
                          href={`/cities/${city.id}`}
                          className="flex items-center gap-3 group/link"
                        >
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 border border-blue-100 font-bold">
                            <MapPin className="h-5 w-5" />
                          </div>
                          <div>
                            <p className="font-semibold text-slate-900 group-hover/link:text-blue-600 transition-colors">
                              {city.name}
                            </p>
                            <p className="text-xs text-slate-400">
                              ID #{city.id}
                            </p>
                          </div>
                        </Link>
                      </td>

                      <td className="px-4 py-4 max-w-xs">
                        <p className="text-xs sm:text-sm text-slate-600 line-clamp-2">
                          {city.description || (
                            <span className="text-slate-400 italic">
                              No description
                            </span>
                          )}
                        </p>
                      </td>

                      <td className="px-4 py-4">
                        <Link
                          href={`/customers?cityId=${city.id}`}
                          className="inline-flex items-center gap-1.5 rounded-full border border-blue-200/80 bg-blue-50/70 px-3 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100 transition-colors"
                        >
                          <Users className="h-3.5 w-3.5" />
                          <span>{formatNumber(city.customerCount)}</span>
                        </Link>
                      </td>

                      <td className="px-4 py-4">
                        <Link
                          href={`/salesmen?cityId=${city.id}`}
                          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                          <span>{formatNumber(city.salesmanCount)}</span>
                        </Link>
                      </td>

                      <td className="px-4 py-4">
                        <Link
                          href={`/cities/${city.id}?tab=orders`}
                          className="block hover:text-blue-600 transition-colors"
                        >
                          <span className="font-semibold text-slate-900 tabular-nums">
                            {formatNumber(city.orderCount)} order
                            {city.orderCount === 1 ? "" : "s"}
                          </span>
                          <span className="block text-xs text-slate-500 tabular-nums">
                            {formatCurrency(city.totalSales)}
                          </span>
                        </Link>
                      </td>

                      <td className="px-4 py-4">
                        <Badge
                          variant={city.isActive ? "success" : "outline"}
                          dot
                        >
                          {city.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </td>

                      <td className="py-4 pl-4 pr-6 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Link href={`/cities/${city.id}`}>
                            <Button
                              size="sm"
                              variant="ghost"
                              title="View City Details"
                              aria-label={`View ${city.name} details`}
                            >
                              <Eye className="h-4 w-4 text-slate-600" />
                            </Button>
                          </Link>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleOpenEdit(city)}
                            leftIcon={<Pencil className="h-3.5 w-3.5" />}
                          >
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => void handleDeleteRequest(city)}
                            aria-label={`Delete ${city.name}`}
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
            {data.items.map((city) => (
              <Card
                key={city.id}
                className="p-4 flex flex-col justify-between space-y-3.5"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <Link
                      href={`/cities/${city.id}`}
                      className="flex items-center gap-3 min-w-0"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 border border-blue-100">
                        <MapPin className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-base font-bold text-slate-900 truncate">
                          {city.name}
                        </h3>
                        <p className="text-xs text-slate-400">
                          Territory #{city.id}
                        </p>
                      </div>
                    </Link>
                    <Badge
                      variant={city.isActive ? "success" : "outline"}
                      dot
                    >
                      {city.isActive ? "Active" : "Inactive"}
                    </Badge>
                  </div>

                  {city.description && (
                    <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                      {city.description}
                    </p>
                  )}

                  <div className="grid grid-cols-3 gap-2 rounded-xl border border-slate-100 bg-slate-50/80 p-2.5 text-center">
                    <Link
                      href={`/customers?cityId=${city.id}`}
                      className="hover:text-blue-600"
                    >
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Customers
                      </p>
                      <p className="mt-0.5 text-sm font-bold text-blue-700 tabular-nums">
                        {formatNumber(city.customerCount)}
                      </p>
                    </Link>
                    <Link
                      href={`/salesmen?cityId=${city.id}`}
                      className="border-x border-slate-200/70 hover:text-blue-600"
                    >
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Salesmen
                      </p>
                      <p className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums">
                        {formatNumber(city.salesmanCount)}
                      </p>
                    </Link>
                    <Link
                      href={`/cities/${city.id}?tab=orders`}
                      className="hover:text-blue-600"
                    >
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Orders
                      </p>
                      <p className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums">
                        {formatNumber(city.orderCount)}
                      </p>
                    </Link>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <Link href={`/cities/${city.id}`} className="flex-1">
                    <Button
                      size="sm"
                      variant="outline"
                      fullWidth
                      leftIcon={<ClipboardList className="h-3.5 w-3.5" />}
                    >
                      City Details
                    </Button>
                  </Link>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => handleOpenEdit(city)}
                    leftIcon={<Pencil className="h-3.5 w-3.5" />}
                  >
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => void handleDeleteRequest(city)}
                    aria-label={`Delete ${city.name}`}
                    className="text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        </>
      )}

      <CityFormModal
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        editingCity={editingCity}
        onSaved={() => void fetchCities()}
      />

      <CityDeleteModal
        isOpen={Boolean(protectedDeleteCity)}
        onClose={() => setProtectedDeleteCity(null)}
        cityToDelete={protectedDeleteCity}
        availableCities={data.items}
        onDeleted={() => void fetchCities()}
      />
    </div>
  );
}
