"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Database,
  Layers,
  Sliders,
} from "lucide-react";
import { getNavItemById } from "@/config/navigation.config";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAppUI } from "@/providers/app-provider";
import { useToast } from "@/providers/toast-provider";

export interface ModulePlaceholderProps {
  moduleId: string;
  schemaTableHint?: string;
}

export function ModulePlaceholder({
  moduleId,
  schemaTableHint,
}: ModulePlaceholderProps) {
  const navItem = getNavItemById(moduleId);
  const { setUiKitOpen } = useAppUI();
  const toast = useToast();

  if (!navItem) return null;
  const Icon = navItem.icon;

  return (
    <div className="space-y-6">
      <PageHeader
        title={navItem.label}
        description={navItem.description}
        badge={{
          label: "Part 1 — Navigation & Schema Ready",
          variant: "primary",
        }}
        actions={
          <Link href="/">
            <Button
              variant="outline"
              size="sm"
              leftIcon={<ArrowLeft className="h-4 w-4" />}
            >
              Back to Dashboard
            </Button>
          </Link>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Main Readiness Banner */}
        <Card className="lg:col-span-2">
          <div className="flex flex-col sm:flex-row items-start gap-5">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#0F172A] text-white shadow-md shadow-slate-900/15">
              <Icon className="h-7 w-7" aria-hidden="true" />
            </div>

            <div className="space-y-3 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="navy">{navItem.plannedPart ?? "Scheduled Module"}</Badge>
                {schemaTableHint && (
                  <Badge variant="outline">
                    Table: {schemaTableHint}
                  </Badge>
                )}
              </div>

              <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                {navItem.label} Workspace Slot Initialized
              </h2>

              <p className="text-sm text-slate-600 leading-relaxed">
                This route, navigation entry, responsive layout container, and underlying
                PostgreSQL relational schema are prepared as part of OrderPro&apos;s Part 1
                foundation. Full CRUD workflows and business rules will be connected in
                their dedicated implementation phase.
              </p>

              {navItem.plannedFeatures && navItem.plannedFeatures.length > 0 && (
                <div className="pt-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2.5">
                    Prepared Architecture Support
                  </p>
                  <ul className="space-y-2">
                    {navItem.plannedFeatures.map((feature, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2.5 text-sm text-slate-700"
                      >
                        <CheckCircle2
                          className="h-4 w-4 shrink-0 text-blue-600 mt-0.5"
                          aria-hidden="true"
                        />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="pt-4 flex flex-wrap items-center gap-2.5">
                <Link href="/">
                  <Button variant="primary">Return to Dashboard</Button>
                </Link>
                <Button
                  variant="secondary"
                  leftIcon={<Sliders className="h-4 w-4" />}
                  onClick={() => setUiKitOpen(true)}
                >
                  Open UI Foundation Kit
                </Button>
                <Button
                  variant="ghost"
                  onClick={() =>
                    toast.info(
                      `${navItem.label} Slot Verified`,
                      `Route ${navItem.href} is wired and ready for upcoming implementation.`
                    )
                  }
                >
                  Verify Route Toast
                </Button>
              </div>
            </div>
          </div>
        </Card>

        {/* Foundation Readiness Checklist */}
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Foundation Status</CardTitle>
              <CardDescription>
                Core infrastructure shared with {navItem.label}
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
              <Layers className="h-5 w-5 text-blue-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  UI & Form Primitives
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Reusable inputs, selects, modals, search bars, and confirmation
                  dialogs ready.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
              <Database className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Drizzle Service Layer
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  PostgreSQL connection pool, transactions, pagination, and error
                  wrappers configured.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
