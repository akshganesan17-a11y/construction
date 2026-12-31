import { requireOffice } from "@/lib/session";
import { db } from "@/lib/db";
import { positions, today } from "@/lib/cash";
import { stages } from "@/lib/stages";
import { inr } from "@/lib/money";
import { Stages } from "./stages";
import { addSiteAction, siteMoneyAction } from "../../actions";
import { Actions, Empty, Facts, Field, Meter, Notice, PageHead, Rows } from "../../ui/basics";
import { Form } from "../../ui/form";
import { SheetButton, SheetRow } from "../../ui/sheet";
const box = (n: number | null) => (n === null ? "" : String(n / 100));
export default async function Sites() {
  const u = await requireOffice(), d = await db(), [ps, all] = await Promise.all([positions(d, u), stages(d, u)]);
  const add = <SheetButton variant="primary" icon="plus" label="Add site" title="Add site"><Form action={addSiteAction} button="Add site"><Field label="Site name"><input name="name" placeholder="Velachery villa" required /></Field></Form></SheetButton>;
  if (!ps.length) return <><PageHead title="Sites" /><Empty icon="sites" title="No sites yet" action={add}>Add the jobs you are working on. Every payment is then linked to one.</Empty></>;
  return <div className="narrow"><PageHead title="Sites">What each one has cost so far. Tap a site for the details.</PageHead><Actions>{add}</Actions>
    <Rows>{ps.map((p) => <SheetRow key={p.id} title={p.name} sub={p.active ? undefined : "Closed site"} row={{ title: p.name, end: inr(p.cost), pill: !p.active ? "Closed" : p.margin !== null && (p.margin < 0 ? `Loss ${inr(-p.margin)}` : `Margin ${inr(p.margin)}`), tone: !p.active ? "info" : p.margin !== null && p.margin < 0 ? "error" : "success",
      children: p.budgetPct !== null ? <><Meter pct={p.budgetPct} label={`${p.budgetPct}% of budget used`} /><small>{p.budgetPct}% of {inr(p.budget!)} budget</small></> : <small>No budget set</small> }}>
      {p.budgetPct !== null && p.budgetPct >= 80 && <Notice tone={p.budgetPct > 100 ? "error" : "warning"}>{p.budgetPct > 100 ? `Over budget by ${inr(p.cost - p.budget!)}.` : `${p.budgetPct}% of the budget is used.`}</Notice>}
      {p.margin !== null ? <Notice tone={p.margin < 0 ? "error" : "success"}>Estimated {p.margin < 0 ? "loss" : "margin"} at the end: <b>{inr(Math.abs(p.margin))}</b>{p.contract ? ` (${Math.round((p.margin / (p.contract + p.extra)) * 100)}% of ${p.extra ? "contract and extra work" : "contract"})` : ""}. Office costs and tax are not included.</Notice>
        : <Notice tone="info">To see the estimated margin, still needed: {p.missing.join(", ")}.</Notice>}
      <Facts items={[["Received from client", inr(p.received)], p.clientDue > 0 && ["Client still owes", inr(p.clientDue)], ["Paid by bank", inr(p.paidBank)], ["Paid in cash", inr(p.paidCash)], p.accrued > 0 && ["Wages not paid yet", inr(p.accrued)], ["Unpaid bills", inr(p.unpaid)], ["Cost so far", inr(p.cost), "total"]]} />
      {p.active && <Stages firm={u.firm} p={p} list={all.filter((s) => s.siteId === p.id)} today={today()} />}
      <h3>Contract and budget</h3><Form action={siteMoneyAction} button="Save figures" done="Site figures saved"><input type="hidden" name="id" value={p.id} /><Field label="Contract value ₹"><input name="contract" inputMode="decimal" defaultValue={box(p.contract)} /></Field><Field label="Cost budget ₹"><input name="budget" inputMode="decimal" defaultValue={box(p.budget)} /></Field>
        <Field label="Cost left to finish ₹" hint="Your best estimate of what is still to be spent, excluding recorded work and unpaid bills. Update it every month. Use 0 when the site is finished."><input name="toFinish" inputMode="decimal" defaultValue={box(p.toFinish)} /></Field></Form></SheetRow>)}</Rows></div>;
}
