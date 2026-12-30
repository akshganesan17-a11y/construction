import * as XLSX from "@e965/xlsx";
import { category } from "./categories";
import { inr } from "./money";
import type { Report, Txn } from "./service";
import { earned, type Work } from "./wages";
import type { Owed, Wage } from "./owed";
import type { Gst } from "./gst";
import type { Bill, Cash } from "./cash";

export const day = (iso: string) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** Short enough to forward on WhatsApp. */
export function reportText(firm: string, r: Report): string {
  return [
    `*${firm}*`, `${day(r.from)} to ${day(r.to)}`, "",
    `Money in: ${inr(r.moneyIn)}`, `Money out: ${inr(r.moneyOut)}`,
    ...(r.openCount ? [`Needs details: ${r.openCount} payments, ${inr(r.openValue)}`] : ["All payments explained"]),
    ...r.sites.flatMap((s) => ["", `*${s.site}*`, `Received ${inr(s.received)} | Paid ${inr(s.paid)}`, ...(s.cash ? [`(${inr(s.cash)} of this in cash)`] : [])]),
    ...(r.cashPending ? ["", `${r.cashPending} cash expenses still to check`] : []),
    "", "Unpaid bills are not included, so this is not profit.",
  ].join("\n");
}

/** What to pay everyone today, to send to whoever hands out the money. */
export function payoutText(firm: string, date: string, list: Owed[]) {
  const due = list.filter((p) => (p.wage?.left ?? 0) > 0);
  return [`*${firm}*`, `Wages to pay, ${day(date)}`, "", ...due.map((p) => `${p.name}: ${inr(p.wage!.left)}`), "", `*Total: ${inr(due.reduce((t, p) => t + p.wage!.left, 0))}*`, "Advances already taken off."].join("\n");
}
const people = (w: Work) => `${w.count === 0.5 ? "half day" : w.count === 1 ? "full day" : `${w.count} people`}${w.ot ? ` + ${w.ot}h overtime` : ""}`;
/** One worker's own account. `days` is latest first, and may be shorter than everything they worked. */
export function slipText(firm: string, name: string, w: Wage, days: Work[]) {
  return [`*${firm}*`, name, "", ...days.slice(0, 14).reverse().map((x) => `${day(x.date)}, ${x.site}${x.item && `, ${x.item}`}: ${people(x)}${x.rate === null ? "" : `, ${inr(earned(x))}`}`), "",
    `Earned since ${day(w.since)}: ${inr(w.earned)}`, ...(w.before ? [`Earlier advance: -${inr(w.before)}`] : []), `Paid: -${inr(w.paid)}`, `*${w.left < 0 ? "Advance with you" : "Left to pay"}: ${inr(Math.abs(w.left))}*`].join("\n");
}
export function owedText(firm: string, p: Owed) {
  return [`*${firm}*`, `Account of ${p.name}`, ...p.sites.filter((s) => s.agreed !== null || s.bills > 0 || s.bank + s.cash > 0).flatMap((s) => ["", `*${s.site}*`, ...(s.agreed !== null ? [`Agreed: ${inr(s.agreed)}`] : []), ...(s.agreed !== null && s.earned ? [`Extra daily work: ${inr(s.earned)}`] : []),
    `Paid: ${inr(s.before + s.bank + s.cash)}`, ...(s.held ? [`Held until the work is finished: ${inr(s.held)}`] : []), ...(s.agreed !== null || s.bills > 0 ? [`${s.left < 0 ? "Paid over" : "Left to pay"}: ${inr(Math.abs(s.left))}`] : [])]), ...(p.wage ? ["", `Daily wages: ${p.wage.left < 0 ? `${inr(-p.wage.left)} advance` : `${inr(p.wage.left)} left to pay`}`] : []), "", `*Total left to pay: ${inr(p.left)}*`].join("\n");
}
export const askText = (firm: string, client: string, site: string, what: string, left: number, due: string | null) => [`Dear ${client},`, "", `For ${site}, this payment is due: ${what}.`, `*Amount: ${inr(left)}*`, ...(due ? [`Please pay by ${day(due)}.`] : []), "", "Thank you,", firm].join("\n");
export const extraText = (firm: string, client: string, site: string, what: string, amount: number) => [`Dear ${client || "Sir/Madam"},`, "", `Extra work at ${site}, not part of the contract: ${what}.`, `*Amount: ${inr(amount)}*`, "", "Please reply YES if we can go ahead.", "", firm].join("\n");
export const monthName = (m: string) => new Date(m + "-01T00:00:00Z").toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
export function gstText(firm: string, g: Gst) {
  const side = (title: string, l: Gst["inRates"]) => (l.length ? ["", `*${title}*`, ...l.map((x) => `${x.rate === null ? "Mixed rates" : `${x.rate}%`}: value ${inr(x.value)}, GST ${inr(x.gst)}`)] : []);
  return [`*${firm}*`, `GST for ${monthName(g.month)}`, "", `On sales (output): ${inr(g.output)}`, `On purchases (input): ${inr(g.input)}`, `*${g.net < 0 ? "Credit" : "To pay"}: ${inr(Math.abs(g.net))}*`, ...side("Sales", g.outRates), ...side("Purchases", g.inRates), "", "From the bills entered in Site Money. Please check before filing."].join("\n");
}

export function workbook(firm: string, r: Report, txns: Txn[], cash: Cash[], bills: Bill[], work: Work[] = []): Uint8Array {
  const rs = (p: number) => p / 100;
  const wb = XLSX.utils.book_new();
  const add = (name: string, rows: unknown[][], widths: number[]) => {
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws["!cols"] = widths.map((wch) => ({ wch }));
    XLSX.utils.book_append_sheet(wb, ws, name);
  };
  add("Summary", [
    [firm], [`${day(r.from)} to ${day(r.to)}`], [],
    ["Money in", rs(r.moneyIn)], ["Money out", rs(r.moneyOut)], ["Needs details", rs(r.openValue)], [],
    ["Site", "Received", "Paid", "Of which cash"], ...r.sites.map((s) => [s.site, rs(s.received), rs(s.paid), rs(s.cash)]), [],
    ...(r.other.length ? [["Not linked to a site"], ...r.other.map((o) => [category(o.category)!.label, rs(o.amount)]), []] : []),
    ["Money in and out are bank totals. Unpaid bills are on the Bills sheet."],
  ], [32, 16, 16, 16]);
  add("Transactions", [
    ["Date", "Bank account", "Party", "Description", "Reference", "Category", "Paid to", "Details", "Quantity", "Unit", "Site", "Money out", "Money in", "Note"],
    ...[...txns].reverse().flatMap((t) => (t.splits.length ? t.splits : [{ category: "", payee: "", item: "", qty: null, unit: "", site: "", amount: Math.abs(t.amount) }]).map((s) => [
      t.date, t.account, t.party, t.description, t.ref, s.category ? category(s.category)!.label : t.flagged ? "NOT RECOGNISED" : "NEEDS DETAILS", s.payee ?? "", s.item, s.qty, s.unit, s.site ?? "",
      t.amount < 0 ? rs(s.amount) : null, t.amount > 0 ? rs(s.amount) : null, t.note])),
  ], [12, 18, 26, 46, 18, 20, 24, 18, 10, 9, 18, 13, 13, 24]);
  add("Cash", [
    ["Date", "Person", "Type", "Category", "Paid to", "Site", "Amount", "Status", "Note"],
    ...cash.filter((c) => c.kind !== "request" && c.status !== "cancelled").reverse().map((c) => [c.date, c.person, { given: "Cash given", returned: "Cash returned", spent: "Spent", request: "" }[c.kind], c.category ? category(c.category)!.label : "", c.payee ?? "", c.site ?? "", rs(c.amount), { ok: "Accepted", pending: "To check", rejected: "Sent back", cancelled: "" }[c.status], c.note]),
  ], [12, 20, 14, 20, 24, 20, 13, 12, 34]);
  add("Bills", [
    ["Bill date", "Due", "Type", "Party", "Bill no.", "Site", "Category", "Amount", "Still due", "Status", "GST rate", "GST", "Amount before GST", "GSTIN", "HSN or SAC"],
    ...bills.map((b) => [b.date, b.due ?? "", b.kind === "payable" ? "To pay" : "From client", b.party, b.billNo, b.site, category(b.category)!.label, rs(b.amount), rs(b.left), b.paidAlready ? "Paid before entry" : b.closed ? "Closed" : b.left ? "Open" : "Settled", b.gst ? (b.gstRate === null ? "Mixed" : `${b.gstRate}%`) : "", b.gst ? rs(b.gst) : null, b.gst ? rs(b.amount - b.gst) : null, b.gstin, b.hsn]),
  ], [12, 12, 12, 26, 14, 20, 18, 13, 13, 16, 9, 12, 18, 18, 12]);
  add("Wages", [["Date", "Worker", "Type", "Site", "People or days", "Overtime hours", "Daily rate", "Earned", "Marked by"], ...work.map((w) => [w.date, w.name, w.item, w.site, w.count, w.ot || null, w.rate === null ? null : rs(w.rate), w.rate === null ? null : rs(earned(w)), w.by])], [12, 24, 16, 20, 15, 15, 12, 13, 18]);
  return new Uint8Array(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
}
