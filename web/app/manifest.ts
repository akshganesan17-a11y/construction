import type { MetadataRoute } from "next";
import { BG } from "./ui/theme";
export default function manifest(): MetadataRoute.Manifest {
  return { id: "/", name: "Site Money", short_name: "Site Money", description: "Every payment explained, site by site.", start_url: "/", scope: "/", display: "standalone", background_color: BG.light, theme_color: BG.light,
    icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "/icon-512.png", sizes: "512x512", type: "image/png" }, { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }] };
}
