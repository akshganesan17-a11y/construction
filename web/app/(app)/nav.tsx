"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { Icon } from "../icons";
const MAIN = [["/", "Home", "home"], ["/explain", "To explain", "explain"], ["/cash", "Cash", "cash"], ["/bills", "Bills", "bills"], ["/sites", "Sites", "sites"], ["/report", "Report", "report"]];
const MORE = [["/upload", "Upload statement", "upload"], ["/payments", "All payments", "list"], ["/history", "History", "history"], ["/setup", "Setup", "setup"]];
type Counts = { open: number; cash: number };
function Items({ items, open, cash }: { items: string[][] } & Counts) {
  const at = usePathname(), n: Record<string, number> = { "/explain": open, "/cash": cash };
  return items.map(([href, label, icon]) => <Link key={href} href={href} aria-current={at === href ? "page" : undefined}><Icon name={icon} /><span>{label}</span>{n[href] > 0 && <b>{n[href]}<i className="sr"> waiting</i></b>}</Link>);
}
export const SideNav = (c: Counts) => <nav aria-label="Main"><Items items={MAIN} {...c} /><hr /><Items items={MORE} {...c} /></nav>;
export const Tabs = (c: Counts) => <nav className="tabs" aria-label="Main"><Items items={MAIN.slice(0, 5)} {...c} /></nav>;
export function Menu({ office, children }: { office: boolean; children: ReactNode }) {
  const at = usePathname(), box = useRef<HTMLDetailsElement>(null);
  useEffect(() => { if (box.current) box.current.open = false; }, [at]);
  return <details className="menu" ref={box}><summary>Menu</summary><div>{office && <Items items={[MAIN[5], ...MORE]} open={0} cash={0} />}<Link href="/account"><Icon name="user" /><span>My account</span></Link>{children}</div></details>;
}
