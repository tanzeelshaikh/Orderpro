import type { MetadataRoute } from "next";
import { APP_CONFIG } from "@/config/app.config";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${APP_CONFIG.name} - ${APP_CONFIG.tagline}`,
    short_name: APP_CONFIG.name,
    start_url: "/",
    display: "standalone",
    background_color: "#0B192C",
    theme_color: "#0B192C",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
