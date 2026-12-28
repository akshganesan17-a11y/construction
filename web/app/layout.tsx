import "@fontsource-variable/anek-tamil/wght.css";
import "./globals.css";
import type { ReactNode } from "react";
export const metadata = { title: "Site Money", description: "Every payment explained, site by site." };
export const viewport = { width: "device-width", initialScale: 1, themeColor: "#12294f" };
export default function Root({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
