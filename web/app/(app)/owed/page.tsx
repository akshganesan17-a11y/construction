import { requireOffice } from "@/lib/session";
import { db } from "@/lib/db";
import { DETAILS } from "@/lib/categories";
import { inr } from "@/lib/money";
import { owedText } from "@/lib/output";
import { owed, type Owed, type SiteOwed } from "@/lib/owed";
import { sites } from "@/lib/service";
import { addPayeeAction, agreementAction, renamePayeeAction } from "../../actions";
import { Actions, ButtonLink, Empty, Facts, Field, Hero, Notice, Row, Rows, Section } from "../../ui/basics";
import { Form } from "../../ui/form";
import { SheetButton, SheetRow } from "../../ui/sheet";
import { join, share, shortDay } from "../../ui/text";
const WHO = Object.entries(DETAILS).filter(([, x]) => x.payee);
export default async function OwedPage() {
  const u = await requireOffice(), d = await db(), [list, all] = await Promise.all([owed(d, u), sites(d, u)]), total = list.reduce((t, p) => t + p.left, 0), held = list.reduce((t, p) => t + p.held, 0);
  const add = <SheetButton icon="plus" label="Add name" title="Add a name"><Form action={addPayeeAction} button="Add name"><Field label="Kind"><select name="kind" defaultValue="subcontractor">{WHO.map(([k, x]) => <option key={k} value={k}>{x.who}</option>)}</select></Field><Field label="Person or company name"><input name="name" maxLength={60} placeholder="Kumar Electricals" required /></Field></Form></SheetButton>;
  if (!list.length) return <Empty icon="user" title="No names yet" action={add}>Vendors, workers and subcontractors you name on payments, cash and bills show up here.</Empty>;
  return <div className="narrow"><Hero label="Left to pay" value={inr(total)} note={held > 0 ? `${inr(held)} more is held back until work is finished.` : "Agreed amounts not fully paid, wages and unpaid bills."}><Actions>{add}</Actions></Hero>
    {WHO.map(([k, x]) => { const l = list.filter((p) => p.kind === k); return l.length > 0 && <Section key={k} title={x.who}><Rows>{l.map((p) => <One key={p.id} firm={u.firm} p={p} sites={all.filter((s) => s.active)} />)}</Rows></Section>; })}</div>;
}
function One({ firm, p, sites }: { firm: string; p: Owed; sites: { id: number; name: string }[] }) {
  const free = sites.filter((s) => !p.sites.some((x) => x.siteId === s.id && x.agreed !== null)), deal = DETAILS[p.kind].agreed;
  return <SheetRow row={{ title: p.name, meta: p.paid > 0 ? `${inr(p.paid)} paid so far` : "Nothing paid yet", end: p.left > 0 && inr(p.left), pill: p.over > 0 && `${inr(p.over)} over`, tone: "warning" }} title={p.name} sub={p.left > 0 ? `${inr(p.left)} left to pay` : p.over > 0 ? `Paid ${inr(p.over)} more than agreed` : "Nothing left to pay"}>
    {p.waiting > 0 && <Notice tone="warning">{inr(p.waiting)} more was paid in cash and is waiting for you to check. It is not counted yet.</Notice>}
    {p.wage && <Section title="Daily wages" more={<ButtonLink variant="text" href="/wages">See days</ButtonLink>}><Facts items={[["Earned", inr(p.wage.earned)], p.wage.before > 0 && ["Earlier advance", inr(p.wage.before)], ["Paid", inr(p.wage.paid)], [p.wage.left < 0 ? "Advance with them" : "Left to pay", inr(Math.abs(p.wage.left)), "total"]]} /></Section>}
    {p.sites.map((s) => <Section key={s.siteId} title={s.site}><Site s={s} />{s.agreed !== null && deal && <SheetButton variant="text" label="Change agreed amount" title="Change agreed amount" sub={`${p.name}, ${s.site}`}><Agree id={p.id} site={s} /></SheetButton>}</Section>)}
    {p.last.length > 0 && <Section title="Latest payments"><Rows>{p.last.map((l, i) => <Row key={i} title={inr(l.amount)} meta={join(shortDay(l.date), l.site, l.cash ? "Cash" : "Bank")} />)}</Rows></Section>}
    {(p.paid > 0 || p.left > 0) && <Actions><ButtonLink href={share(owedText(firm, p))}>Send balance on WhatsApp</ButtonLink></Actions>}
    {deal && free.length > 0 && <SheetButton label={free.length < sites.length ? "Add for another site" : "Add agreed amount"} title="Add agreed amount" sub={`The full price for ${p.name}'s work at one site.`}><Agree id={p.id} sites={free} /></SheetButton>}
    <SheetButton variant="text" label="Edit name" title="Edit name" sub="The new name shows on past payments too."><Form action={renamePayeeAction} button="Save name"><input type="hidden" name="id" value={p.id} /><Field label="Person or company name"><input name="name" defaultValue={p.name} maxLength={60} required /></Field></Form></SheetButton></SheetRow>;
}
const Site = ({ s }: { s: SiteOwed }) => <Facts items={[s.agreed !== null && ["Agreed", inr(s.agreed)], s.agreed !== null && s.earned > 0 && ["Extra daily work", inr(s.earned)], s.before > 0 && ["Paid before this app", inr(s.before)], s.bank > 0 && ["Paid from bank", inr(s.bank)], s.cash > 0 && ["Paid in cash", inr(s.cash)], s.held > 0 && [`Held back, ${s.holdPct}% until finished`, inr(s.held)], s.bills > 0 && [s.agreed === null ? "Unpaid bills" : "Unpaid bills, part of agreed", inr(s.bills)], (s.agreed !== null || s.bills > 0) && [s.left < 0 ? "Paid over" : "Left to pay", inr(Math.abs(s.left)), "total"]]} />;
const Agree = ({ id, site, sites = [] }: { id: number; site?: SiteOwed; sites?: { id: number; name: string }[] }) => <Form action={agreementAction} button="Save agreed amount"><input type="hidden" name="id" value={id} />
  {site ? <input type="hidden" name="site" value={site.siteId} /> : <Field label="Site"><select name="site" required>{sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>}
  <Field label="Agreed amount ₹" hint={site && "Leave empty to remove it."}><input name="amount" inputMode="decimal" defaultValue={site ? site.agreed! / 100 : undefined} required={!site} /></Field>
  <Field label="Hold back until the work is finished" hint={site?.holdPct ? "Choose nothing when the work is finished, and it becomes payable." : undefined}><select name="hold" defaultValue={site?.holdPct ?? 0}><option value="0">Nothing</option><option value="5">5%</option><option value="10">10%</option></select></Field>
  <Field label="Already paid before (optional) ₹" hint="Only payments that are not in Site Money."><input name="before" inputMode="decimal" defaultValue={site?.before ? site.before / 100 : undefined} /></Field></Form>;
