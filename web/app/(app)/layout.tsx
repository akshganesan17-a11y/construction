import {Fresh} from "./fresh";
import {revision} from "@/lib/revision";
import {Outbox} from "./outbox";
import { billingOn, membership } from "@/lib/billing";
import type { ReactNode } from "react";
import { requireUser } from "@/lib/session";
import { db } from "@/lib/db";
import { openCount } from "@/lib/service";
import { pendingTotals } from "@/lib/cash";
import { logoutAction } from "../actions";
import { Button, Notice } from "../ui/basics";
import { Brand } from "../ui/icons";
import { Profile, SideNav, TabBar } from "./nav";
export default async function AppLayout({ children }: { children: ReactNode }) {
  const u = await requireUser(), d = await db(), office = u.role === "owner" || u.role === "accountant";
  const [o, waiting, version] = await Promise.all([office?openCount(d,u):null,office?pendingTotals(d,u):null,revision(d,u)]);
  const plan=billingOn()?await membership(d,u.firmId):null;
  const counts = { open: o?.count ?? 0, cash: waiting?.total??0 };
  return <div className={office ? "shell office" : "shell solo"}>
    {office && <div className="side"><div><Brand /><small>{u.firm}</small></div><SideNav {...counts} /></div>}
    <div><header className="top-bar"><span>{u.firm}</span><Profile name={u.name} role={u.role}><form action={logoutAction} data-logout="yes"><Button type="submit" icon="out">Sign out</Button></form></Profile></header>
      <main><Fresh version={version}/><Outbox owner={u.firmId+":"+u.id}/>{plan && (!plan.active || (!plan.purchased && u.role==="owner")) && <Notice tone={plan.active?"info":"warning"}>{plan.active?"Trial ends "+plan.until+" IST. ":"Read only. "}{u.role==="owner"?<a href="/plan">Manage plan</a>:"Contact your firm owner."}</Notice>}{children}</main></div>{office && <TabBar {...counts} />}</div>;
}
