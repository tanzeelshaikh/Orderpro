"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { DesktopSidebar } from "./desktop-sidebar";
import { TopHeader } from "./top-header";
import { MobileBottomNav } from "./mobile-bottom-nav";
import { MoreDrawer } from "./more-drawer";
import { UiFoundationModal } from "./ui-foundation-modal";
import { GlobalSearchModal } from "@/components/search";
import { OfflineBanner } from "./offline-banner";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname === "/login") return <>{children}</>;

  return (
    <div className="flex min-h-dvh w-full bg-[#F8FAFC] text-slate-900">
      <OfflineBanner />
      <DesktopSidebar />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopHeader />

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 pb-24 lg:pb-10">
          <div className="mx-auto w-full max-w-7xl">{children}</div>
        </main>
      </div>

      <MobileBottomNav />
      <MoreDrawer />
      <GlobalSearchModal />
      <UiFoundationModal />
    </div>
  );
}
