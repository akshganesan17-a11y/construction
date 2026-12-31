import {Language} from "./ui/locale";
import "@fontsource-variable/anek-tamil/wght.css";
import "./globals.css";
import type { ReactNode } from "react";
import { BG } from "./ui/theme";
import { Toasts } from "./ui/toast";
export const metadata = { title: "Site Money", description: "Every payment explained, site by site.", appleWebApp: { capable: true, title: "Site Money", statusBarStyle: "default" as const } };
export const viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: [{ media: "(prefers-color-scheme: light)", color: BG.light }, { media: "(prefers-color-scheme: dark)", color: BG.dark }] };
export default function Root({ children }: { children: ReactNode }) {
  return <html lang="en"><body><Language><Toasts>{children}</Toasts></Language></body></html>;
}
