import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Plus_Jakarta_Sans } from "next/font/google";
import { APP_CONFIG } from "@/config/app.config";
import { AppProvider } from "@/providers/app-provider";
import { AppShell } from "@/components/layout/app-shell";
import "./globals.css";

const jakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
  variable: "--font-jakarta",
});

export const metadata: Metadata = {
  title: {
    default: `${APP_CONFIG.name} — ${APP_CONFIG.tagline}`,
    template: `%s | ${APP_CONFIG.name}`,
  },
  description:
    "Professional Sales & Order Management System built with Next.js, Drizzle ORM, and PostgreSQL.",
  applicationName: APP_CONFIG.name,
  appleWebApp: { capable: true, title: APP_CONFIG.name, statusBarStyle: "default" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/icon-192.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0B192C",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={jakartaSans.variable}>
      <body
        className={`${jakartaSans.className} bg-[#F8FAFC] text-slate-900 antialiased selection:bg-blue-600 selection:text-white`}
      >
        <AppProvider>
          <AppShell>{children}</AppShell>
        </AppProvider>
      </body>
    </html>
  );
}
