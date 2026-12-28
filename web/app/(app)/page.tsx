import Link from "next/link";
import { requireOffice } from "@/lib/session";
import { db } from "@/lib/db";
import { accounts, latestDate, openCount, sites, transactions } from "@/lib/service";
import { inr } from "@/lib/money";
import { balances, bills } from "@/lib/cash";
import { Payment } from "./payment";
export default async function Inbox() {
  const u = await requireOffice(), d = await db();
  const [o, list, ss, acc, last, people, bs] = await Promise.all([openCount(d, u), transactions(d, u, { status: "open", limit: 50 }), sites(d, u), accounts(d, u), latestDate(d, u), balances(d, u), bills(d, u)]);
  if (!last) return <><h1>Start here</h1><ol className="steps">
    <li className={ss.length ? "ok" : ""}><Link href="/setup">Add your sites</Link></li>
    <li className={acc.length ? "ok" : ""}><Link href="/setup">Add your bank account</Link></li>
    <li><Link href="/upload">Upload a bank statement</Link></li></ol></>;
  if (!o.count) return <><h1>Every payment is explained</h1><p>Next, open the <Link href="/report">report</Link> or <Link href="/upload">upload a newer statement</Link>.</p></>;
  return <><h1>{o.count} {o.count === 1 ? "payment needs" : "payments need"} details</h1><p className="lead">{inr(o.value)} not yet explained{o.flagged > 0 && <>, {o.flagged} not recognised</>}.</p>
    {list.map((t) => <Payment key={t.id} t={t} sites={ss} owner={u.role === "owner"} people={people} bills={bs} />)}
    {o.count > list.length && <p className="meta">Showing the latest {list.length}. Older ones appear as you finish these.</p>}</>;
}
