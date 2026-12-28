"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
const items = [["/", "Needs details"], ["/payments", "Payments"], ["/report", "Report"], ["/upload", "Upload"]];
export function Nav({ open }: { open: number }) {
  const at = usePathname();
  return <nav>{items.map(([href, label]) => <Link key={href} href={href} aria-current={at === href ? "page" : undefined}>{label}{href === "/" && open > 0 && <b>{open}</b>}</Link>)}</nav>;
}
