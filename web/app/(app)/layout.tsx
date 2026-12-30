import type { ReactNode } from "react";
import { requireUser } from "@/lib/session";
import { db } from "@/lib/db";
import { openCount } from "@/lib/service";
import { cashEntries } from "@/lib/cash";
import { logoutAction } from "../actions";
import { Button } from "../ui/basics";
import { Brand } from "../ui/icons";
import { Profile, SideNav, TabBar } from "./nav";
export default async function AppLayout({ children }: { children: ReactNode }) {
  const u = await requireUser(), d = await db(), office = u.role === "owner" || u.role === "accountant";
  const [o, waiting] = office ? await Promise.all([openCount(d, u), cashEntries(d, u, { pending: true })]) : [null, []];
  const counts = { open: o?.count ?? 0, cash: waiting.length };
  return <div className={office ? "shell office" : "shell solo"}>
    {office && <div className="side"><div><Brand /><small>{u.firm}</small></div><SideNav {...counts} /></div>}
    <div><header className="top-bar"><span>{u.firm}</span><Profile name={u.name} role={u.role}><form action={logoutAction}><Button type="submit" icon="out">Sign out</Button></form></Profile></header>
      <main>{children}</main></div>{office && <TabBar {...counts} />}</div>;
}
