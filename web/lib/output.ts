import * as XLSX from "@e965/xlsx";
import { category } from "./categories";
import { inr } from "./money";
import type { Report, Txn } from "./service";

export const day = (iso: string) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** Short enough to forward on WhatsApp. */
export function reportText(firm: string, r: Report): string {
  return [
    `*${firm}*`, `${day(r.from)} to ${day(r.to)}`, "",
    `Money in: ${inr(r.moneyIn)}`, `Money out: ${inr(r.moneyOut)}`,
    ...(r.openCount ? [`Needs details: ${r.openCount} payments, ${inr(r.openValue)}`] : ["All payments explained"]),
    ...r.sites.flatMap((s) => ["", `*${s.site}*`, `Received ${inr(s.received)} | Paid ${inr(s.paid)}`, ...(s.advances ? [`Site advances ${inr(s.advances)}`] : [])]),
    "", "Bank payments only. Unpaid bills and cash spending are not included.",
  ].join("\n");
}

export function workbook(firm: string, r: Report, txns: Txn[]): Uint8Array {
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
    ["Site", "Received", "Paid", "Site advances"], ...r.sites.map((s) => [s.site, rs(s.received), rs(s.paid), rs(s.advances)]), [],
    ...(r.other.length ? [["Not linked to a site"], ...r.other.map((o) => [category(o.category)!.label, rs(o.amount)]), []] : []),
    ["Bank payments only. Unpaid bills and cash spending are not included."],
  ], [32, 16, 16, 16]);
  add("Transactions", [
    ["Date", "Bank account", "Party", "Description", "Reference", "Category", "Site", "Money out", "Money in", "Note"],
    ...[...txns].reverse().flatMap((t) => (t.splits.length ? t.splits : [{ category: "", site: "", amount: Math.abs(t.amount) }]).map((s) => [
      t.date, t.account, t.party, t.description, t.ref, s.category ? category(s.category)!.label : t.flagged ? "NOT RECOGNISED" : "NEEDS DETAILS", s.site ?? "",
      t.amount < 0 ? rs(s.amount) : null, t.amount > 0 ? rs(s.amount) : null, t.note])),
  ], [12, 18, 26, 46, 18, 20, 18, 13, 13, 24]);
  return new Uint8Array(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
}
