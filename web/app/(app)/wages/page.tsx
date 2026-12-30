import { requireOffice } from "@/lib/session";
import { db } from "@/lib/db";
import { today } from "@/lib/cash";
import { inr } from "@/lib/money";
import { owed, type Owed } from "@/lib/owed";
import { payees, sites } from "@/lib/service";
import { daysAgo, firstDay, work, type Work } from "@/lib/wages";
import { advanceAction, rateAction } from "../../actions";
import { Actions, ButtonLink, Empty, Facts, Field, Hero, Notice, Row, Rows, Section } from "../../ui/basics";
import { Form } from "../../ui/form";
import { SheetButton, SheetRow } from "../../ui/sheet";
import { count, join, shortDay } from "../../ui/text";
import { Mark } from "../mark";
export default async function Wages() {
  const u = await requireOffice(), d = await db(), [all, past, ss, names] = await Promise.all([owed(d, u), work(d, u), sites(d, u), payees(d, u)]), live = ss.filter((s) => s.active);
  const list = all.filter((p) => p.wage).sort((x, y) => y.wage!.left - x.wage!.left), fixed = all.filter((p) => p.kind === "labour" && p.sites.some((s) => s.agreed !== null)), missing = list.filter((p) => p.wage!.noRate > 0);
  const mark = live.length ? <SheetButton variant="primary" icon="plus" label="Mark workers" title="Who worked?"><Mark office sites={live.map((s) => ({ id: s.id, name: s.name }))} today={today()} first={firstDay(u)} past={past} names={names.filter((n) => n.kind === "labour").map((n) => n.name)} /></SheetButton> : <ButtonLink variant="primary" href="/setup">Add a site</ButtonLink>;
  const week=daysAgo(6);
  const summaries=list.map(p=>{
    const days=past.filter(w=>w.date>=week && w.payeeId===p.id && !p.sites.some(s=>s.siteId===w.siteId && s.agreed!==null));
    const earned=days.reduce((n,w)=>n+Math.round(w.count*(w.rate??0)),0);
    const balance=p.wage!.left;
    const message=[u.firm,p.name,shortDay(week)+" – "+shortDay(today()),...days.map(w=>[shortDay(w.date),w.site,w.item,w.count+" × "+inr(w.rate??0)].join(" · ")),"Earned this week "+inr(earned),(balance<0?"Advance remaining ":"Total due to date ")+inr(Math.abs(balance))].join("\n");
    return {p,days,earned,message};
  }).filter(r=>r.days.length);
  if (!list.length && !fixed.length) return <Empty icon="calendar" title="No workers marked yet" action={mark}>Mark who worked each day. On Saturday you will see what to pay each person, after advances.</Empty>;
  return <div className="narrow"><Hero label="Wages to pay" value={inr(list.reduce((t, p) => t + Math.max(0, p.wage!.left), 0))} note="Days worked, less advances and payments."><Actions>{mark}</Actions></Hero>
    {missing.length > 0 && <Notice tone="warning">No daily rate for {missing.map((p) => p.name).join(", ")}. Those days are not counted yet. Open the name to set it.</Notice>}
    {summaries.length>0 && <Section title="Last 7 days"><Rows>{summaries.map(({p,days,earned,message})=><SheetRow key={p.id} title={p.name} sub={shortDay(week)+" – "+shortDay(today())} row={{title:p.name,meta:"Earned this week",end:p.wage!.noRate?"Check rates":inr(earned)}}>
      <Rows>{days.map(w=><Row key={w.id} title={w.site} meta={join(shortDay(w.date),w.item)} end={w.rate===null?"No rate":w.count+" × "+inr(w.rate)}/>)}</Rows>
      {p.wage!.noRate || p.waiting ? <Notice tone="warning">Resolve missing rates and pending payments before sharing.</Notice>:<>
        <Facts items={[["Week earned",inr(earned)],[p.wage!.left<0?"Advance remaining":"Total due to date",inr(Math.abs(p.wage!.left))]]}/>
        <ButtonLink variant="primary" href={"https://wa.me/?text="+encodeURIComponent(message)}>Share on WhatsApp</ButtonLink></>}
    </SheetRow>)}</Rows></Section>}
    {list.length > 0 && <Section title="Daily wages"><Rows>{list.map((p) => <One key={p.id} p={p} days={past.filter((w) => w.payeeId === p.id)} />)}</Rows></Section>}
    {fixed.length > 0 && <Section title="Fixed price"><Rows>{fixed.flatMap((p) => p.sites.filter((s) => s.agreed !== null).map((s) => <Row key={`${p.id}-${s.siteId}`} href="/owed" title={p.name} meta={`${s.site} · Agreed ${inr(s.agreed!)}`} end={inr(Math.max(0, s.left))} />))}</Rows></Section>}</div>;
}
function One({ p, days }: { p: Owed; days: Work[] }) {
  const w = p.wage!, types = [...new Set(days.map((x) => x.item))], rate = (item: string) => days.find((x) => x.item === item)!.rate;
  return <SheetRow row={{ title: p.name, meta: `${count(w.days, "day")} of work since ${shortDay(w.since)}`, end: w.left > 0 && inr(w.left), pill: w.noRate > 0 ? "No rate" : w.left < 0 && `${inr(-w.left)} advance`, tone: "warning" }} title={p.name} sub={w.left > 0 ? `${inr(w.left)} to pay` : w.left < 0 ? `Has ${inr(-w.left)} as advance` : "Nothing to pay"}>
    {p.waiting > 0 && <Notice tone="warning">{inr(p.waiting)} more was paid in cash and is waiting for you to check. It is not taken off yet.</Notice>}
    <Facts items={[[`Earned, ${count(w.days, "day")} of work`, inr(w.earned)], w.before > 0 && ["Earlier advance", `−${inr(w.before)}`], [`Paid since ${shortDay(w.since)}`, `−${inr(w.paid)}`], [w.left < 0 ? "Advance with them" : "Left to pay", inr(Math.abs(w.left)), "total"]]} />
    {w.left > 0 && <Notice tone="info">Pay from your bank or in cash as usual. When you put the payment under {p.name}, it comes off here.</Notice>}
    {days.length > 0 && <Section title="Days worked"><Rows>{days.slice(0, 14).map((x) => <Row key={x.id} title={shortDay(x.date)} meta={join(x.item, x.site, `Marked by ${x.by}`)} end={x.rate === null ? "No rate" : inr(x.count * x.rate)}><small>{x.count === 0.5 ? "Half day" : x.count === 1 ? "Full day" : `${x.count} people`}</small></Row>)}</Rows></Section>}
    {types.map((t) => <SheetButton key={t} label={rate(t) === null ? `Set daily rate${t && ` for ${t.toLowerCase()}`}` : `Change ${t.toLowerCase() || "daily"} rate, ${inr(rate(t)!)}`} title="Daily rate" sub={join(p.name, t)}><Form action={rateAction} button="Save rate"><input type="hidden" name="id" value={p.id} /><input type="hidden" name="item" value={t} /><Field label="Rate for one person, one day ₹"><input name="rate" inputMode="decimal" defaultValue={rate(t) === null ? undefined : rate(t)! / 100} required /></Field><Field label="Starting from" hint="Days before this keep their old rate."><input type="date" name="from" defaultValue={today()} required /></Field></Form></SheetButton>)}
    <SheetButton variant="text" label="Earlier advance" title="Earlier advance" sub={`Payments before ${shortDay(w.since)}, their first marked day, are not counted.`}><Form action={advanceAction} button="Save advance"><input type="hidden" name="id" value={p.id} /><Field label="Advance they still had on that day ₹"><input name="amount" inputMode="decimal" defaultValue={w.before / 100 || undefined} /></Field></Form></SheetButton></SheetRow>;
}
