import * as XLSX from "@e965/xlsx";
import { category } from "./categories";
import { inr } from "./money";
import type { Report, Txn } from "./service";
import type { Work } from "./wages";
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
    ["Bill date", "Due", "Type", "Party", "Bill no.", "Site", "Category", "Amount", "Still due", "Status"],
    ...bills.map((b) => [b.date, b.due ?? "", b.kind === "payable" ? "To pay" : "From client", b.party, b.billNo, b.site, category(b.category)!.label, rs(b.amount), rs(b.left), b.closed ? "Closed" : b.left ? "Open" : "Settled"]),
  ], [12, 12, 12, 26, 14, 20, 18, 13, 13, 10]);
  add("Wages", [["Date", "Worker", "Type", "Site", "People or days", "Daily rate", "Earned", "Marked by"], ...work.map((w) => [w.date, w.name, w.item, w.site, w.count, w.rate === null ? null : rs(w.rate), w.rate === null ? null : rs(Math.round(w.count * w.rate)), w.by])], [12, 24, 16, 20, 15, 12, 13, 18]);
  return new Uint8Array(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
}
