"use client";

import React from "react";
import Link from "next/link";
import { ArrowUpRight, Settings } from "lucide-react";
import { MORE_NAV_ITEMS } from "@/config/navigation.config";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SessionActions } from "@/components/layout/session-actions";

export default function MoreHubPage() {
  const activeCount = MORE_NAV_ITEMS.filter((i) => !i.isPlaceholder).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="More Modules"
        description="Access master data directories, warehouse stock controls, field terminals, business reports, and system settings."
        badge={{
          label: `${activeCount} Active Modules`,
          variant: "success",
        }}
        actions={
          <Link href="/settings">
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Settings className="h-4 w-4" />}
            >
              System Settings
            </Button>
          </Link>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {MORE_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <Link key={item.id} href={item.href} className="block group">
              <Card hoverable className="h-full flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0F172A] text-white shadow-sm group-hover:bg-blue-600 transition-colors">
                      <Icon className="h-6 w-6" aria-hidden="true" />
                    </div>
                    <Badge variant="primary" dot>
                      Active
                    </Badge>
                  </div>

                  <h2 className="mt-4 text-base font-bold text-slate-900 group-hover:text-blue-600 transition-colors">
                    {item.label}
                  </h2>
                  <p className="mt-1.5 text-sm text-slate-500 leading-relaxed">
                    {item.description}
                  </p>
                </div>

                <div className="mt-5 pt-3.5 border-t border-slate-100 flex items-center justify-between text-xs font-semibold text-blue-600">
                  <span>Open {item.label}</span>
                  <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </div>
              </Card>
            </Link>
          );
        })}
      </div>

      <SessionActions />
    </div>
  );
}
