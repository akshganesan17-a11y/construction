import Link from "next/link";
import type { ReactNode } from "react";
import { requireUser } from "@/lib/session";
import { db } from "@/lib/db";
import { openCount } from "@/lib/service";
import { cashEntries } from "@/lib/cash";
import { logoutAction } from "../actions";
import { Brand } from "../icons";
import { Menu, SideNav, Tabs } from "./nav";
export default async function AppLayout({ children }: { children: ReactNode }) {
  const u = await requireUser(), d = await db(), office = u.role !== "supervisor";
  const [o, waiting] = office ? await Promise.all([openCount(d, u), cashEntries(d, u, { pending: true })]) : [null, []];
  const counts = { open: o?.count ?? 0, cash: waiting.length }, out = <form action={logoutAction}><button className="link">Sign out</button></form>;
  return <div className={office ? "shell" : "shell solo"}>
    {office && <aside><Brand /><p className="firm">{u.firm}</p><SideNav {...counts} /><div className="me"><Link href="/account">{u.name}</Link>{out}</div></aside>}
    <header className="top-bar"><div><Brand /><span className="firm">{u.firm}</span></div><Menu office={office}>{out}</Menu></header>
    <main>{children}</main>{office && <Tabs {...counts} />}</div>;
}
