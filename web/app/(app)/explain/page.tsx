import Link from "next/link";
import { redirect } from "next/navigation";
import { requireOffice } from "@/lib/session";
import { db } from "@/lib/db";
import { latestDate, openCount, sites, transactions } from "@/lib/service";
import { inr } from "@/lib/money";
import { balances, bills } from "@/lib/cash";
import { Payment } from "../payment";
export default async function Inbox() {
  const u = await requireOffice(), d = await db();
  const [o, list, ss, last, people, bs] = await Promise.all([openCount(d, u), transactions(d, u, { status: "open", limit: 50 }), sites(d, u), latestDate(d, u), balances(d, u), bills(d, u)]);
  if (!last) redirect("/");
  if (!o.count) return <><h1>Every payment is explained</h1><p className="empty">Next, open the <Link href="/report">report</Link> or <Link href="/upload">upload a newer statement</Link>.</p></>;
  return <><h1>{o.count} {o.count === 1 ? "payment needs" : "payments need"} details</h1><p className="lead">{inr(o.value)} not yet explained{o.flagged > 0 && <>, {o.flagged} not recognised</>}.</p>
    {list.map((t, i) => <Payment key={t.id} t={t} start={i === 0} sites={ss} owner={u.role === "owner"} people={people} bills={bs} />)}
    {o.count > list.length && <p className="meta">Showing the latest {list.length}. Older ones appear as you finish these.</p>}</>;
}
