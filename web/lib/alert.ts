import PostalMime from "postal-mime";
import { findParty, maskNumbers, parseDate } from "./statement";
import { parsePaise } from "./money";

/** Reads one bank alert email. Fixed rules only: anything unclear is reported as unread, never guessed. */
export type Payment = { amount: number; account: string; date: string; ref: string; description: string; party: string; partyKey: string };
export type Alert = { kind: "payment"; payment: Payment } | { kind: "ignore" } | { kind: "unread"; why: string };
export const NO_ACCOUNT = "It does not say which account.";
export type Mail = { id: string; from: string; subject: string; at: Date; text: string; genuine: boolean; pasted?: boolean; /** A text message. Nothing proves who sent it. */ sms?: boolean };

/** Indian banks are moving to .bank.in, which only banks can register. Older addresses are listed one by one. */
const BANKS = ["hdfcbank.net", "hdfcbank.com", "icicibank.com", "sbi.co.in", "axisbank.com", "kotak.com", "indianbank.co.in", "iob.in", "canarabank.com", "kvbmail.com", "cityunionbank.com", "cityunionbank.in", "yesbank.in", "idfcfirstbank.com", "federalbank.co.in", "unionbankofindia.com", "bankofbaroda.com", "pnb.co.in", "indusind.com", "rblbank.com", "southindianbank.com", "tmbank.in", "karnatakabank.com", "bankofindia.co.in", "centralbankofindia.co.in", "ucobank.com", "mahabank.co.in", "aubank.in", "bandhanbank.com", "dhanbank.com"];
export const bankDomains = () => [...BANKS, "bank.in", ...(process.env.BANK_SENDERS ?? "").toLowerCase().split(/[\s,]+/).filter((x) => /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(x))];
const under = (host: string, base: string) => host === base || host.endsWith("." + base);

/** The mailbox provider's own check, which it puts above anything the sender wrote. */
function signedBy(headers: { key: string; value: string }[], host: string) {
  const top = headers.find((h) => h.key === "authentication-results")?.value.toLowerCase() ?? "";
  const server = (process.env.MAIL_AUTH_SERVER ?? "mx.google.com").toLowerCase();
  if (top.split(";")[0].trim().split(/\s/)[0] !== server) return false;
  return top.split(";").slice(1).some((part) => {
    if (/^\s*dmarc=pass\b/.test(part)) return part.match(/header\.from=([a-z0-9.-]+)/)?.[1] === host;
    if (!/^\s*dkim=pass\b/.test(part)) return false;
    const d = part.match(/header\.(?:i=[^\s@]*@|d=)([a-z0-9.-]+)/)?.[1];
    return !!d && (under(host, d) || under(d, host)) && bankDomains().some((b) => under(d, b));
  });
}
const plain = (html: string) => html.replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/gi, " ").replace(/&amp;/gi, "&").replace(/&#8377;|&#x20b9;/gi, "₹").replace(/&[a-z]+;|&#\w+;/gi, " ");
const tidy = (s: string) => s.replace(/[\u200b-\u200f\ufeff\u00ad]/g, "").replace(/\s+/g, " ").trim();

export async function readMail(raw: Uint8Array | string): Promise<Mail> {
  const m = await PostalMime.parse(raw), from = (m.from && "address" in m.from ? m.from.address ?? "" : "").toLowerCase(), host = from.split("@")[1] ?? "";
  const at = new Date(m.date ?? ""), text = tidy(m.html ? plain(m.html) : m.text ?? "");
  return { id: m.messageId ?? "", from, subject: tidy(m.subject ?? "").slice(0, 200), at: Number.isNaN(+at) || +at > Date.now() + 864e5 ? new Date() : at, text: text.slice(0, 20000),
    genuine: bankDomains().some((b) => under(host, b)) && signedBy(m.headers, host) };
}

const VERB = /\b(debited|credited|withdrawn|deposited|(?:has|had) a (?:debit|credit)|(?:has been|have been|is|was) (?:dr|cr)(?=[\s.])|sent(?=\s+(?:rs|inr|₹)|\s+from\s+(?:[\w.]+\s+){0,3}(?:a\/c|ac|acct|account)\b)|paid (?:thru|through|via|from)(?=\s+(?:your\s+)?(?:[\w.]+\s+){0,3}(?:a\/c|ac|acct|account)\b)|you have received|cleared (?:from|in)|transferred from|you have (?:successfully )?(?:made|done) an? (?:online )?(?:(?:imps|neft|rtgs|upi|fund|bank) )?(?:payment|transfer|transaction))\b/gi;
const MONEY = /(?:rs\.?|inr|₹|\b(?:debited|credited) by)\s*([\d,]+(?:\.\d{1,2})?)/gi;
const ACCOUNT = /(your\s+(?:[\w.&-]+\s+){0,4}?)?(?:a\/c|ac|acct|account)\b\.?\s*(?:no\.?|number)?\s*(?:ending)?\s*(?:with|in)?\s*[:-]?\s*([x*•.\d]*\d{3,})\b/gi;
/** Card, loan and deposit accounts are not the bank account that money moves through. */
const OTHER = /\b(?:card|loan|deposit|fd|rd)\s*$/i;
const DATE = /\b(?:on|dated?)[\s:]+(?:date\s+)?([a-z]{3,9} \d{1,2}, ?\d{4}|\d{1,2}[-/. ](?:\d{1,2}|[a-z]{3,9})[-/., ]+\d{2,4}|\d{1,2}[a-z]{3}\d{2,4}|\d{4}-\d{2}-\d{2})/i;
const VPA = /\b([a-z0-9][a-z0-9._-]*@[a-z][a-z0-9]+)\b(?!\.[a-z])/i;
const NAME = "([A-Za-z][A-Za-z0-9 .&'()-]{1,60}?)(?=\\s+(?:on|via|for|ref|refno|upi|utr|imps|neft|rtgs|credited|is|has|towards|dated?|from|to|by|with)\\b|\\s*[;,(]|\\.\\s|\\.?$)";
const ist = (d: Date) => new Date(+d + 19800000).toISOString().slice(0, 10);

/** `pasted`: we do not know when it arrived, so an older date in the text is trusted. */
export function readAlert(text: string, at: Date, pasted = false): Alert {
  const t = tidy(text);
  let seen = "";
  for (const v of t.matchAll(VERB)) {
    const i = v.index!, from = Math.max(0, i - 160), near = t.slice(from, i + 300), before = t.slice(Math.max(0, i - 50), i).toLowerCase();
    if (/\btotal (?:amount )?$|\b(will|shall|to|may|can|might|should|would|could|not|if|when|cannot|yet) (?:not )?(?:be |been |get )?$|\b(failed|declined|unsuccessful)\b/.test(before)) continue;
    if (/^\W*(?:\w+\W+){0,6}?(failed|declined|unsuccessful|reversed)\b/i.test(t.slice(i + v[0].length, i + 90)) || /(?<!\b(?:if|in case) (?:\w+ ){0,3})\b(?:it|payment|transaction|transfer) (?:has |was |is |has been )?(?:failed|declined|unsuccessful|reversed)\b/i.test(t.slice(i, i + 400))) { seen ||= "It mentions a failed or reversed payment."; continue; }
    const money = [...near.matchAll(MONEY)].filter((m) => !/\b(bal|balance|limit|charges?|fee)\b[^.;₹]{0,25}$/i.test(near.slice(0, m.index)));
    if (!money.length) continue;
    const gap = (m: RegExpMatchArray) => Math.abs(m.index! - (i - from));
    const best = money.sort((a, b) => gap(a) - gap(b))[0], amount = parsePaise(best[1]);
    if (!amount) continue;
    const out = !/credit|deposited|received|\bcr$/i.test(v[0]);
    // "credited to the beneficiary" is money leaving, worded from the other side. Too easy to get backwards.
    if (!out && (/\bbeneficiary\b|\bpayee\b/i.test(near) || /\bfrom your\b/i.test(near))) { seen ||= "It is not clear if this is money in or out."; continue; }
    const accounts = [...near.matchAll(ACCOUNT)].filter((a) => !OTHER.test(near.slice(0, a.index)) && !/\b(?:card|loan|deposit)\s+(?:a\/c|ac|acct|account)\b/i.test(a[0]));
    const mine = accounts.find((a) => a[1]) ?? (out ? accounts.find((a) => /\bfrom\s+(?:[\w.]+\s+){0,3}$/i.test(near.slice(0, a.index))) : undefined) ?? accounts[0];
    if (!mine && /\b(?:credit card|card (?:account|a\/c)|cardmember|loan|deposit)\b/i.test(near)) continue; // not bank account money
    if (!mine) { seen ||= NO_ACCOUNT; continue; }
    const digits = mine[2].replace(/\D/g, "").slice(-4);
    const rest = near.slice(Math.min(best.index!, i - from));
    const vpa = rest.match(VPA)?.[1] ?? "";
    const pick = (re: string) => rest.match(new RegExp(re, "i"))?.[1]?.trim() ?? "";
    const okName = (raw: string) => { const n = raw.replace(/^[\s(]+|[\s).]+$/g, ""); return n && !/\d{3}/.test(n) && !/^(on|via|ref|dated?|your|the|a\/c|acct|account|vpa|upi|hdfc bank account)\b/i.test(n) ? n : ""; };
    let name = "";
    name = okName(pick(`\\b(?:sender|payee|paid to|received from)\\s*:\\s*${NAME}`));
    if (!name && vpa) { const after = rest.slice(rest.indexOf(vpa) + vpa.length); name = okName(after.match(new RegExp(`^\\s*\\(?\\s*${NAME}`, "i"))?.[1]?.trim() ?? "") || okName(after.match(/^\s*\(([^)]{2,60})\)/)?.[1] ?? ""); }
    if (!name) name = okName(out ? pick(`[;,.]\\s*${NAME}\\s+credited`) || pick(`\\b(?:to|towards|at|trf to)\\s+(?!vpa|your|a\\/c|account|account)${NAME}`) : pick(`\\b(?:from|by)\\s+(?!vpa|your|a\\/c|account|neft|imps|upi|rtgs|transfer|rs\\b|inr\\b)${NAME}`));
    const info = name || vpa ? "" : rest.match(/\b(?:info\s*[:-]|on account of|for(?=\s+(?:neft|imps|rtgs) cr\b))\s*([^.;]{3,80})/i)?.[1] ?? "";
    const mode = rest.match(/\b(UPI|NEFT|IMPS|RTGS|NACH|ATM|cheque)\b/i)?.[1]?.toUpperCase() ?? "";
    const description = [mode, name, vpa, info].filter(Boolean).join("-") || t.slice(Math.max(0, i - 60), i + 80);
    const ref = t.slice(from, i + 500).match(/\b(?:ref(?:erence|no)?|utr|rrn|transaction id|txn id)\b[^\d;]{0,30}?\b([a-z]{0,8}\d{6,20})\b/i)?.[1] ?? rest.match(/\bupi\s*(?:\/p2[a-z])?[:/-]?\s*(\d{12})\b/i)?.[1] ?? "";
    const got = ist(at), said = parseDate((rest.match(DATE)?.[1] ?? "").replace(/^([a-z]+) (\d+), ?(\d+)$/i, "$2-$1-$3").replace(/ +/g, "-")), days = said ? (Date.parse(got) - Date.parse(said)) / 864e5 : 99;
    const p = name || vpa || info ? findParty([name, vpa, info].filter(Boolean).join("-")) : { party: "Unknown", partyKey: "" };
    return { kind: "payment", payment: { amount: out ? -amount : amount, account: digits, date: said && days >= -1 && days <= (pasted ? 730 : 10) ? said : got, ref: ref.toUpperCase(), description: maskNumbers(description).slice(0, 300), ...p } };
  }
  if (!seen && /\bdebit card\b[^.]{0,80}(?:rs\.?|inr|₹)\s*[\d,]+/i.test(t) && !/\b(otp|one time password|offer|declined|failed)\b/i.test(t)) seen = "A debit card payment. The email names the card, not the account.";
  // A real bank writing in a way we have not seen: say so, so the payment is not lost without a word.
  if (!seen && /\b(paid|sent|received|transferred|transfer of|payment of|purchase|spent|dr|cr)\b/i.test(t) && [...t.matchAll(ACCOUNT)].some((a) => !OTHER.test(t.slice(0, a.index)) && !/\b(?:card|loan|deposit)\s+(?:a\/c|account)/i.test(a[0])) && t.match(MONEY)
    && !/\b(credit card|card (?:account|ending)|cardmember|loan|emi|mandate|autopay|request|due|statement|otp|one time password|offer|cashback|reward|voucher|will be|can be|scheduled|failed|declined|unsuccessful|apply|eligible|minimum|deposit)\b/i.test(t)) seen = "It looks like a payment, but the wording is new to the app.";
  return seen ? { kind: "unread", why: seen } : { kind: "ignore" };
}
