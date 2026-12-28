import { requireOffice } from "@/lib/session";
import { db } from "@/lib/db";
import { latestDate, sites, transactions } from "@/lib/service";
import { balances, bills } from "@/lib/cash";
import { Payment } from "../payment";
import { range } from "../range";
export default async function Payments({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const u = await requireOffice(), d = await db(), q = await searchParams;
  const r = range(q, await latestDate(d, u), 31), siteId = /^\d{1,15}$/.test(q.site ?? "") ? Number(q.site) : undefined;
  const [list, ss, people, bs] = await Promise.all([transactions(d, u, { ...r, siteId, limit: 301 }), sites(d, u), balances(d, u), bills(d, u)]);
  return <><h1>Payments</h1>
    <form className="filter" key={JSON.stringify(q)}><label>From<input type="date" name="from" defaultValue={r.from} /></label><label>To<input type="date" name="to" defaultValue={r.to} /></label>
      <label>Site<select name="site" defaultValue={q.site ?? ""}><option value="">All</option>{ss.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label><button>Show</button></form>
    {list.length ? list.slice(0, 300).map((t) => <Payment key={t.id} t={t} sites={ss} owner={u.role === "owner"} people={people} bills={bs} />) : <p>No payments in this period.</p>}
    {list.length > 300 && <p className="meta">Only the latest 300 are shown. Choose a shorter period to see the rest.</p>}</>;
}
