import { parsePaise } from "./money";
import type { Piece } from "./ocr";
import { parseDate } from "./statement";

export type BillDraft = { party: string; billNo: string; date: string; amount: number | null; /** What was bought, such as "Cement 50 bags". */ items: string };
type Row = Piece[];
const TITLE = /^(tax |cash |credit |gst |sales )*(invoice|bill|receipt|memo|estimate|quotation|voucher)\b|^(original|duplicate|triplicate)|^(பில்|ரசீது)$/i;
const NOT_SHOP = /\b(gst(in)?|ph(one)?|mob(ile)?|cell|tel|email|www|road|street|plot|estate|floor|opp|near|nagar|chennai|dist|state|invoice|bill|date|dt|no)\b|@|\d{5}|தேதி|எண்/i;
const TOTALS = [/\bgrand\s*total|\bnet\s*(amount|amt|total|payable)|\b(amount|total)\s*payable|\bbill\s*(amount|total)|\binvoice\s*(total|value)|மொத்த/i, /\btotal\s*(amount|amt|rs\b|₹)|\btotal\b/i];
const NOT_TOTAL = /\bsub\s*-?\s*total|\btotal\s*(qty|quantity|items?|pcs|nos|tax|gst|cgst|sgst|discount)|\btaxable|\bin words/i;
const HEAD = /\b(item|items|particulars?|description|goods|product|material|qty|quantity|rate|price|amount|amt|hsn|s\.?\s*no)\b|பொருள்|விவரம்|அளவு|விலை|தொகை/i;
const NAME = /\b(items?|particulars?|description|goods|product|material)\b|பொருள்|விவரம்/i;
const NOT_ITEM = /\b([cis]gst|gst|tax|vat|round(ed|ing)?|discount|freight|hsn|sub\s*total|total|less|bank|terms|signature|e\.?\s*&\s*o)\b/i;
const UNIT = /^([\d.,/]+)\s*(bags?|kgs?|kilo|gms?|tons?|tonnes?|mt|nos?|pcs?|pieces?|units?|loads?|cft|sq\.?\s*ft|sft|rft|ft|feet|mtrs?|metres?|meters?|m|ltrs?|litres?|l|box(es)?|bundles?|rolls?|sets?|pkts?|cans?|tins?|மூட்டை|கிலோ|லோடு|டன்|யூனிட்|லிட்டர்|பெட்டி|எண்ணம்)\.?$/i;

/** "21.000.00" is how a faded comma is often read. */
function money(s: string) {
  let t = s.replace(/^.*?(?:rs\.?|inr|₹|ரூ\.?)\s*/i, "").replace(/\s*(\/-|\/=|-\/)?\s*(only)?$/i, "");
  if (!/^\d[\d,.]*$/.test(t)) return null;
  const cut = t.match(/^(.*)(?:[.,](?=\d\d$)|\.(?=\d$))(\d{1,2})$/);
  t = cut ? cut[1].replace(/[.,]/g, "") + "." + cut[2] : t.replace(/[.,]/g, "");
  return parsePaise(t);
}
/** Puts pieces on the same line together, following the slope of a tilted photo. */
export function rows(all: Piece[]): Row[] {
  const long = (p: Piece) => p.w > 3 * p.h, slopes = all.filter(long).map((p) => p.angle).sort((a, b) => a - b), page = slopes[slopes.length >> 1] ?? 0; // a short word says little about the slope
  const out: Row[] = [];
  for (const p of [...all].sort((a, b) => a.x - b.x)) {
    const fits = out.map((r) => { const q = r.at(-1)!, tilt = long(q) ? q.angle : long(p) ? p.angle : page; return { r, off: Math.abs(p.y - q.y - Math.tan(tilt) * (p.x - q.x)) / Math.min(p.h, q.h) }; }).filter((x) => x.off < 0.6).sort((a, b) => a.off - b.off);
    if (fits.length) fits[0].r.push(p); else out.push([p]);
  }
  // Words of one name can come as separate pieces. Columns are further apart than words are.
  for (const r of out) for (let i = 1; i < r.length; ) { const a = r[i - 1], b = r[i], gap = b.x - b.w / 2 - (a.x + a.w / 2); if (gap < 0.7 * Math.min(a.h, b.h)) { const l = Math.min(a.x - a.w / 2, b.x - b.w / 2), e = Math.max(a.x + a.w / 2, b.x + b.w / 2); r.splice(i - 1, 2, { ...a, text: `${a.text} ${b.text}`, x: (l + e) / 2, y: (a.y + b.y) / 2, w: e - l, h: Math.max(a.h, b.h), sure: Math.min(a.sure, b.sure) }); } else i++; }
  return out.sort((a, b) => a[0].y - Math.tan(page) * a[0].x - (b[0].y - Math.tan(page) * b[0].x));
}
const text = (r: Row) => r.map((p) => p.text).join(" ");

/** Fixed rules only. What is not clearly on the bill stays empty, for the person to fill in. */
export function billFrom(all: Piece[]): BillDraft {
  const rs = rows(all), lines = rs.map(text);
  // A bill can have a second table with its own, smaller total, for tax. The bill's own total is the largest.
  let amount: number | null = null, end = rs.length;
  for (const re of TOTALS) {
    rs.forEach((r, i) => {
      if (!re.test(lines[i]) || NOT_TOTAL.test(lines[i]) || r.filter((p) => HEAD.test(p.text) && !re.test(p.text)).length > 1) return;
      const m = lines[i].match(re)!, after = lines[i].slice(m.index! + m[0].length), found = (after.match(/\d[\d,.]*(?:\s*\/-)?(?!\s*\p{L})/gu) ?? []).map(money).filter((x): x is number => !!x), n = found.at(-1) ?? (rs[i + 1]?.length === 1 ? money(lines[i + 1]) : null);
      if (n && n > (amount ?? 0)) { amount = n; end = i; }
    });
    if (amount !== null) break;
  }
  if (amount === null) { // the word "total" could not be read: a number alone on its line that is the sum of the lines above
    let sum = 0, n = 0;
    rs.forEach((r, i) => { const m = money(r.at(-1)!.text); if (amount !== null || !m) return; if (r.length === 1 && n > 1 && m === sum) { amount = m; end = i; } else if (r.length > 2) { sum += m; n++; } });
  }
  const DAY = /\b\d{1,2}\s*[-/.]\s*(?:\d{1,2}|[a-z]{3,9})\s*[-/.,]\s*\d{2,4}\b|\b\d{1,2}\s+[a-z]{3,9}\.?,?\s+\d{4}\b/i;
  const day = (s: string) => parseDate((s.match(DAY)?.[0] ?? "").replace(/\s*[-/.,]\s*|\s+/g, "-").replace(/-+/g, "-")) ?? "";
  const dated = lines.filter((l) => day(l) && !/\b(due|delivery|despatch|dispatch|order|po)\b/i.test(l)), date = day(dated.find((l) => /\b(date|dated|dt)\b|தேதி/i.test(l)) ?? dated[0] ?? "");
  let billNo = "";
  for (const l of lines) { const m = l.match(/(?:\b(?:invoice|inv|bill|receipt|memo|voucher)\b\.?\s*(?:no|number|num|#)?|\bno\b|பில்\s*எண்)\.?\s*[:.\-#]*\s*((?=[A-Z0-9/-]*\d)[A-Z0-9][A-Z0-9/-]*)/i); if (m && !/^no\b/i.test(m[0]) && !DAY.test(m[1]) && !/\b(gstin|phone)\b/i.test(m[0])) { billNo = m[1]; break; } }
  if (!billNo) { // the number can sit under its label
    const all = rs.flat(), label = all.find((p) => /^(invoice|inv|bill)\s*\.?\s*(no|number)\b\.?\s*:?$/i.test(p.text)), left = (p: Piece) => p.x - p.w / 2;
    const under = label && all.filter((p) => p.y > label.y + label.h * 0.5 && p.y < label.y + label.h * 3 && Math.abs(left(p) - left(label)) < label.h * 2 && /^(?=.*\d)[A-Z0-9][A-Z0-9/-]*$/i.test(p.text)).sort((a, b) => a.y - b.y)[0];
    if (under) billNo = under.text;
  }
  if (!billNo) for (const l of lines.slice(0, Math.ceil(lines.length / 2))) { const m = l.match(/^no\.?\s*[:.\-]?\s*(\d{1,8})(?=\s|$)(?!\s*,)/i); if (m) { billNo = m[1]; break; } }
  const buyer = lines.findIndex((l) => /^\s*(to|m\/s|billed? to|buyer|customer|consignee|name|ship to)\b/i.test(l)), top = rs.slice(0, Math.max(1, Math.min(buyer > 0 ? buyer : 8, 8))).flat();
  const shop = top.filter((p) => p.text.length > 2 && !TITLE.test(p.text) && !NOT_SHOP.test(p.text) && /[\p{L}\p{M}]{2}/u.test(p.text)).sort((a, b) => b.h - a.h || a.y - b.y)[0];
  const head = rs.findIndex((r, i) => i < end && r.filter((p) => HEAD.test(p.text)).length >= 2), items: string[] = [];
  if (head >= 0) {
    const nameAt = rs[head].find((p) => NAME.test(p.text));
    for (const r of rs.slice(head + 1, end)) {
      if (items.length === 10 || TOTALS.some((t) => t.test(text(r)))) break;
      const words = r.filter((p) => /[\p{L}\p{M}]{2}/u.test(p.text) && !UNIT.test(p.text)), name = words.sort((a, b) => (nameAt ? Math.abs(a.x - a.w / 2 - nameAt.x) - Math.abs(b.x - b.w / 2 - nameAt.x) : b.w - a.w))[0];
      if (!name || !r.some((p) => p !== name && money(p.text)) || NOT_ITEM.test(name.text)) continue;
      // A wrong quantity is worse than none: it needs a unit, or quantity x rate = amount.
      const nums = r.filter((p) => p !== name).map((p) => ({ p, n: money(p.text) ?? 0 })).filter((x) => x.n > 0);
      const sum = nums.flatMap((a, i) => nums.slice(i + 1).flatMap((b, j) => nums.slice(i + j + 2).filter((c) => Math.abs((a.n * b.n) / 100 - c.n) <= Math.max(100, c.n * 0.005)).map(() => a.p)))[0];
      const qty = r.find((p) => p !== name && UNIT.test(p.text)) ?? sum;
      items.push([name.text.replace(/^\d{1,2}[.)]?\s+/, ""), qty?.text].filter(Boolean).join(" "));
    }
  }
  return { party: shop?.text.replace(/^m\/s\.?\s*/i, "").slice(0, 80) ?? "", billNo: billNo.slice(0, 40), date, amount, items: items.join(", ").slice(0, 300) };
}
