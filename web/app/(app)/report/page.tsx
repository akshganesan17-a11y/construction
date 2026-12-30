import { requireOffice } from "@/lib/session";
import { db } from "@/lib/db";
import { latestDate, report } from "@/lib/service";
import { category } from "@/lib/categories";
import { day, reportText } from "@/lib/output";
import { inr } from "@/lib/money";
import { Actions, Button, ButtonLink, Empty, Facts, Field, Notice, PageHead, Row, Rows, Section, Tabs } from "../../ui/basics";
import { SheetButton } from "../../ui/sheet";
import { count, join } from "../../ui/text";
import { range, shift } from "../range";
export default async function ReportPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const u = await requireOffice(), d = await db(), q = await searchParams, last = await latestDate(d, u);
  if (!last) return <><PageHead title="Report" /><Empty icon="report" title="No report yet" action={<ButtonLink variant="primary" href="/upload">Upload statement</ButtonLink>}>Upload a bank statement and your first site report appears here.</Empty></>;
  const { from, to } = range(q, last, 7), r = await report(d, u, from, to), qs = `from=${from}&to=${to}`;
  const periods = [["Last 7 days", shift(last, -6), last], ["Week before", shift(last, -13), shift(last, -7)], ["This month", `${last.slice(0, 7)}-01`, last]];
  return <div className="narrow"><PageHead title="Report">{day(from)} to {day(to)}</PageHead>
    <Tabs label="Period" items={periods.map(([text, a, b]) => ({ text, href: `/report?from=${a}&to=${b}`, on: a === from && b === to }))} />
    <SheetButton key={qs} variant="text" icon="filter" label="Choose other dates" title="Choose dates"><form className="form"><div className="grid"><Field label="From"><input type="date" name="from" defaultValue={from} /></Field><Field label="To"><input type="date" name="to" defaultValue={to} /></Field></div><div className="sheet-foot"><Button type="submit" variant="primary">Show report</Button></div></form></SheetButton>
    <Facts items={[["Money in", <span key="i" className="in">{inr(r.moneyIn)}</span>], ["Money out", inr(r.moneyOut)], ["Not explained yet", `${inr(r.openValue)}${r.explainedPct === null ? "" : ` (${r.explainedPct}% explained)`}`]]} />
    <Actions><ButtonLink variant="primary" href={`https://wa.me/?text=${encodeURIComponent(reportText(u.firm, r))}`}>Share on WhatsApp</ButtonLink><ButtonLink away href={`/export?${qs}`}>Download Excel</ButtonLink><ButtonLink away href={`/export?${qs}&format=csv`}>Bank CSV</ButtonLink></Actions>
    {r.openCount > 0 && <Notice tone="warning">Site figures are incomplete. <a href="/explain">Explain {count(r.openCount, "payment")}</a></Notice>}
    {r.cashPending > 0 && <Notice tone="warning">{count(r.cashPending, "cash expense")} not counted yet. <a href="/cash">Check now</a></Notice>}
    <Section title="By site">{r.sites.length ? <Rows>{r.sites.map((s) => <Row key={s.siteId} href={`/payments?${qs}&site=${s.siteId}`} title={s.site} end={`${inr(s.paid)} paid`} meta={join(s.received > 0 && `Received ${inr(s.received)}`, ...Object.entries(s.byCategory).filter(([k]) => k !== "client").map(([k, v]) => `${category(k)!.label} ${inr(v)}`), s.cash > 0 && `${inr(s.cash)} of it in cash`)} />)}</Rows> : <p className="quiet">No site payments explained in these dates.</p>}</Section>
    {r.other.length > 0 && <Section title="Not linked to a site"><Facts items={r.other.map((o) => [category(o.category)!.label + (category(o.category)!.dir === "in" ? " (in)" : ""), inr(o.amount)])} /></Section>}
    <p className="quiet">Money in and out are bank totals. Paid includes accepted cash spending. Unpaid bills are not included, so this is not profit. See Sites for that.</p></div>;
}
