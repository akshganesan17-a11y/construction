import { requireReader } from "@/lib/session";
import { db } from "@/lib/db";
import { today, type Bill } from "@/lib/cash";
import { goodMonth, gst, type GstLine } from "@/lib/gst";
import { inr } from "@/lib/money";
import { day, gstText, monthName } from "@/lib/output";
import { closeBillAction } from "../../actions";
import { Actions, ButtonLink, Empty, Facts, Hero, Notice, PageHead, Rows, Section, Tabs } from "../../ui/basics";
import { Form } from "../../ui/form";
import { SheetButton, SheetRow } from "../../ui/sheet";
import { count, join, nice, share, shortDay } from "../../ui/text";
const back = (m: string, n: number) => { const d = new Date(m + "-01T00:00:00Z"); d.setUTCMonth(d.getUTCMonth() - n); return d.toISOString().slice(0, 7); };
export default async function GstPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const u = await requireReader(), month = goodMonth((await searchParams).month), g = await gst(await db(), u, month), now = today().slice(0, 7), last = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).toISOString().slice(0, 10);
  const short = (m: string) => new Date(m + "-01T00:00:00Z").toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" });
  const tabs = <Tabs label="Month" items={[2, 1, 0].map((n) => ({ text: short(back(now, n)), href: `/gst?month=${back(now, n)}`, on: back(now, n) === month }))} />;
  if (!g.bills.length) return <><PageHead title="GST">{monthName(month)}</PageHead>{tabs}<Empty icon="bills" title="No GST bills this month" action={u.role !== "auditor" && <ButtonLink variant="primary" href="/bills">Go to bills</ButtonLink>}>Add a bill and open “GST on this bill”. It is then counted here.</Empty></>;
  const Side = ({ kind, title, rates }: { kind: Bill["kind"]; title: string; rates: GstLine[] }) => rates.length > 0 && <Section title={title}>
    <Facts items={rates.map((r) => [`${r.rate === null ? "Mixed rates" : `${r.rate}%`} on ${inr(r.value)}`, inr(r.gst)])} />
    <Rows>{g.bills.filter((b) => b.kind === kind).map((b) => <SheetRow key={b.id} row={{ title: nice(b.party), meta: join(shortDay(b.date), b.billNo && `Bill ${b.billNo}`), end: inr(b.gst), pill: kind === "payable" && !b.gstin && "No GSTIN", tone: "warning" }} title={`${inr(b.gst)} GST`} sub={nice(b.party)}>
      <Facts items={[["Bill date", day(b.date)], b.billNo && ["Bill number", b.billNo], ["Site", b.site], ["Before GST", inr(b.amount - b.gst)], [b.gstRate === null ? "GST, mixed rates" : `GST at ${b.gstRate}%`, inr(b.gst)], ...(b.interstate ? [["IGST", inr(b.gst)] as [string, string]] : [["CGST", inr(Math.floor(b.gst / 2))], ["SGST", inr(b.gst - Math.floor(b.gst / 2))]] as [string, string][]), b.gstin && ["GSTIN", b.gstin], b.hsn && ["HSN or SAC", b.hsn], ["Bill amount", inr(b.amount), "total"]]} />
      {b.photoId && <Actions><ButtonLink away href={`/photo/${b.photoId}`}>See bill photo</ButtonLink></Actions>}{b.paidAlready && u.role !== "auditor" && <SheetButton variant="text" label="Remove this bill" title="Remove this bill?" sub="Its GST will no longer count."><Form action={closeBillAction} variant="danger" button="Remove bill" done="Bill removed"><input type="hidden" name="id" value={b.id} /></Form></SheetButton>}</SheetRow>)}</Rows></Section>;
  return <div className="narrow">{tabs}<Hero label={g.net < 0 ? "GST credit" : "GST to pay"} value={inr(Math.abs(g.net))} note={monthName(month)}><Actions><ButtonLink variant="primary" href={share(gstText(u.firm, g))}>{u.role === "auditor" ? "Share summary" : "Send to auditor"}</ButtonLink><ButtonLink away href={`/export?from=${month}-01&to=${last > today() ? today() : last}`}>Download Excel</ButtonLink></Actions></Hero>
    <Facts items={[["GST on client bills", inr(g.output)], ["GST on bills you pay", `−${inr(g.input)}`], [g.net < 0 ? "Credit" : "To pay", inr(Math.abs(g.net)), "total"]]} />
    {g.noGstin > 0 && <Notice tone="warning">{count(g.noGstin, "bill")} without the supplier’s GSTIN. Your auditor may not be able to claim that GST.</Notice>}
    <Side kind="receivable" title="Client bills" rates={g.outRates} /><Side kind="payable" title="Bills you pay" rates={g.inRates} />
    {g.byHsn.some((h) => h.hsn) && <Section title="Purchases by HSN code"><Facts items={g.byHsn.map((h) => [`${h.hsn || "No code"} on ${inr(h.value)}`, inr(h.gst)])} /></Section>}
    <p className="quiet">Only bills entered in Site Money with GST are counted. This is a summary for your auditor, not a GST return.</p></div>;
}
