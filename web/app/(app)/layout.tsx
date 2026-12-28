import Link from "next/link";
import type { ReactNode } from "react";
import { requireUser } from "@/lib/session";
import { db } from "@/lib/db";
import { openCount } from "@/lib/service";
import { logoutAction } from "../actions";
import { Nav } from "./nav";
export default async function AppLayout({ children }: { children: ReactNode }) {
  const u = await requireUser(), o = await openCount(await db(), u);
  return <><header><div className="bar"><strong>{u.firm}</strong><div className="tools"><Link href="/history">History</Link><Link href="/setup">Setup</Link><form action={logoutAction}><button className="link">Sign out</button></form></div></div><Nav open={o.count} /></header><main>{children}</main></>;
}
