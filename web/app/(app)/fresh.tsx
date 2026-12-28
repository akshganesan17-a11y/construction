"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
/** Brings in newly emailed payments while the page is being looked at. Waits while a sheet is open. */
export function Fresh() {
  const r = useRouter();
  useEffect(() => { const t = setInterval(() => { if (document.visibilityState === "visible" && !document.querySelector("dialog[open]")) r.refresh(); }, 20000); return () => clearInterval(t); }, [r]);
  return null;
}
