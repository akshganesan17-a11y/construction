"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
const items = [["/", "To explain"], ["/cash", "Cash"], ["/bills", "Bills"], ["/sites", "Sites"], ["/report", "Report"]];
export function Nav({ open, cash }: { open: number; cash: number }) {
  const at = usePathname();
  return <nav>{items.map(([href, label]) => <Link key={href} href={href} aria-current={at === href ? "page" : undefined}>{label}{href === "/" && open > 0 && <b>{open}</b>}{href === "/cash" && cash > 0 && <b>{cash}</b>}</Link>)}</nav>;
}
