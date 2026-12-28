import Link from "next/link";
import { requireOffice } from "@/lib/session";
import { db } from "@/lib/db";
import { latestDate, report } from "@/lib/service";
import { category } from "@/lib/categories";
import { day, reportText } from "@/lib/output";
import { inr } from "@/lib/money";
import { range, shift } from "../range";
export default async function ReportPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const u = await requireOffice(), d = await db(), q = await searchParams, last = await latestDate(d, u);
  const { from, to } = range(q, last, 7), r = await report(d, u, from, to), qs = `from=${from}&to=${to}`;
  const end = last ?? to;
  return <><h1>Report</h1><p className="lead">{day(from)} to {day(to)}</p>
    <div className="pills"><Link href="/report">Latest 7 days</Link><Link href={`/report?from=${shift(from, -7)}&to=${shift(to, -7)}`}>Previous week</Link><Link href={`/report?from=${end.slice(0, 7)}-01&to=${end}`}>Month so far</Link></div>
    <form className="filter" key={qs}><label>From<input type="date" name="from" defaultValue={from} /></label><label>To<input type="date" name="to" defaultValue={to} /></label><button>Show</button></form>
    <dl className="totals"><div><dt>Money in</dt><dd>{inr(r.moneyIn)}</dd></div><div><dt>Money out</dt><dd>{inr(r.moneyOut)}</dd></div>
      <div className={r.openCount ? "warn" : ""}><dt>Needs details</dt><dd>{inr(r.openValue)}</dd><span>{r.explainedPct === null ? "No payments" : `${r.explainedPct}% explained by value`}</span></div></dl>
    {r.openCount > 0 && <p className="msg warn">Site figures are incomplete until <Link href="/explain">{r.openCount} {r.openCount === 1 ? "payment is" : "payments are"} explained</Link>.</p>}
    {r.cashPending > 0 && <p className="msg warn"><Link href="/cash">{r.cashPending} cash {r.cashPending === 1 ? "expense" : "expenses"} to check</Link>. Not counted yet.</p>}
    <h2>By site</h2>
    {r.sites.length ? <div className="scroll card flush"><table><thead><tr><th>Site</th><th>Received</th><th>Paid</th><th>In cash</th></tr></thead><tbody>
      {r.sites.map((s) => <tr key={s.siteId}><td><Link href={`/payments?${qs}&site=${s.siteId}`}>{s.site}</Link><small>{Object.entries(s.byCategory).filter(([k]) => k !== "client").map(([k, v]) => `${category(k)!.label} ${inr(v)}`).join(" · ")}</small></td><td>{inr(s.received)}</td><td>{inr(s.paid)}</td><td>{inr(s.cash)}</td></tr>)}</tbody></table></div> : <p>No site payments explained in this period.</p>}
    {r.other.length > 0 && <><h2>Not linked to a site</h2><table className="card flush"><tbody>{r.other.map((o) => <tr key={o.category}><td>{category(o.category)!.label}{category(o.category)!.dir === "in" ? " (in)" : ""}</td><td>{inr(o.amount)}</td></tr>)}</tbody></table></>}
    <p className="meta">Money in and out are bank totals. Paid includes accepted cash spending. Unpaid bills are not included, so this is not profit; see <Link href="/sites">Sites</Link> for that.</p>
    <div className="row"><a className="button primary" href={`/export?${qs}`}>Download Excel</a><a className="button" href={`https://wa.me/?text=${encodeURIComponent(reportText(u.firm, r))}`} target="_blank" rel="noreferrer">Share on WhatsApp</a></div></>;
}
