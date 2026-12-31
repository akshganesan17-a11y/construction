"use client";
import {Label} from "./locale";
import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Button, type Variant, RowBody } from "./basics";
import { Icon, type IconName } from "./icons";
import { LEAVE_MS } from "./theme";
const Ctx = createContext<() => void>(() => {});
/** Closes the sheet around this component. Does nothing outside one. */
export const useCloseSheet = () => useContext(Ctx);

/** Slides up on a phone, opens in the middle on a laptop. What is typed inside stays if it is closed by mistake. */
export function Sheet({ open, onClose, kicker, title, sub, step, children }: { open: boolean; onClose: () => void; kicker?: ReactNode; title: ReactNode; sub?: ReactNode; step?: unknown; children: ReactNode }) {
  const box = useRef<HTMLDialogElement>(null), head = useRef<HTMLHeadingElement>(null), id = useId();
  useEffect(() => {
    const d = box.current!;
    if (open) { d.classList.remove("leaving"); if (!d.open) d.showModal(); d.scrollTop = 0; head.current?.focus({ preventScroll: true }); return; }
    if (!d.open) return;
    d.classList.add("leaving");
    const t = setTimeout(() => { d.classList.remove("leaving"); d.close(); }, matchMedia("(prefers-reduced-motion:reduce)").matches ? 0 : LEAVE_MS);
    return () => clearTimeout(t);
  }, [open, step]);
  return <dialog ref={box} className="sheet" aria-labelledby={id} onCancel={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); onClose(); } }}
    onClose={(e) => { if (e.target === e.currentTarget && open) onClose(); }} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="sheet-in"><header><div>{kicker && <p>{kicker}</p>}<h2 id={id} ref={head} tabIndex={-1}>{title}</h2>{sub && <p className="sheet-sub">{sub}</p>}</div><button type="button" className="round" aria-label="Close" onClick={onClose}><Icon name="close" /></button></header>
      <Ctx.Provider value={onClose}><div className="sheet-body" key={String(step ?? "")}>{children}</div></Ctx.Provider></div></dialog>;
}
type Common = { title: ReactNode; sub?: ReactNode; children: ReactNode };
export function SheetButton({ label, variant, icon, ...s }: Common & { label: ReactNode; variant?: Variant; icon?: IconName }) {
  const [open, setOpen] = useState(false);
  return <><Button variant={variant} icon={icon} onClick={() => setOpen(true)}>{label}</Button><Sheet open={open} onClose={() => setOpen(false)} {...s} title={<Label>{s.title}</Label>} /></>;
}
export function SheetRow({ row, ...s }: Common & { row: Parameters<typeof RowBody>[0] }) {
  const [open, setOpen] = useState(false);
  return <li><button type="button" className="row" onClick={() => setOpen(true)}><RowBody more {...row} /></button><Sheet open={open} onClose={() => setOpen(false)} {...s} /></li>;
}
