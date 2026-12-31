import { requireOffice } from "@/lib/session";
import { db } from "@/lib/db";
import { accounts, latestDate, openCount, report, sites } from "@/lib/service";
import { bills, cashEntries, pendingTotals, positions, today } from "@/lib/cash";
import { held } from "@/lib/mail";
import { money } from "@/lib/payday";
import { day } from "@/lib/output";
import { inr } from "@/lib/money";
import { Actions, ButtonLink, Empty, Facts, Hero, Meter, Notice, PageHead, Row, Rows, Section } from "../ui/basics";
import { count, nice } from "../ui/text";
import { shift } from "./range";
const SHOW = 4;
export default async function Home() {
  const u = await requireOffice(), d = await db();
  const openBills = bills(d, u);
  const [totals, o, bl, ps, wait, last, ss, acc, texts, m] = await Promise.all([pendingTotals(d, u), openCount(d, u), openBills, positions(d, u, openBills), cashEntries(d, u, { pending: true, limit: 200 }), latestDate(d, u), sites(d, u), accounts(d, u), held(d, u), money(d, u)]);
  if (!last) {
    const steps = [{ href: "/setup", t: "Add your sites", s: "The jobs you are working on now", ok: ss.length > 0 }, { href: "/setup", t: "Add your bank account", s: "A name and the last 4 digits", ok: acc.length > 0 }, { href: "/upload", t: "Upload a bank statement", s: "Excel, CSV or PDF from your bank", ok: false }];
    const next = steps.find((s) => !s.ok)!;
    return <div className="narrow"><PageHead title={`Welcome, ${u.name.split(" ")[0]}`}>Start with a bank statement or record spending directly.</PageHead><Rows>{steps.map((s) => <Row key={s.t} href={s.href} title={s.t} meta={s.s} pill={s.ok && "Done"} tone="success" />)}</Rows><Actions><ButtonLink variant="primary" href={next.href}>{next.t}</ButtonLink>{ss.length>0 && <ButtonLink href="/cash">Record cash instead</ButtonLink>}</Actions></div>;
  }
  const r = await report(d, u, shift(last, -6), last), sum = (k: string) => bl.filter((b) => b.kind === k).reduce((t, b) => t + b.left, 0);
  const asks = wait.filter((c) => c.kind === "request"), late = bl.filter((b) => b.overdue), now = today();
  const days = (due: string) => count(Math.round((Date.parse(now) - Date.parse(due)) / 864e5), "day");
  const checkSum = inr(totals.spending), live = ps.filter((p) => p.active);
  const lead = o.count ? "payments" : totals.expenses ? "cash" : "clear";
  return <div className="two"><div>
    {lead === "payments" ? <Hero label={`${count(o.count, "payment")} to explain`} value={inr(o.value)} note={`Not linked to a reason yet. Records up to ${day(last)}.`}><Actions><ButtonLink variant="primary" href="/explain">Explain payments</ButtonLink><ButtonLink href="/upload" icon="upload">Upload statement</ButtonLink></Actions></Hero>
      : lead === "cash" ? <Hero label={`${count(totals.expenses, "cash expense")} to check`} value={checkSum} note="Bank payments are all explained."><Actions><ButtonLink variant="primary" href="/cash">Check expenses</ButtonLink><ButtonLink href="/upload" icon="upload">Upload statement</ButtonLink></Actions></Hero>
      : <Hero label={`Records up to ${day(last)}`} value="All caught up" note="Every payment is explained and checked."><Actions><ButtonLink variant="primary" href="/upload" icon="upload">Upload newer statement</ButtonLink></Actions></Hero>}
    {o.flagged > 0 && <div className="actions"><Notice tone="error">{count(o.flagged, "payment")} marked as not yours. Check with your bank.</Notice></div>}
    <Section title="If you pay everyone today" more={<ButtonLink variant="text" href="/owed">Who you pay</ButtonLink>}>
      <Facts items={[...m.banks.filter((b) => b.balance !== null).map((b) => [b.name, inr(b.balance!)] as [string, string]), m.cash !== 0 && ["Cash with supervisors", inr(m.cash)], ["You owe", `−${inr(m.owe)}`], m.after !== null && [m.after < 0 ? "You are short by" : "Left after paying", inr(Math.abs(m.after)), "total"]]} />
      {m.after === null && <Actions><ButtonLink href="/setup">Add your bank balance</ButtonLink></Actions>}
      {m.owe > 0 && <p className="quiet">{["“You owe” counts agreed prices in full, even if the work is not finished.", m.held > 0 && `${inr(m.held)} more is held back until work is finished.`, o.count > 0 && "Explain your payments first, so what you owe is right."].filter(Boolean).join(" ")}</p>}</Section>
    <Section title="Waiting for you">{texts.length || asks.length || late.length || (totals.expenses > 0 && lead !== "cash") ? <Rows>
      {texts.map((x) => <Row key={`t${x.id}`} href="/emails" title={`Check ${inr(x.amount)} received`} meta={x.party !== "Unknown" ? `From ${nice(x.party)}, by text message` : "By text message"} pill="SMS" tone="warning" />)}
      {asks.map((c) => <Row key={c.id} href="/cash" title={`${c.person} asked for ${inr(c.amount)}`} meta={c.note || "Site cash"} pill="Cash" />)}
      {totals.expenses > 0 && lead !== "cash" && <Row href="/cash" title={`Check ${count(totals.expenses, "cash expense")}`} meta={checkSum} pill="Cash" />}
      {late.slice(0, SHOW).map((b) => <Row key={`b${b.id}`} href="/bills" title={b.kind === "payable" ? `Pay ${nice(b.party)} ${inr(b.left)}` : `${nice(b.party)} owes ${inr(b.left)}`} meta={b.site} pill={`${days(b.due!)} late`} tone="error" />)}
      {late.length > SHOW && <Row href="/bills" title={`${late.length - SHOW} more late bills`} />}</Rows> : <p className="quiet">Nothing else is waiting.</p>}</Section>
  </div><div>
    <Section title="Sites" more={live.length > 0 && <ButtonLink variant="text" href="/sites">See all</ButtonLink>}>{live.length ? <Rows>{live.slice(0, SHOW).map((p) => <Row key={p.id} href="/sites" title={p.name} end={inr(p.cost)}>{p.budgetPct !== null ? <><Meter pct={p.budgetPct} label={`${p.budgetPct}% of budget used`} /><small>{p.budgetPct}% of {inr(p.budget!)} budget</small></> : <small>Spent so far. No budget set.</small>}</Row>)}</Rows> : <Empty icon="sites" title="No sites yet" action={<ButtonLink href="/setup">Add a site</ButtonLink>} />}</Section>
    <Section title="Right now" more={<ButtonLink variant="text" href="/report">Open report</ButtonLink>}><Facts items={[["Clients owe you", inr(sum("receivable"))], ["Bills to pay", inr(sum("payable"))], ["Bank in, last 7 days", inr(r.moneyIn)], ["Bank out, last 7 days", inr(r.moneyOut)]]} /></Section>
  </div></div>;
}
