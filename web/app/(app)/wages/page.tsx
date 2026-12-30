import { requireOffice } from "@/lib/session";
import { db } from "@/lib/db";
import { today } from "@/lib/cash";
import { inr } from "@/lib/money";
import { owed, type Owed } from "@/lib/owed";
import { payees, sites } from "@/lib/service";
import { payoutText, slipText } from "@/lib/output";
import { earned, firstDay, otTimes, work, type Work } from "@/lib/wages";
import { DAYS, payday, week } from "@/lib/payday";
import { advanceAction, overtimeAction, paydayAction, rateAction } from "../../actions";
import { Actions, ButtonLink, Empty, Facts, Field, Hero, Notice, Row, Rows, Section } from "../../ui/basics";
import { Form } from "../../ui/form";
import { SheetButton, SheetRow } from "../../ui/sheet";
import { count, join, share, shortDay } from "../../ui/text";
import { Mark } from "../mark";
import { Pay } from "./pay";
export default async function Wages() {
  const u = await requireOffice(), d = await db(), [all, past, ss, names, times, pay] = await Promise.all([owed(d, u), work(d, u), sites(d, u), payees(d, u), otTimes(d, u), payday(d, u)]), live = ss.filter((s) => s.active);
  const list = all.filter((p) => p.wage).sort((x, y) => y.wage!.left - x.wage!.left), fixed = all.filter((p) => p.kind === "labour" && p.sites.some((s) => s.agreed !== null)), missing = list.filter((p) => p.wage!.noRate > 0);
  const mark = live.length ? <SheetButton variant="primary" icon="plus" label="Mark workers" title="Who worked?"><Mark office sites={live.map((s) => ({ id: s.id, name: s.name }))} today={today()} first={firstDay(u)} past={past} names={names.filter((n) => n.kind === "labour").map((n) => n.name)} /></SheetButton> : <ButtonLink variant="primary" href="/setup">Add a site</ButtonLink>;
  const days = week(today(), pay), people = list.filter((p) => p.wage!.left > 0 || past.some((w) => w.payeeId === p.id && w.date >= days[0])).filter((p) => p.wage!.earned > 0).map((p) => ({ id: p.id, name: p.name, left: p.wage!.left, days: `${count(past.filter((w) => w.payeeId === p.id && w.date >= days[0]).reduce((t, w) => t + w.count, 0), "day")} this week` }));
  if (!list.length && !fixed.length) return <Empty icon="calendar" title="No workers marked yet" action={mark}>Mark who worked each day. On Saturday you will see what to pay each person, after advances.</Empty>;
  return <div className="narrow"><Hero label="Wages to pay" value={inr(list.reduce((t, p) => t + Math.max(0, p.wage!.left), 0))} note={`Days worked, less advances and payments. Payday is ${days[6] === today() ? "today" : `${DAYS[pay]}, ${shortDay(days[6])}`}.`}><Actions>{mark}{people.length > 0 && <SheetButton label="Pay wages" title="Pay wages" sub="In cash. Change an amount to pay less, or to give an advance."><Pay key={people.map((p) => p.id + ":" + p.left).join()} people={people} /></SheetButton>}{list.some((p) => p.wage!.left > 0) && <ButtonLink href={share(payoutText(u.firm, today(), list))}>Share list on WhatsApp</ButtonLink>}<ButtonLink href="/wages/print">Sheet to sign</ButtonLink></Actions></Hero>
    {missing.length > 0 && <Notice tone="warning">No daily rate for {missing.map((p) => p.name).join(", ")}. Those days are not counted yet. Open the name to set it.</Notice>}
    {list.length > 0 && <Section title="Daily wages"><Rows>{list.map((p) => <One key={p.id} firm={u.firm} p={p} days={past.filter((w) => w.payeeId === p.id)} />)}</Rows></Section>}
    {fixed.length > 0 && <Section title="Fixed price"><Rows>{fixed.flatMap((p) => p.sites.filter((s) => s.agreed !== null).map((s) => <Row key={`${p.id}-${s.siteId}`} href="/owed" title={p.name} meta={`${s.site} · Agreed ${inr(s.agreed!)}`} end={inr(Math.max(0, s.left))} />))}</Rows></Section>}
    <SheetButton variant="text" icon="calendar" label={`Payday, ${DAYS[pay]}`} title="Payday" sub="The week of work ends on this day."><Form action={paydayAction} button="Save payday"><Field label="You pay wages on"><select name="day" defaultValue={pay}>{DAYS.map((x, i) => <option key={x} value={i}>{x}</option>)}</select></Field></Form></SheetButton>
    <SheetButton variant="text" icon="setup" label="Overtime pay" title="Overtime pay" sub="A day is 8 hours. This is what one extra hour is worth, for days marked from now on."><Form action={overtimeAction} button="Save overtime pay"><Field label="One extra hour pays"><select name="times" defaultValue={times}><option value="1">The same as a normal hour</option><option value="1.5">One and a half times</option><option value="2">Double</option></select></Field></Form></SheetButton></div>;
}
function One({ firm, p, days }: { firm: string; p: Owed; days: Work[] }) {
  const w = p.wage!, types = [...new Set(days.map((x) => x.item))], rate = (item: string) => days.find((x) => x.item === item)!.rate;
  return <SheetRow row={{ title: p.name, meta: `${count(w.days, "day")} of work since ${shortDay(w.since)}`, end: w.left > 0 && inr(w.left), pill: w.noRate > 0 ? "No rate" : w.left < 0 && `${inr(-w.left)} advance`, tone: "warning" }} title={p.name} sub={w.left > 0 ? `${inr(w.left)} to pay` : w.left < 0 ? `Has ${inr(-w.left)} as advance` : "Nothing to pay"}>
    {p.waiting > 0 && <Notice tone="warning">{inr(p.waiting)} more was paid in cash and is waiting for you to check. It is not taken off yet.</Notice>}
    <Facts items={[[`Earned, ${count(w.days, "day")} of work`, inr(w.earned)], w.before > 0 && ["Earlier advance", `−${inr(w.before)}`], [`Paid since ${shortDay(w.since)}`, `−${inr(w.paid)}`], [w.left < 0 ? "Advance with them" : "Left to pay", inr(Math.abs(w.left)), "total"]]} />
    {w.left > 0 && <Notice tone="info">Paid in cash? Use “Pay wages”. For UPI, put the bank payment under {p.name} and it comes off here.</Notice>}
    {days.length > 0 && <Section title="Days worked"><Rows>{days.slice(0, 14).map((x) => <Row key={x.id} title={shortDay(x.date)} meta={join(x.item, x.site, `Marked by ${x.by}`)} end={x.rate === null ? "No rate" : inr(earned(x))}><small>{x.count === 0.5 ? "Half day" : x.count === 1 ? "Full day" : `${x.count} people`}{x.ot > 0 && `, ${count(x.ot, "hour")} overtime`}</small></Row>)}</Rows></Section>}
    {days.length > 0 && <Actions><ButtonLink href={share(slipText(firm, p.name, w, days))}>Send slip on WhatsApp</ButtonLink></Actions>}
    {types.map((t) => <SheetButton key={t} label={rate(t) === null ? `Set daily rate${t && ` for ${t.toLowerCase()}`}` : `Change ${t.toLowerCase() || "daily"} rate, ${inr(rate(t)!)}`} title="Daily rate" sub={join(p.name, t)}><Form action={rateAction} button="Save rate"><input type="hidden" name="id" value={p.id} /><input type="hidden" name="item" value={t} /><Field label="Rate for one person, one day ₹"><input name="rate" inputMode="decimal" defaultValue={rate(t) === null ? undefined : rate(t)! / 100} required /></Field><Field label="Starting from" hint="Days before this keep their old rate."><input type="date" name="from" defaultValue={today()} required /></Field></Form></SheetButton>)}
    <SheetButton variant="text" label="Earlier advance" title="Earlier advance" sub={`Payments before ${shortDay(w.since)}, their first marked day, are not counted.`}><Form action={advanceAction} button="Save advance"><input type="hidden" name="id" value={p.id} /><Field label="Advance they still had on that day ₹"><input name="amount" inputMode="decimal" defaultValue={w.before / 100 || undefined} /></Field></Form></SheetButton></SheetRow>;
}
