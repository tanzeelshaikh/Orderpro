import React from "react";
import type { Metadata } from "next";
import { settingsService } from "@/services";
import { SettingsView } from "@/components/settings/settings-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Settings & Backup",
};

export default async function SettingsPage() {
  const initialSettings = await settingsService.getSettings();
  return <SettingsView initialSettings={initialSettings} />;
}
