import Link from "next/link";
import type { ReactNode } from "react";
import { requireUser } from "@/lib/session";
import { db } from "@/lib/db";
import { openCount } from "@/lib/service";
import { cashEntries } from "@/lib/cash";
import { logoutAction } from "../actions";
import { Nav } from "./nav";
export default async function AppLayout({ children }: { children: ReactNode }) {
  const u = await requireUser(), d = await db(), office = u.role !== "supervisor";
  const [o, waiting] = office ? await Promise.all([openCount(d, u), cashEntries(d, u, { pending: true })]) : [null, []];
  return <><header><div className="bar"><strong>{u.firm}</strong><details className="menu"><summary>Menu</summary><div>
    {office && <><Link href="/upload">Upload statement</Link><Link href="/payments">All payments</Link><Link href="/history">History</Link><Link href="/setup">Setup</Link></>}
    <Link href="/account">My account</Link><form action={logoutAction}><button className="link">Sign out</button></form></div></details></div>
    {office && <Nav open={o!.count} cash={waiting.length} />}</header><main>{children}</main></>;
}
