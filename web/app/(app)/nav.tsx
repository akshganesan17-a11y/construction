"use client";
import {Label,useLocale} from "../ui/locale";
import {Button} from "../ui/basics";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Icon, type IconName } from "../ui/icons";
import { Sheet } from "../ui/sheet";
type Item = [string, string, IconName];
const MAIN: Item[] = [["/", "Home", "home"], ["/explain", "Payments", "payments"], ["/cash", "Cash", "cash"], ["/bills", "Bills", "bills"], ["/sites", "Sites", "sites"]];
const MORE: Item[] = [["/wages", "Wages", "calendar"], ["/register", "Materials", "sites"], ["/owed", "Who you pay", "people"], ["/report", "Report", "report"], ["/gst", "GST", "bills"], ["/upload", "Upload statement", "upload"], ["/emails", "Bank emails", "mail"], ["/history", "History", "history"], ["/setup", "Setup", "setup"]];
const BOOKS: Item[] = [["/books", "Books", "report"], ["/gst", "GST", "bills"]];
const ME: Item = ["/account", "My account", "user"];
type Counts = { open: number; cash: number };
const Links = ({ items, open = 0, cash = 0 }: { items: Item[] } & Partial<Counts>) => {
  const at = usePathname(), n: Record<string, number> = { "/explain": open, "/cash": cash };
  return items.map(([href, label, icon]) => <Link key={href} href={href} aria-current={at === href || (href === "/explain" && at === "/payments") ? "page" : undefined}><Icon name={icon} /><span><Label>{label}</Label></span>{n[href] > 0 && <b className="badge">{n[href]}<span className="sr"> waiting</span></b>}</Link>);
};
export const SideNav = (c: Counts) => <><LanguageButton/><nav aria-label="Main"><Links items={MAIN} {...c} /></nav><hr /><nav aria-label="More"><Links items={MORE} /></nav><footer><nav aria-label="You"><Links items={[ME]} /></nav></footer></>;
export const TabBar = (c: Counts) => <nav className="tab-bar" aria-label="Main"><Links items={MAIN} {...c} /></nav>;
/** Everything that is not a tab, behind the person's initial. */
export function Profile({ name, role, children }: { name: string; role: string; children: ReactNode }) {
  const [open, setOpen] = useState(false), at = usePathname();
  useEffect(() => setOpen(false), [at]);
  return <><button type="button" className="round" aria-label="Menu" onClick={() => setOpen(true)}>{name.trim()[0]?.toUpperCase()}</button>
    <Sheet open={open} onClose={() => setOpen(false)} title={name}><LanguageButton/><ul className="rows">{[...(role === "supervisor" ? [] : role === "auditor" ? BOOKS : MORE), ME].map(([href, label, icon]) => <li key={href}><Link className="row" href={href} onClick={() => href === at && setOpen(false)}><Icon name={icon} /><span className="row-text"><Label>{label}</Label></span><Icon name="next" /></Link></li>)}</ul>{children}</Sheet></>;
}

export function LanguageButton(){
  const {ta,toggle}=useLocale();
  return <Button variant="text" onClick={toggle}>{ta?"English":"தமிழ்"}</Button>;
}
