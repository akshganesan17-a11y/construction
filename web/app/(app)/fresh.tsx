"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
/** Visible tabs check for changes. Never interrupt an open sheet or text entry. */
export function Fresh({ version }: { version: string }) {
  const router = useRouter();
  useEffect(() => {
    const controller = new AbortController();
    let busy = false;
    const ready = () =>
      !controller.signal.aborted &&
      navigator.onLine &&
      document.visibilityState === "visible" &&
      !document.querySelector("dialog[open],input:focus,textarea:focus,select:focus,button[aria-busy=true]");
    const check = async () => {
      if (!ready() || busy) return;
      busy = true;
      try {
        const r = await fetch("/updates", { cache: "no-store", signal: controller.signal });
        const value = await r.text();
        if (ready() && (r.status === 401 || (r.ok && version !== value))) router.refresh();
      } catch {
        /* Resume on the next check. */
      } finally {
        busy = false;
      }
    };
    const t = setInterval(check, 20000 + Math.random() * 3000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("online", check);
    return () => {
      clearInterval(t);
      controller.abort();
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("online", check);
    };
  }, [router, version]);
  return null;
}
