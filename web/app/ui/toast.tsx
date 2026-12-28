"use client";
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { Icon } from "./icons";
type Say = (text: string, tone?: "success" | "error") => void;
const Ctx = createContext<Say>(() => {});
export const useToast = () => useContext(Ctx);
export function Toasts({ children }: { children: ReactNode }) {
  const [t, setT] = useState<{ text: string; tone: string } | null>(null), box = useRef<HTMLDivElement>(null), timer = useRef(0);
  const say = useCallback<Say>((text, tone = "success") => {
    clearTimeout(timer.current);
    setT({ text, tone });
    // A popover sits above open sheets. Showing it again keeps it on top.
    const el = box.current;
    if (el?.showPopover) { if (el.matches(":popover-open")) el.hidePopover(); el.showPopover(); }
    timer.current = window.setTimeout(() => { el?.hidePopover?.(); setT(null); }, tone === "error" ? 8000 : 4000);
  }, []);
  return <Ctx.Provider value={say}>{children}<div ref={box} popover="manual" className="toast" role="status">{t && <p className={t.tone}><Icon name={t.tone === "error" ? "alert" : "check"} />{t.text}</p>}</div></Ctx.Provider>;
}
