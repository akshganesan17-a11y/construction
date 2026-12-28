import Link from "next/link";
import { requireOffice } from "@/lib/session";
import { db } from "@/lib/db";
import { accounts, latestDate, openCount, report, sites } from "@/lib/service";
import { balances, bills, cashEntries, positions } from "@/lib/cash";
import { day } from "@/lib/output";
import { inr } from "@/lib/money";
import { Icon } from "../icons";
import { shift } from "./range";
import { Meter } from "./meter";
export default async function Home() {
  const u = await requireOffice(), d = await db();
  const [o, bs, bl, ps, wait, last, ss, acc] = await Promise.all([openCount(d, u), balances(d, u), bills(d, u), positions(d, u), cashEntries(d, u, { pending: true, limit: 200 }), latestDate(d, u), sites(d, u), accounts(d, u)]);
  if (!last) return <><h1>Welcome, {u.name.split(" ")[0]}</h1><p className="lead">Three steps to your first site report.</p><ol className="steps">
    {([["/setup", "Add your sites", "The jobs you are working on now", ss.length], ["/setup", "Add your bank account", "A name and the last 4 digits", acc.length], ["/upload", "Upload a bank statement", "Excel, CSV or PDF from your bank", 0]] as const).map(([href, t, s, ok], i) => <li key={t} className={ok ? "ok" : ""}><Link href={href}><b>{ok ? "✓" : i + 1}</b><span>{t}<small>{s}</small></span><Icon name="next" /></Link></li>)}</ol></>;
  const r = await report(d, u, shift(last, -6), last), sum = (k: string, late = false) => bl.filter((b) => b.kind === k && (!late || b.overdue)).reduce((t, b) => t + b.left, 0);
  const held = bs.reduce((t, b) => t + Math.max(0, b.inHand), 0), asks = wait.filter((c) => c.kind === "request"), checks = wait.filter((c) => c.kind === "spent");
  const todo = [
    ...(o.flagged ? [{ href: "/explain", icon: "explain", t: `${o.flagged} ${o.flagged === 1 ? "payment" : "payments"} not recognised`, s: "Check with your bank", hot: true }] : []),
    ...(o.count ? [{ href: "/explain", icon: "explain", t: `Explain ${o.count} bank ${o.count === 1 ? "payment" : "payments"}`, s: `${inr(o.value)} not linked to a site yet` }] : []),
    ...asks.map((c) => ({ href: "/cash", icon: "cash", t: `${c.person} asked for ${inr(c.amount)}`, s: c.note || "Site cash" })),
    ...(checks.length ? [{ href: "/cash", icon: "cash", t: `Check ${checks.length} cash ${checks.length === 1 ? "expense" : "expenses"}`, s: inr(checks.reduce((t, c) => t + c.amount, 0)) }] : []),
    ...(sum("payable", true) ? [{ href: "/bills", icon: "bills", t: `${inr(sum("payable", true))} overdue to suppliers`, s: "Bills past their due date", hot: true }] : []),
    ...(sum("receivable", true) ? [{ href: "/bills", icon: "bills", t: `${inr(sum("receivable", true))} overdue from clients`, s: "Time to follow up", hot: true }] : []),
  ] as { href: string; icon: string; t: string; s: string; hot?: boolean }[];
  const live = ps.filter((p) => p.active);
  return <><div className="head"><div><h1>Hello, {u.name.split(" ")[0]}</h1><p className="lead">Records up to {day(last)}</p></div><Link className="button primary" href="/upload"><Icon name="upload" />Upload statement</Link></div>
    <section className="hero"><div><p>Clients owe you</p><strong>{inr(sum("receivable"))}</strong></div><div><p>You owe</p><strong>{inr(sum("payable"))}</strong></div><div><p>Cash with supervisors</p><strong>{inr(held)}</strong></div></section>
    <div className="cols"><section><h2>Needs you</h2>{todo.length ? <ul className="todo">{todo.map((t, i) => <li key={i}><Link href={t.href} className={t.hot ? "hot" : ""}><i><Icon name={t.icon} /></i><span>{t.t}<small>{t.s}</small></span><Icon name="next" /></Link></li>)}</ul> : <p className="empty">Nothing waiting. Everything is explained and checked.</p>}
      <h2>Last 7 days in the bank</h2><div className="card flow"><div><span>Money in</span><b className="in">{inr(r.moneyIn)}</b></div><div><span>Money out</span><b>{inr(r.moneyOut)}</b></div><Link href="/report">See full report</Link></div></section>
      <section><h2>Your sites</h2>{live.length ? <div className="card rows">{live.map((p) => <Link href="/sites" key={p.id}><span>{p.name}<b>{inr(p.cost)}</b></span>{p.budgetPct !== null ? <><Meter pct={p.budgetPct} label={`${p.budgetPct}% of budget used`} /><small>{p.budgetPct}% of {inr(p.budget!)} budget</small></> : <small>Cost so far. No budget set.</small>}</Link>)}</div> : <p className="empty"><Link href="/setup">Add a site</Link></p>}</section></div></>;
}
