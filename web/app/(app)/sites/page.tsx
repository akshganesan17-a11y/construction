import Link from "next/link";
import { requireOffice } from "@/lib/session";
import { db } from "@/lib/db";
import { positions } from "@/lib/cash";
import { inr } from "@/lib/money";
import { siteMoneyAction } from "../../actions";
import { Form } from "../../form";
const box = (n: number | null) => (n === null ? "" : String(n / 100));
export default async function Sites() {
  const u = await requireOffice(), ps = await positions(await db(), u);
  return <><h1>Sites</h1><p className="lead">Everything recorded so far, for the whole life of each site.</p>
    {!ps.length && <p><Link href="/setup">Add your first site</Link>.</p>}
    {ps.map((p) => <section className="pay" key={p.id}><h2>{p.name}{!p.active && " (closed)"}</h2>
      <dl className="lines"><div><dt>Received from client</dt><dd>{inr(p.received)}</dd></div>{p.clientDue > 0 && <div><dt>Client still owes</dt><dd>{inr(p.clientDue)}</dd></div>}
        <div><dt>Paid by bank</dt><dd>{inr(p.paidBank)}</dd></div><div><dt>Paid in cash</dt><dd>{inr(p.paidCash)}</dd></div><div><dt>Unpaid bills</dt><dd>{inr(p.unpaid)}</dd></div><div className="sum"><dt>Cost so far</dt><dd>{inr(p.cost)}</dd></div></dl>
      {p.budgetPct !== null && <><div className={"meter" + (p.budgetPct > 100 ? " over" : p.budgetPct >= 80 ? " near" : "")} role="img" aria-label={`${p.budgetPct}% of budget used`}><i style={{ width: `${Math.min(100, p.budgetPct)}%` }} /></div><p className={p.budgetPct >= 80 ? "msg " + (p.budgetPct > 100 ? "bad" : "warn") : "meta"}>{p.budgetPct}% of the {inr(p.budget!)} budget used{p.budgetPct > 100 && `, over by ${inr(p.cost - p.budget!)}`}.</p></>}
      {p.margin !== null ? <p className={"msg " + (p.margin < 0 ? "bad" : "good")}>Estimated {p.margin < 0 ? "loss" : "margin"} at the end: <b>{inr(Math.abs(p.margin))}</b>{p.contract ? ` (${Math.round((p.margin / p.contract) * 100)}% of contract)` : ""}. Office costs and tax are not included.</p>
        : <p className="meta">To see the estimated margin, still needed: {p.missing.join(", ")}.</p>}
      <details><summary>Contract and budget</summary><Form action={siteMoneyAction} button="Save"><input type="hidden" name="id" value={p.id} /><label>Contract value ₹<input name="contract" inputMode="decimal" defaultValue={box(p.contract)} /></label><label>Cost budget ₹<input name="budget" inputMode="decimal" defaultValue={box(p.budget)} /></label>
        <label>Cost left to finish ₹<input name="toFinish" inputMode="decimal" defaultValue={box(p.toFinish)} /><small>Your best estimate of what is still to be spent, not counting unpaid bills. Update it at least monthly. Use 0 when the site is finished.</small></label></Form></details></section>)}</>;
}
