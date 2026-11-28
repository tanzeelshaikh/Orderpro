import { useSyncExternalStore } from "react";

// Helpers for when the web app runs inside the Android (Capacitor) APK.
interface CapacitorLike {
  isNativePlatform?: () => boolean;
  Plugins?: Record<string, { open?: (opts: { url: string }) => Promise<unknown> } | undefined>;
}

function cap(): CapacitorLike | undefined {
  if (typeof window === "undefined") return undefined;
  return (window as unknown as { Capacitor?: CapacitorLike }).Capacitor;
}

export function isNativeApp(): boolean {
  return Boolean(cap()?.isNativePlatform?.());
}

export function useIsNativeApp(): boolean {
  return useSyncExternalStore(
    () => () => {},
    isNativeApp,
    () => false
  );
}

/** Opens a link (e.g. WhatsApp) outside the app WebView when running as APK. */
export async function openExternal(url: string): Promise<void> {
  const browser = cap()?.Plugins?.Browser;
  if (isNativeApp() && browser?.open) {
    try {
      await browser.open({ url });
      return;
    } catch {
      /* fall through */
    }
  }
  window.open(url, "_blank", "noopener,noreferrer");
}
