import { createHash } from "node:crypto";
import * as XLSX from "@e965/xlsx";
import * as cptable from "@e965/xlsx/dist/cpexcel.full.mjs";
import { parsePaise } from "./money";

export type Mapping = {
  headerRow: number; date: number; description: number;
  ref?: number; debit?: number; credit?: number; amount?: number; type?: number; balance?: number;
};
export type Row = {
  date: string; description: string; ref: string; amount: number; balance: number | null;
  party: string; partyKey: string; fingerprint: string;
};
export type Parsed = { rows: Row[]; moneyIn: number; moneyOut: number; opening: number | null; closing: number | null; balanceChecked: boolean };

export class StatementError extends Error {
  constructor(message: string, public needsMapping: boolean = false) { super(message); }
}

XLSX.set_cptable(cptable); // older .xls files use Windows code pages

const MAX_ROWS = 20000;

export function readGrid(data: Uint8Array): string[][] {
  if (data.length === 0) throw new StatementError("The file is empty.");
  if (Buffer.from(data.slice(0, 4)).toString() === "%PDF")
    throw new StatementError("This is a PDF.");
  let grid: unknown[][];
  try {
    // raw + text cells: dates and amounts are parsed by us, never guessed as US dates.
    const wb = XLSX.read(data, { type: "array", raw: true, cellDates: false, cellNF: true, sheetRows: MAX_ROWS + 200, codepage: 65001 });
    const sheet = wb.Sheets[wb.SheetNames[0]];
    // Real Excel dates are numbers; give them an unambiguous format before turning cells to text.
    for (const [ref, cell] of Object.entries(sheet)) {
      if (ref.startsWith("!") || cell?.t !== "n") continue;
      if (cell.z && XLSX.SSF.is_date(String(cell.z))) { cell.w = XLSX.SSF.format("yyyy-mm-dd", cell.v); }
      else cell.w = String(Number.isInteger(cell.v) ? cell.v : Number(Number(cell.v).toFixed(2)));
    }
    grid = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: "", blankrows: false });
  } catch {
    throw new StatementError("This file could not be read. If it has a password, remove it, or download the CSV version.");
  }
  const out = grid.map((r) => Array.from(r, (c) => String(c ?? "").trim()));
  if (out.length > MAX_ROWS) throw new StatementError("This statement is too long. Upload a shorter period.");
  return out;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z]+/g, " ").trim();
const HEAD = {
  date: [/^(txn|tran|transaction|trans|post|posting)? ?date$/, /^value (date|dt)$/, /^date/],
  description: [/narr?ation/, /description/, /particulars/, /remarks/, /details/],
  ref: [/ref/, /ch(e)?q/, /cheque/, /utr/],
  debit: [/withdrawal/, /^debit/, /^dr\b/, /debit amount/],
  credit: [/deposit/, /^credit/, /^cr\b/, /credit amount/],
  balance: [/balance/, /^bal\b/],
  type: [/^(cr dr|dr cr|type|debit credit|transaction type|txn type)$/],
  amount: [/amount/, /^amt/],
} as const;

export function detectMapping(grid: string[][]): Mapping | null {
  for (let i = 0; i < Math.min(grid.length, 60); i++) {
    const cells = grid[i].map(norm);
    const used = new Set<number>();
    const find = (key: keyof typeof HEAD) => {
      for (const re of HEAD[key]) {
        const c = cells.findIndex((t, j) => t && !used.has(j) && re.test(t));
        if (c >= 0) { used.add(c); return c; }
      }
      return undefined;
    };
    const type = find("type"), date = find("date"), balance = find("balance"), debit = find("debit"), credit = find("credit"),
      description = find("description"), ref = find("ref"), amount = debit === undefined || credit === undefined ? find("amount") : undefined;
    if (date === undefined || description === undefined) continue;
    if (debit !== undefined && credit !== undefined) return { headerRow: i, date, description, ref, debit, credit, balance };
    if (amount !== undefined) return { headerRow: i, date, description, ref, amount, type, balance };
  }
  return null;
}

const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
/** Indian statements are day-first. */
export function parseDate(s: string): string | null {
  s = s.trim();
  let y: number, m: number, d: number, k: RegExpMatchArray | null;
  if ((k = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:\D|$)/))) [y, m, d] = [+k[1], +k[2], +k[3]];
  else if ((k = s.match(/^(\d{1,2})[\/\-. ](\d{1,2})[\/\-. ](\d{4}|\d{2})(?:\D|$)/))) [d, m, y] = [+k[1], +k[2], +k[3]];
  else if ((k = s.match(/^(\d{1,2})[\/\-. ]?([a-z]{3})[a-z]*[\/\-., ]*(\d{4}|\d{2})(?:\D|$)/i))) [d, m, y] = [+k[1], MONTHS.indexOf(k[2].toLowerCase()) + 1, +k[3]];
  else return null;
  if (y < 100) y += 2000;
  const t = new Date(Date.UTC(y, m - 1, d));
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return null;
  return t.toISOString().slice(0, 10);
}

/** Hides account, card and phone numbers, keeping the last 4 digits. */
export const maskNumbers = (s: string) => s.replace(/\d{7,}/g, (n) => "XX" + n.slice(-4));

const NOISE = /^(upi|neft|imps|rtgs|nach|ach|ecs|pos|atm|atw|dr|cr|to|by|from|transfer|payment|paid|pay|via|netbank|mum|inb|mob|mmt|ift|ib|trf|tfr|p2a|p2m|p2p|sent|using|collect|india|ltd|self|other|others|na|null|no remarks|bank|hdfc|icici|icic|sbin|sbi|axis|utib|indian bank|idib|ioba|iob|kvbl|kvb|ciub|cub|canara|cnrb|punb|barb|kotak|kkbk|yesb|okaxis|paytm|ybl|branch|chennai|.* bank|debit|credit|withdrawal|deposit)$/i;

export function findParty(description: string): { party: string; partyKey: string } {
  const text = description.replace(/\s+/g, " ").trim();
  const vpa = text.match(/[a-z0-9._-]*[a-z0-9]@[a-z][a-z0-9]*/i)?.[0];
  const names = text.replace(/^(to|by) transfer\W*/i, "").split(/[-\/:*|,]| {2,}/).map((t) => t.trim())
    .filter((t) => /[a-z]{3}/i.test(t) && !t.includes("@") && !/\d{3}/.test(t) && !/^[A-Z]{4}0/.test(t))
    .map((t) => t.replace(/^(neft|imps|rtgs|upi)( (dr|cr))?\b\s*/i, "").trim())
    .filter((t) => t.length > 2 && !NOISE.test(t));
  const party = maskNumbers(names[0] ?? (vpa ? vpa.split("@")[0].split("-").pop()! : "") ).slice(0, 80);
  // UPI handles can differ in how a bank prefixes them with dashes, so key on the part after the last dash.
  const handle = vpa ? vpa.split("-").pop()!.toLowerCase() : "";
  const basis = handle ? "vpa:" + handle : party ? "name:" + party.toLowerCase().replace(/[^a-z0-9]/g, "") : "";
  return { party: party || "Unknown", partyKey: basis ? createHash("sha256").update(basis).digest("hex").slice(0, 32) : "" };
}

export function parseStatement(grid: string[][], given?: Mapping): Parsed {
  const map = given ?? detectMapping(grid);
  if (!map) throw new StatementError("We could not recognise the columns. Choose them below.", true);
  const cell = (r: string[], c?: number) => (c === undefined ? "" : r[c] ?? "");
  const bad = (i: number, what: string) => new StatementError(`Row ${i + 1}: ${what} Nothing was imported.`, true);

  let raw: Omit<Row, "party" | "partyKey" | "fingerprint">[] = [];
  for (let i = map.headerRow + 1; i < grid.length; i++) {
    const r = grid[i];
    const amountText = [map.debit, map.credit, map.amount].map((c) => cell(r, c)).join("");
    const date = parseDate(cell(r, map.date));
    if (!date) {
      // Footers, summaries and wrapped description lines have no date.
      const continues = raw.length && !cell(r, map.date) && !amountText && !cell(r, map.balance) && cell(r, map.description);
      if (continues && !/^(statement|total|\*|page|generated|end of)/i.test(continues)) raw[raw.length - 1].description += " " + continues;
      if (/^\d{1,4}[\/\-. ]/.test(cell(r, map.date)) && /\d/.test(amountText)) throw bad(i, `date "${cell(r, map.date)}" is not valid.`);
      continue;
    }
    const money = (c: number | undefined, name: string) => {
      const text = cell(r, c);
      const v = parsePaise(text);
      if (v === null && /\d/.test(text)) throw bad(i, `${name} "${text}" is not a valid amount.`);
      return v;
    };
    let amount: number;
    if (map.amount !== undefined) {
      const a = money(map.amount, "amount");
      if (a === null) continue;
      const kind = cell(r, map.type).toLowerCase();
      const signed = /[-(]|dr|cr/i.test(cell(r, map.amount));
      if (/^(d|w)/.test(kind)) amount = -Math.abs(a);
      else if (/^c/.test(kind)) amount = Math.abs(a);
      else if (signed || grid.slice(map.headerRow + 1).some((x) => /[-(]|dr/i.test(cell(x, map.amount)))) amount = a;
      else throw bad(i, "cannot tell if this is money in or out.");
    } else {
      const dr = Math.abs(money(map.debit, "withdrawal") ?? 0), cr = Math.abs(money(map.credit, "deposit") ?? 0);
      if (dr && cr) throw bad(i, "has both a withdrawal and a deposit.");
      amount = cr - dr;
    }
    if (amount === 0) continue; // opening-balance and information lines
    raw.push({ date, description: cell(r, map.description), ref: cell(r, map.ref), amount, balance: money(map.balance, "balance") });
  }
  if (!raw.length) throw new StatementError("No transactions were found in this file.", true);

  // Some banks list newest first. Store oldest first.
  if (raw[0].date > raw[raw.length - 1].date) raw = raw.reverse();
  const breaks = (rows: typeof raw) => {
    for (let i = 1; i < rows.length; i++) if (rows[i - 1].balance! + rows[i].amount !== rows[i].balance) return i;
    return 0;
  };
  const balanceChecked = raw.every((r) => r.balance !== null);
  if (balanceChecked && raw.length > 1) {
    let at = breaks(raw);
    if (at && raw[0].date === raw[raw.length - 1].date) { // single-day file: order is not visible from dates
      const flipped = [...raw].reverse();
      if (!breaks(flipped)) { raw = flipped; at = 0; }
    }
    if (at) throw new StatementError(`The running balance does not add up at ${raw[at].date} (${maskNumbers(raw[at].description).slice(0, 60)}). A row may be missing or a column may be wrong. Nothing was imported.`, true);
  }

  const seen = new Map<string, number>();
  const rows = raw.map((r) => {
    const clean = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");
    // With a balance, the wording is left out: banks word the same payment differently in PDF and Excel.
    const base = [r.date, r.amount, r.balance ?? clean(r.description)].join("|");
    const nth = (seen.get(base) ?? 0) + 1; // identical rows in one file are separate payments
    seen.set(base, nth);
    return {
      ...r, ...findParty(r.description), ref: maskRef(r.ref), description: maskNumbers(r.description),
      fingerprint: createHash("sha256").update(`${base}|${nth}`).digest("hex"),
    };
  });
  const first = rows[0], last = rows[rows.length - 1];
  return {
    rows, balanceChecked,
    moneyIn: rows.reduce((t, r) => t + Math.max(r.amount, 0), 0),
    moneyOut: rows.reduce((t, r) => t + Math.max(-r.amount, 0), 0),
    opening: first.balance === null ? null : first.balance - first.amount,
    closing: last.balance,
  };
}
/** Payment references are kept whole: they identify a payment, not an account. */
const maskRef = (s: string) => (/^[0\s-]*$/.test(s) ? "" : s.slice(0, 40));
