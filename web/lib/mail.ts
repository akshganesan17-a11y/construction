import { createHash, randomBytes } from "node:crypto";
import type { Db, Sql } from "./db";
import { log, office, UserError, type Actor } from "./service";
import { NO_ACCOUNT, readAlert, readMail, type Mail, type Payment } from "./alert";
import { maskNumbers } from "./statement";

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
export type Result = "added" | "known" | "no_account" | "unread" | "ignored" | "refused" | "check";

/** The code lets a mailbox helper send bank emails to this firm. Only its hash is kept; a new code ends the old one. */
export async function newMailCode(d: Db, a: Actor) {
  if (a.role !== "owner") throw new UserError("Only the owner can connect bank emails.");
  const code = randomBytes(24).toString("base64url");
  await d.q("insert into mail_link (firm_id, user_id, code_hash) values ($1,$2,$3) on conflict (firm_id) do update set user_id=$2, code_hash=$3, created_at=now(), last_at=null", [a.firmId, a.id, sha(code)]);
  await log(d.q, a, "Created bank email code");
  return code;
}
export async function stopMail(d: Db, a: Actor) {
  if (a.role !== "owner") throw new UserError("Only the owner can disconnect bank emails.");
  await d.q("delete from mail_link where firm_id=$1", [a.firmId]);
  await log(d.q, a, "Disconnected bank emails");
}
export async function mailOwner(d: Db, code: string): Promise<Actor | null> {
  if (!/^[\w-]{32}$/.test(code)) return null;
  const [u] = await d.q("select u.id, u.firm_id, u.role from mail_link m join app_user u on u.id=m.user_id and u.firm_id=m.firm_id where m.code_hash=$1 and u.active and u.role='owner'", [sha(code)]);
  if (!u) return null;
  await d.q("update mail_link set last_at=now() where firm_id=$1", [u.firm_id]);
  return { id: Number(u.id), firmId: Number(u.firm_id), role: u.role };
}
export async function mailLink(d: Db, a: Actor) {
  office(a);
  return (await d.q("select to_char(last_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') as last, extract(epoch from now()-last_at)::int as ago from mail_link where firm_id=$1", [a.firmId]))[0] as { last: string | null; ago: number | null } | undefined;
}
export type MailRow = { id: number; day: string; sender: string; subject: string; status: Result; why: string; body: string; amount: number | null; party: string | null; account: string | null };
export async function mails(d: Db, a: Actor): Promise<MailRow[]> {
  office(a);
  // Personal payments stay private to the owner here too.
  return (await d.q(`select m.id::int, to_char(m.received_at at time zone 'Asia/Kolkata','YYYY-MM-DD') as day, m.sender, m.subject, m.status, m.why, m.body, (m.payment->>'amount')::bigint as amount, m.payment->>'party' as party, m.payment->>'account' as account
    from mail_in m where m.firm_id=$1 and ($2 = 'owner' or not exists (select 1 from allocation l where l.txn_id=m.txn_id and l.category='personal')) order by m.received_at desc, m.id desc limit 40`, [a.firmId, a.role])).map((r) => ({ ...r, amount: r.amount === null ? null : Number(r.amount) }) as MailRow);
}

type Known = { date: string; amount: number; ref: string; description: string; partyKey: string };
/** The same UPI number, even where a long number was shortened to its last 4 digits. */
const sameRef = (a: Known, b: Known) => {
  const strong = (x: string) => (x.match(/\d{6,}/g) ?? []).map((n) => n.replace(/^0+/, ""));
  const x = strong(a.ref), y = strong(b.ref);
  if (x.some((n) => y.includes(n))) return true;
  return x.some((n) => b.description.includes("XX" + n.slice(-4))) || y.some((n) => a.description.includes("XX" + n.slice(-4)));
};
const gap = (a: Known, b: Known) => Math.abs(Date.parse(a.date) - Date.parse(b.date)) / 864e5;
/** Pairs payments seen in both places, one to one: surest first. Returns [index in a, index in b]. */
export function pair(a: Known[], b: Known[]): [number, number][] {
  const left = new Set(b.map((_, i) => i)), done = new Set<number>(), out: [number, number][] = [];
  for (const fits of [(x: Known, y: Known) => sameRef(x, y) && gap(x, y) <= 4, (x: Known, y: Known) => !!x.partyKey && x.partyKey === y.partyKey && gap(x, y) <= 2, (x: Known, y: Known) => gap(x, y) === 0])
    a.forEach((x, i) => { if (done.has(i)) return; for (const j of left) if (b[j].amount === x.amount && fits(x, b[j])) { left.delete(j); done.add(i); out.push([i, j]); break; } });
  return out;
}
export const KNOWN = `id, to_char(txn_date,'YYYY-MM-DD') as date, amount, ref, description, party_key as "partyKey"`;
export const known = (r: any) => ({ ...r, id: Number(r.id), amount: Number(r.amount) }) as Known & { id: number };

const SMS = "SMS";
async function accountFor(q: Sql, firmId: number, digits: string) {
  const all = (await q("select id, name from bank_account where firm_id=$1", [firmId])).filter((a) => (String(a.name).match(/\d{3,}/g) ?? []).some((n) => n.endsWith(digits) || digits.endsWith(n)));
  return all.length === 1 ? Number(all[0].id) : null; // two that fit are not guessed between
}
/** `hold`: do not add it, only say whether it is already here. */
async function place(q: Sql, a: Actor, mailKey: string, p: Payment, sms: boolean, hold = false): Promise<{ status: Result; txn: number | null }> {
  const acc = await accountFor(q, a.firmId, p.account);
  if (!acc) return { status: "no_account", txn: null };
  await q("select 1 from bank_account where id=$1 for update", [acc]); // the same lock a statement upload takes
  // Banks can send two emails for one payment; the reference is the same in both.
  const key = sha(p.ref ? `ref|${p.ref}|${p.amount}` : `mail|${mailKey}`);
  const [again] = await q("select id from bank_txn where account_id=$1 and email_key=$2", [acc, key]);
  if (again) return { status: "known", txn: Number(again.id) };
  // Banks often send an email and a text for one payment. One of each is the same payment, unless their numbers differ.
  const other = (await q(`select ${KNOWN} from bank_txn t where account_id=$1 and email_key is not null and amount=$2 and txn_date between $3::date-1 and $3::date+1
    and exists (select 1 from mail_in m where m.txn_id=t.id) and not exists (select 1 from mail_in m where m.txn_id=t.id and (m.sender=$4)=$5) order by id`, [acc, p.amount, p.date, SMS, sms])).map(known);
  const number = (x: Known) => /\d{6}/.test(x.ref), twin = other.find((o) => sameRef(p, o)) ?? other.find((o) => !number(p) || !number(o));
  if (twin) return { status: "known", txn: twin.id };
  // Already in from a statement?
  const rows = (await q(`select ${KNOWN} from bank_txn where account_id=$1 and import_id is not null and email_key is null and amount=$2 and txn_date between $3::date-4 and $3::date+4`, [acc, p.amount, p.date])).map(known);
  const hit = pair([p], rows)[0];
  if (hit) { await q("update bank_txn set email_key=$2 where id=$1", [rows[hit[1]].id, key]); return { status: "known", txn: rows[hit[1]].id }; }
  if (hold) return { status: "check", txn: null };
  const [t] = await q(`insert into bank_txn (firm_id, account_id, txn_date, seq, description, ref, party, party_key, amount, fingerprint, email_key)
    values ($1,$2,$3,(select 1000000+count(*)::int from bank_txn where account_id=$2),$4,$5,$6,$7,$8,$9,$10) returning id`, [a.firmId, acc, p.date, p.description, p.ref.slice(0, 40), p.party, p.partyKey, p.amount, "email:" + key, key]);
  return { status: "added", txn: Number(t.id) };
}

export async function receive(d: Db, a: Actor, m: Mail): Promise<Result> {
  if (!m.genuine) return "refused";
  const read = readAlert(m.text, m.at, m.pasted), key = sha(m.id || `${m.from}|${+m.at}|${m.text}`);
  if (read.kind === "ignore") return "ignored"; // offers, statements, sign-in notices: nothing is kept
  if (m.sms && read.kind === "unread" && read.why === NO_ACCOUNT) return "ignored"; // prizes and private messages: bank texts name the account
  return d.tx(async (q) => {
    await q("delete from mail_in where firm_id=$1 and mail_key=$2 and status='unread'", [a.firmId, key]); // try again after the reader improves
    const [row] = await q("insert into mail_in (firm_id, mail_key, received_at, sender, subject, status, why, body, payment) values ($1,$2,$3,$4,$5,'unread',$6,$7,$8) on conflict do nothing returning id",
      [a.firmId, key, m.at.toISOString(), m.from.slice(0, 200), maskNumbers(m.subject), read.kind === "unread" ? read.why : "", read.kind === "unread" ? maskNumbers(m.text).slice(0, 1500) : "", read.kind === "payment" ? JSON.stringify(read.payment) : null]);
    if (!row) return "known";
    await q("update mail_in set body='' where firm_id=$1 and body<>'' and received_at < now() - interval '30 days'", [a.firmId]);
    if (read.kind === "unread") return "unread";
    // Anyone can send a text saying money came in, so that waits for a person. The bank's own email or statement also settles it.
    const r = await place(q, a, key, read.payment, !!m.sms, !!m.sms && read.payment.amount > 0);
    await q("update mail_in set status=$2, txn_id=$3 where id=$1", [row.id, r.status, r.txn]);
    if (!m.sms && r.txn) await settle(q, a, read.payment.amount);
    return r.status;
  });
}
/** Texts still waiting for a person, once the same money shows up in an email or a statement. */
async function settle(q: Sql, a: Actor, amount?: number) {
  for (const h of await q("select id, mail_key, payment from mail_in where firm_id=$1 and status='check' and ($2::bigint is null or (payment->>'amount')::bigint=$2) order by id for update", [a.firmId, amount ?? null])) {
    const r = await place(q, a, h.mail_key, h.payment, true, true);
    if (r.txn) await q("update mail_in set status='known', txn_id=$2 where id=$1", [h.id, r.txn]);
  }
}
/** A bank text message, passed on by the owner's own phone. */
export async function receiveSms(d: Db, a: Actor, text: string, at = new Date()): Promise<Result> {
  const t = text.replace(/\s+/g, " ").trim().slice(0, 2000);
  if (!t) return "ignored";
  return receive(d, a, { id: `sms|${new Date(+at + 19800000).toISOString().slice(0, 10)}|${t}`, from: SMS, subject: "Text message", at, text: t, genuine: true, sms: true });
}
/** Money in that only a text message told us about. */
export async function held(d: Db, a: Actor) {
  office(a);
  await d.tx((q) => settle(q, a));
  return (await d.q("select id::int, (payment->>'amount')::bigint as amount, payment->>'party' as party from mail_in where firm_id=$1 and status='check' order by id desc", [a.firmId])).map((r) => ({ id: r.id as number, amount: Number(r.amount), party: r.party as string }));
}
export async function answerHeld(d: Db, a: Actor, id: number, real: boolean) {
  office(a);
  await d.tx(async (q) => {
    const [h] = await q("select id, mail_key, payment from mail_in where firm_id=$1 and id=$2 and status='check' for update", [a.firmId, id]);
    if (!h) throw new UserError("This was already dealt with.");
    if (!real) { await q("delete from mail_in where id=$1", [h.id]); await log(q, a, "Removed text message", `Money in, not found in the bank`); return; }
    const r = await place(q, a, h.mail_key, h.payment, true);
    await q("update mail_in set status=$2, txn_id=$3 where id=$1", [h.id, r.status, r.txn]);
  });
}
/** After an account is added, emails that were waiting for it are placed. */
export async function placeWaiting(d: Db, a: Actor) {
  office(a);
  return d.tx(async (q) => {
    let n = 0;
    for (const m of await q("select id, mail_key, payment, sender from mail_in where firm_id=$1 and status='no_account' order by received_at for update", [a.firmId])) {
      const r = await place(q, a, m.mail_key, m.payment, m.sender === SMS, m.sender === SMS && m.payment.amount > 0);
      if (r.status !== "no_account") { n++; await q("update mail_in set status=$2, txn_id=$3 where id=$1", [m.id, r.status, r.txn]); }
    }
    return n;
  });
}
/** Pasted by the owner to try a bank's wording. They can see it is theirs, so the sender is not checked. */
export async function pasteMail(d: Db, a: Actor, text: string): Promise<Result> {
  office(a);
  if (text.trim().length < 20) throw new UserError("Paste the whole email text.");
  const r = await receive(d, a, { id: "", from: "Pasted", subject: "Pasted email", at: new Date(), text: text.slice(0, 20000), genuine: true, pasted: true });
  if (r === "ignored") throw new UserError("No payment was found in that text. Paste the whole email, from the first line.");
  return r;
}
/** An emailed payment that a newer statement does not show: cancelled, or on the statement under another date. */
export async function removeStray(d: Db, a: Actor, id: number) {
  office(a);
  await d.tx(async (q) => {
    const [t] = await q("select party, amount from bank_txn where firm_id=$1 and id=$2 and import_id is null for update", [a.firmId, id]);
    if (!t) throw new UserError("This payment is on a bank statement, so it stays.");
    if (a.role !== "owner" && (await q("select 1 from allocation where txn_id=$1 and category='personal'", [id])).length) throw new UserError("Only the owner can change personal payments.");
    await q("update mail_in set txn_id=null where firm_id=$1 and txn_id=$2", [a.firmId, id]);
    await q("delete from allocation where firm_id=$1 and txn_id=$2", [a.firmId, id]);
    await q("delete from bank_txn where firm_id=$1 and id=$2", [a.firmId, id]);
    await log(q, a, "Removed emailed payment", "Not on the bank statement");
  });
}
