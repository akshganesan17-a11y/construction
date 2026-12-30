import { requireReader } from "@/lib/session";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { bills, today } from "@/lib/cash";
import { goodMonth } from "@/lib/gst";
import { inr } from "@/lib/money";
import { day, monthName } from "@/lib/output";
import { report } from "@/lib/service";
import { Actions, ButtonLink, Facts, Hero, Rows, Section, Tabs } from "../../ui/basics";
import { SheetRow } from "../../ui/sheet";
import { join, nice, share, shortDay } from "../../ui/text";
const back = (m: string, n: number) => { const d = new Date(m + "-01T00:00:00Z"); d.setUTCMonth(d.getUTCMonth() - n); return d.toISOString().slice(0, 7); };
/** The auditor's home: look, download and ask. Nothing here changes anything. */
export default async function Books({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const u = await requireReader(); if (u.role !== "auditor") redirect("/report");
  const d = await db(), month = goodMonth((await searchParams).month), now = today().slice(0, 7), end = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).toISOString().slice(0, 10), last = end > today() ? today() : end;
  const [r, all] = await Promise.all([report(d, u, `${month}-01`, last), bills(d, u, false)]), list = all.filter((b) => b.date.startsWith(month) && (!b.closed || b.paidAlready || b.paid > 0)), cash = r.sites.reduce((t, s) => t + s.cash, 0);
  const lacks = (b: (typeof list)[number]) => b.kind === "payable" && [!b.photoId && "photo", b.gst > 0 && !b.gstin && "GSTIN"].filter(Boolean).join(" and ");
  return <div className="narrow"><Tabs label="Month" items={[2, 1, 0].map((n) => ({ text: monthName(back(now, n)).split(" ")[0].slice(0, 3), href: `/books?month=${back(now, n)}`, on: back(now, n) === month }))} />
    <Hero label="Paid from bank" value={inr(r.moneyOut)} note={`${u.firm}, ${monthName(month)}`}><Actions><ButtonLink variant="primary" away href={`/export?from=${month}-01&to=${last}`}>Download Excel</ButtonLink><ButtonLink href={`/gst?month=${month}`}>See GST</ButtonLink></Actions></Hero>
    <Facts items={[["Received in bank", inr(r.moneyIn)], ["Paid in cash at sites", inr(cash)], r.openValue > 0 && ["Bank payments not explained yet", inr(r.openValue)]]} />
    <Section title="Bills">{list.length ? <Rows>{list.map((b) => <SheetRow key={b.id} row={{ title: nice(b.party), meta: join(shortDay(b.date), b.kind === "receivable" ? "Client bill" : b.site), end: inr(b.amount), pill: lacks(b) && `No ${lacks(b)}`, tone: "warning" }} title={inr(b.amount)} sub={nice(b.party)}>
      <Facts items={[["Bill date", day(b.date)], b.billNo && ["Bill number", b.billNo], ["Site", b.site], b.note && ["Items or note", b.note], b.gst > 0 && ["GST", inr(b.gst)], b.gstin && ["GSTIN", b.gstin], b.hsn && ["HSN or SAC", b.hsn]]} />
      <Actions>{b.photoId && <ButtonLink away href={`/photo/${b.photoId}`}>See bill photo</ButtonLink>}<ButtonLink href={share([`About the bill from ${b.party}, ${day(b.date)}, ${inr(b.amount)}${b.billNo ? `, number ${b.billNo}` : ""}:`, lacks(b) ? `Please send the ${lacks(b)}.` : ""].join("\n"))}>Ask on WhatsApp</ButtonLink></Actions></SheetRow>)}</Rows> : <p className="quiet">No bills entered for this month.</p>}</Section></div>;
}
