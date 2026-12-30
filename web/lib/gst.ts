import type { Db } from "./db";
import { bills, today, type Bill } from "./cash";
import type { Actor } from "./service";

export type GstLine = { rate: number | null; value: number; gst: number };
export type Gst = { month: string; input: number; output: number; /** Below zero is credit to carry forward. */ net: number; inRates: GstLine[]; outRates: GstLine[]; bills: Bill[]; noGstin: number; /** Purchases only. The return asks for them by code. */ byHsn: { hsn: string; value: number; gst: number }[] };
export const goodMonth = (m?: string) => (m && /^20\d{2}-(0[1-9]|1[0-2])$/.test(m) ? m : today().slice(0, 7));
/** Bills by the month on them. One stopped before anything was paid was a mistake, so it does not count. */
export async function gst(d: Db, a: Actor, month: string): Promise<Gst> {
  const list = (await bills(d, a, false)).filter((b) => b.gst > 0 && b.date.startsWith(month) && (!b.closed || b.paidAlready || b.paid > 0)), side = (kind: string) => list.filter((b) => b.kind === kind);
  const rates = (l: Bill[]) => [...new Set(l.map((b) => b.gstRate))].sort((x, y) => (x ?? 999) - (y ?? 999)).map((rate) => { const s = l.filter((b) => b.gstRate === rate); return { rate, value: s.reduce((t, b) => t + b.amount - b.gst, 0), gst: s.reduce((t, b) => t + b.gst, 0) }; });
  const total = (l: Bill[]) => l.reduce((t, b) => t + b.gst, 0), input = total(side("payable")), output = total(side("receivable"));
  return { month, input, output, net: output - input, inRates: rates(side("payable")), outRates: rates(side("receivable")), bills: list, byHsn: [...new Set(side("payable").map((b) => b.hsn))].sort((x, y) => Number(!x) - Number(!y) || x.localeCompare(y)).map((hsn) => { const s = side("payable").filter((b) => b.hsn === hsn); return { hsn, value: s.reduce((t, b) => t + b.amount - b.gst, 0), gst: total(s) }; }), noGstin: side("payable").filter((b) => !b.gstin).length };
}
