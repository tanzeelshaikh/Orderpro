"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { ToastProvider } from "./toast-provider";
import { ConfirmProvider } from "./confirm-provider";

interface AppUIContextValue {
  isSidebarCollapsed: boolean;
  toggleSidebar: () => void;
  isMoreDrawerOpen: boolean;
  setMoreDrawerOpen: (open: boolean) => void;
  isGlobalSearchOpen: boolean;
  setGlobalSearchOpen: (open: boolean) => void;
  isUiKitOpen: boolean;
  setUiKitOpen: (open: boolean) => void;
}

const AppUIContext = createContext<AppUIContextValue | undefined>(undefined);

const SIDEBAR_STORAGE_KEY = "orderpro_sidebar_collapsed";
const SIDEBAR_EVENT = "orderpro-sidebar-change";

function subscribeSidebar(callback: () => void) {
  window.addEventListener(SIDEBAR_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(SIDEBAR_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

function getSidebarSnapshot(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

function getSidebarServerSnapshot(): boolean {
  return false;
}

function AppUIStateManager({ children }: { children: React.ReactNode }) {
  const isSidebarCollapsed = useSyncExternalStore(
    subscribeSidebar,
    getSidebarSnapshot,
    getSidebarServerSnapshot
  );
  const [isMoreDrawerOpen, setMoreDrawerOpen] = useState(false);
  const [isGlobalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [isUiKitOpen, setUiKitOpen] = useState(false);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setGlobalSearchOpen((prev) => !prev);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const toggleSidebar = useCallback(() => {
    try {
      const next = !getSidebarSnapshot();
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      window.dispatchEvent(new Event(SIDEBAR_EVENT));
    } catch {
      // Ignore localStorage restrictions
    }
  }, []);

  const value = useMemo<AppUIContextValue>(
    () => ({
      isSidebarCollapsed,
      toggleSidebar,
      isMoreDrawerOpen,
      setMoreDrawerOpen,
      isGlobalSearchOpen,
      setGlobalSearchOpen,
      isUiKitOpen,
      setUiKitOpen,
    }),
    [
      isSidebarCollapsed,
      toggleSidebar,
      isMoreDrawerOpen,
      isGlobalSearchOpen,
      isUiKitOpen,
    ]
  );

  return <AppUIContext.Provider value={value}>{children}</AppUIContext.Provider>;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <ConfirmProvider>
        <AppUIStateManager>{children}</AppUIStateManager>
      </ConfirmProvider>
    </ToastProvider>
  );
}

export function useAppUI(): AppUIContextValue {
  const context = useContext(AppUIContext);
  if (!context) {
    throw new Error("useAppUI must be used within an AppProvider");
  }
  return context;
}
