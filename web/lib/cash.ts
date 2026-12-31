import { quantity } from "./register";
import type { Db } from "./db";
import { CASH_CATEGORIES, COSTS, DETAILS } from "./categories";
import { inr } from "./money";
import { billPayee, checkBill, checkSupervisor, log, MINE, office, reader, savePayee, SETTLED, UserError, writer, type Actor } from "./service";

const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s);
export const today = () => new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10); // India
function goodDate(s: string) {
  if (!isDate(s) || s < "2000-01-01") throw new UserError("Choose a valid date.");
  if (s > today()) throw new UserError("The date cannot be in the future.");
  return s;
}
function goodAmount(n: number) {
  if (!Number.isSafeInteger(n) || n <= 0) throw new UserError("Enter an amount above zero.");
  if (n > 1e12) throw new UserError("That amount is too large.");
  return n;
}
const siteOk = async (q: Db["q"], a: Actor, id: number | null) => {
  if (!id || !(await q(`select 1 from site where firm_id=$1 and id=$2 and active and ${MINE("site.id", "$3", "$4")}`, [a.firmId, id, a.role, a.id])).length) throw new UserError("Choose a site.");
};

export async function addPhoto(d: Db, a: Actor, data: Uint8Array): Promise<number> {
  writer(a);
  if (data.length > 1_500_000) throw new UserError("That photo is too large.");
  if (data[0] !== 0xff || data[1] !== 0xd8 || data[2] !== 0xff) throw new UserError("That photo could not be read. Try another one.");
  const [{ n }] = await d.q("select count(*)::int as n from photo where user_id=$1 and created_at > now() - interval '1 day'", [a.id]);
  if (n >= 200) throw new UserError("Too many photos today. Try again tomorrow.");
  return Number((await d.q("insert into photo (firm_id, user_id, data) values ($1,$2,$3) returning id", [a.firmId, a.id, Buffer.from(data)]))[0].id);
}
export async function photo(d: Db, a: Actor, id: number): Promise<Uint8Array | null> {
  const [p] = await d.q("select data from photo where firm_id=$1 and id=$2 and ($3 <> 'supervisor' or user_id=$4)", [a.firmId, id, a.role, a.id]);
  return p ? p.data : null;
}

/** A photo that was forgotten. One that is there stays, because the entry may have been checked against it. */
export async function attachPhoto(d: Db, a: Actor, id: number, photoId: number) {
  writer(a);
  const r = await d.q("update cash_entry c set photo_id=p.id from photo p where p.firm_id=$1 and p.id=$3 and p.user_id=$4 and c.firm_id=$1 and c.id=$2 and c.photo_id is null and c.kind='spent' and c.status in ('ok','pending') and ($5::text<>'supervisor' or c.person_id=$4) returning c.amount", [a.firmId, id, photoId, a.id, a.role]);
  if (!r.length) throw new UserError("This entry already has a photo, or it was removed.");
  await log(d.q, a, "Added bill photo", inr(Number(r[0].amount)));
}

export type CashInput = {
  kind: "given" | "spent" | "returned" | "request"; personId?: number; date: string; amount: number;
  category?: string | null; siteId?: number | null; note?: string; photoId?: number | null; billId?: number | null; /** Who was paid: a saved name, or a new one. */ payee?: string; key: string;
};
/** `key` is made once per form, so a retry on a weak signal cannot save the same expense twice. */
export async function addCash(d: Db, a: Actor, i: CashInput) {
  writer(a);
  const own = a.role === "supervisor", person = own ? a.id : i.personId ?? a.id;
  if (own ? !["spent", "request"].includes(i.kind) : !["given", "returned", "spent"].includes(i.kind)) throw new UserError("You cannot record this.");
  goodAmount(i.amount); goodDate(i.date);
  if (!/^[\w-]{8,64}$/.test(i.key)) throw new UserError("Reload the page and try again.");
  let cat: string | null = null, siteId: number | null = null;
  if (i.kind === "spent") {
    const c = CASH_CATEGORIES.find((x) => x.key === i.category && (!own || x.effect === "spend"));
    if (!c) throw new UserError("Choose what it was for.");
    cat = c.key;
    if (c.site) { siteId = i.siteId ?? null; await siteOk(d.q, a, siteId); }
  }
  return d.tx(async (q) => {
    if (!own && (i.kind !== "spent" || person !== a.id)) await checkSupervisor(q, a, person);
    if (i.photoId && !(await q("select 1 from photo where firm_id=$1 and id=$2 and user_id=$3", [a.firmId, i.photoId, a.id])).length) throw new UserError("Photo not found.");
    const billId = !own && i.kind === "spent" ? i.billId ?? null : null;
    // Serialise retries even when two server instances process the same form.
    await q("select pg_advisory_xact_lock(hashtextextended($1,0))",[a.firmId+":"+i.key]);
    const old = await q("select id from cash_entry where firm_id=$1 and client_key=$2", [a.firmId, i.key]);
    if (old.length) return Number(old[0].id);
    if (billId) await checkBill(q, a, billId, cat!, siteId, i.amount);
    const payeeId = i.kind !== "spent" ? null : (billId && (await billPayee(q, a, billId))) || (DETAILS[cat!]?.payee && i.payee?.trim() ? (await savePayee(q, a, cat!, i.payee)).id : null);
    const r = await q(
      `insert into cash_entry (firm_id, person_id, kind, entry_date, site_id, category, amount, note, status, bill_id, photo_id, client_key, created_by, payee_id)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) on conflict (firm_id, client_key) do nothing returning id`,
      [a.firmId, person, i.kind, i.date, siteId, cat, i.amount, (i.note ?? "").trim().slice(0, 300), own ? "pending" : "ok", billId, i.photoId ?? null, i.key, a.id, payeeId]);
    if (!r.length) return 0;
    await log(q, a, { given: "Gave cash", spent: "Added cash expense", returned: "Took cash back", request: "Asked for cash" }[i.kind], inr(i.amount));
    return Number(r[0].id);
  });
}

export type Cash = {
  id: number; personId: number; person: string; kind: CashInput["kind"]; date: string; site: string | null; category: string | null;
  amount: number; note: string; status: "pending" | "ok" | "rejected" | "cancelled"; reason: string; photoId: number | null; payee: string | null;
};
export async function cashEntries(d: Db, a: Actor, f: { pending?: boolean; from?: string; to?: string; limit?: number } = {}): Promise<Cash[]> {
  return (await d.q(
    `select c.id, c.person_id as "personId", p.name as person, c.kind, to_char(c.entry_date,'YYYY-MM-DD') as date, s.name as site, c.category, c.amount, c.note, c.status, c.reason, c.photo_id as "photoId", pe.name as payee
     from cash_entry c join app_user p on p.id=c.person_id left join payee pe on pe.id=c.payee_id left join site s on s.id=c.site_id
     where c.firm_id=$1 and ($2::bigint is null or c.person_id=$2) and (not $3 or c.status='pending') and ($4::date is null or c.entry_date>=$4) and ($5::date is null or c.entry_date<=$5)
     order by c.entry_date desc, c.id desc limit $6`,
    [a.firmId, a.role === "supervisor" ? a.id : null, !!f.pending, f.from ?? null, f.to ?? null, f.limit ?? 100]))
    .map((r) => ({ ...r, id: Number(r.id), personId: Number(r.personId), amount: Number(r.amount), photoId: r.photoId && Number(r.photoId) }) as Cash);
}

export async function decideCash(d: Db, a: Actor, id: number, ok: boolean, reason = "") {
  office(a);
  const why = reason.trim().slice(0, 200);
  const [c] = await d.q("update cash_entry set status=$3, reason=$4 where firm_id=$1 and id=$2 and status='pending' returning amount, kind", [a.firmId, id, ok ? "ok" : "rejected", why]);
  if (!c) throw new UserError("This was already dealt with.");
  await log(d.q, a, `${ok ? (c.kind === "request" ? "Marked cash request as done" : "Accepted cash expense") : c.kind === "request" ? "Declined cash request" : "Sent back cash expense"}`, inr(Number(c.amount)) + (why ? `: ${why}` : ""));
}
export async function acceptAll(d: Db, a: Actor, personId: number, ids: number[]) {
  office(a);
  const r = await d.q("update cash_entry set status='ok' where firm_id=$1 and person_id=$2 and kind='spent' and status='pending' and id = any($3::bigint[]) returning amount", [a.firmId, personId, ids]);
  if (r.length) await log(d.q, a, "Accepted cash expenses", `${r.length}, ${inr(r.reduce((x, y) => x + Number(y.amount), 0))}`);
}
/** Supervisors can take back an entry until the office accepts it. The office can undo its own. */
export async function cancelCash(d: Db, a: Actor, id: number) {
  writer(a);
  const [c] = await d.q(
    `update cash_entry set status='cancelled' where firm_id=$1 and id=$2 and (($3='supervisor' and person_id=$4 and status='pending') or ($3<>'supervisor' and status='ok')) returning amount`,
    [a.firmId, id, a.role, a.id]);
  if (!c) throw new UserError("This cannot be removed any more.");
  await log(d.q, a, "Removed cash entry", inr(Number(c.amount)));
}

export type Balance = { id: number; name: string; active: boolean; given: number; spent: number; pending: number; inHand: number };
/** Cash a supervisor should be holding: everything received, less returned, less spent (including spending still to be checked). */
export async function balances(d: Db, a: Actor): Promise<Balance[]> {
  const rows = await d.q(
    `select u.id, u.name, u.active,
       coalesce((select sum(case when l.category='advance' then l.amount else -l.amount end) from allocation l where l.person_id=u.id and l.category in ('advance','advance_return')),0)
       + coalesce((select sum(case when c.kind='given' then c.amount else -c.amount end) from cash_entry c where c.person_id=u.id and c.status='ok' and c.kind in ('given','returned')),0) as given,
       coalesce((select sum(c.amount) from cash_entry c where c.person_id=u.id and c.kind='spent' and c.status='ok'),0) as spent,
       coalesce((select sum(c.amount) from cash_entry c where c.person_id=u.id and c.kind='spent' and c.status='pending'),0) as pending
     from app_user u where u.firm_id=$1 and u.role='supervisor' and ($2::bigint is null or u.id=$2) order by u.active desc, u.name`,
    [a.firmId, a.role === "supervisor" ? a.id : null]);
  return rows.map((r) => {
    const given = Number(r.given), spent = Number(r.spent), pending = Number(r.pending);
    return { id: Number(r.id), name: r.name, active: r.active, given, spent, pending, inHand: given - spent - pending };
  });
}

export type Bill = {
  /** Only for a bill with one material. */ item: string; qty: number | null; unit: string; interstate: boolean;
  id: number; kind: "payable" | "receivable"; party: string; siteId: number; site: string; category: string; billNo: string; date: string; due: string | null;
  amount: number; left: number; note: string; closed: boolean; photoId: number | null; overdue: boolean; payeeId: number | null; paid: number;
  gstRate: number | null; gst: number; gstin: string; hsn: string; /** Kept only for its GST. Never counts as money due. */ paidAlready: boolean;
};
export async function bills(d: Db, a: Actor, openOnly = true, month?: string): Promise<Bill[]> {
  reader(a);
  const rows = await d.q(
    `select b.id, b.kind, b.party, b.site_id, s.name as site, b.category, b.bill_no as "billNo", to_char(b.bill_date,'YYYY-MM-DD') as date, to_char(b.due_date,'YYYY-MM-DD') as due,
       b.amount, b.note, b.closed, b.item, b.qty, b.unit, b.interstate, b.gst_rate, b.gst, b.gstin, b.hsn, b.paid_already, b.photo_id, b.payee_id, ${SETTLED} as settled
     from bill b join site s on s.id=b.site_id where b.firm_id=$1 and (not $2::boolean or not b.closed) and ($3::date is null or (b.bill_date >= $3::date and b.bill_date < $3::date + interval '1 month')) order by coalesce(b.due_date, b.bill_date), b.id`, [a.firmId, openOnly, month ? month + "-01" : null]);
  return rows.map((r) => {
    const amount = Number(r.amount), left = r.closed ? 0 : amount - Number(r.settled);
    return { id: Number(r.id), kind: r.kind, party: r.party, siteId: Number(r.site_id), site: r.site, category: r.category, billNo: r.billNo, date: r.date, due: r.due,
      amount, left, note: r.note, closed: r.closed, photoId: r.photo_id && Number(r.photo_id), overdue: left > 0 && !!r.due && r.due < today(), payeeId: r.payee_id && Number(r.payee_id), paid: Number(r.settled),
      gstRate: r.gst_rate === null ? null : Number(r.gst_rate), gst: Number(r.gst), item: r.item, qty: r.qty === null ? null : Number(r.qty), unit: r.unit, interstate: r.interstate, gstin: r.gstin, hsn: r.hsn, paidAlready: r.paid_already };
  }).filter((b) => !openOnly || b.left > 0);
}
export type GstInput = { /** A rate such as "18", "mixed" when `gst` is typed from the bill, or nothing. */ gstRate?: string; gst?: number | null; gstin?: string; hsn?: string; /** IGST: the other side is in another state. */ interstate?: boolean };
export const GST_RATES = [5, 18, 40, 12, 28];
/** The amount always includes GST, as printed at the bottom of a bill. */
export function goodGst(amount: number, i: GstInput) {
  const gstin = (i.gstin ?? "").replace(/\s/g, "").toUpperCase(), hsn = (i.hsn ?? "").replace(/\s/g, "");
  if (gstin && !/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/.test(gstin)) throw new UserError("Check the GSTIN. It has 15 letters and numbers, such as 33ABCDE1234F1Z5.");
  if (hsn && !/^\d{4,8}$/.test(hsn)) throw new UserError("Check the HSN or SAC code. It has 4 to 8 digits.");
  if (!i.gstRate) return { rate: null, gst: 0, gstin, hsn };
  if (i.gstRate === "mixed") {
    if (!Number.isSafeInteger(i.gst) || i.gst! <= 0 || i.gst! >= amount) throw new UserError("Enter the GST printed on the bill. It must be less than the bill amount.");
    return { rate: null, gst: i.gst!, gstin, hsn };
  }
  const rate = Number(i.gstRate);
  if (!GST_RATES.includes(rate)) throw new UserError("Choose a GST rate.");
  return { rate, gst: Math.round((amount * rate) / (100 + rate)), gstin, hsn };
}
export async function addBill(d: Db, a: Actor, i: { key?: string; item?: string; qty?: number; unit?: string; kind: string; party: string; siteId: number; category: string; billNo: string; date: string; due: string; amount: number; note: string; photoId?: number | null; paidAlready?: boolean } & GstInput) {
  office(a);
  const party = i.party.trim().replace(/\s+/g, " ").slice(0, 80);
  if (!party) throw new UserError("Enter a name.");
  if (i.kind !== "payable" && i.kind !== "receivable") throw new UserError("Choose the kind of bill.");
  if (i.kind === "payable" && !COSTS.some((c) => c.key === i.category)) throw new UserError("Choose what the bill is for.");
  goodAmount(i.amount); goodDate(i.date);
  const g = goodGst(i.amount, i);
  if (i.paidAlready && !g.gst) throw new UserError("A bill that is already paid is only needed here for its GST. Choose the GST rate.");
  if (i.due && (!isDate(i.due) || i.due < i.date)) throw new UserError("The due date cannot be before the bill date.");
  await siteOk(d.q, a, i.siteId);
  const no = i.billNo.trim().slice(0, 40);
  const item = i.kind === "payable" && i.category === "material" ? (i.item ?? "").trim().replace(/\s+/g, " ").slice(0, 60) : "";
  if (item) quantity(i.qty ?? 0, i.unit ?? "");
  await d.tx(async (q) => {
    await q("select id from firm where id=$1 for update", [a.firmId]); // two taps, or two people, never add the same bill twice
    if (i.key && (await q("select 1 from bill where firm_id=$1 and entry_key=$2", [a.firmId, i.key])).length) return;
    if (no && (await q("select 1 from bill where firm_id=$1 and kind=$2 and lower(party)=lower($3) and lower(bill_no)=lower($4) and (not closed or paid_already)", [a.firmId, i.kind, party, no])).length)
      throw new UserError("You already entered this bill number for this party.");
    const payeeId = i.kind === "payable" && DETAILS[i.category]?.payee ? (await savePayee(q, a, i.category, party)).id : null;
    await q("insert into bill (firm_id, kind, party, site_id, category, bill_no, bill_date, due_date, amount, note, photo_id, created_by, payee_id, gst_rate, gst, gstin, hsn, paid_already, closed, entry_key, item, qty, unit, interstate) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$18,$19,$20,$21,$22,$23)",
      [a.firmId, i.kind, party, i.siteId, i.kind === "payable" ? i.category : "client", no, i.date, i.due || null, i.amount, i.note.trim().slice(0, 300), i.photoId ?? null, a.id, payeeId, g.rate, g.gst, g.gstin, g.hsn, !!i.paidAlready, i.key || null, item, item ? i.qty : null, item ? i.unit : "", !!i.interstate && g.gst > 0]);
    await log(q, a, i.kind === "payable" ? "Added bill to pay" : "Added client bill", `${party} ${inr(i.amount)}`);
  });
}
/** For a bill entered by mistake, or a balance nobody will pay. */
export async function closeBill(d: Db, a: Actor, id: number) {
  office(a);
  const [b] = await d.q("update bill set closed=true, paid_already=false where firm_id=$1 and id=$2 and (not closed or paid_already) returning party, amount", [a.firmId, id]);
  if (b) await log(d.q, a, "Closed bill", `${b.party} ${inr(Number(b.amount))}`);
}

export async function setSiteMoney(d: Db, a: Actor, id: number, v: { contract: number | null; budget: number | null; toFinish: number | null }) {
  office(a);
  for (const n of Object.values(v)) if (n !== null && (!Number.isSafeInteger(n) || n < 0 || n > 1e13)) throw new UserError("Enter a valid amount, or leave it empty.");
  const [s] = await d.q("update site set contract_value=$3, budget=$4, cost_to_finish=$5, estimate_at=$6 where firm_id=$1 and id=$2 returning name", [a.firmId, id, v.contract, v.budget, v.toFinish, v.toFinish === null ? null : today()]);
  if (!s) throw new UserError("Site not found.");
  await log(d.q, a, "Updated site figures", `${s.name}: contract ${v.contract === null ? "not set" : inr(v.contract)}, budget ${v.budget === null ? "not set" : inr(v.budget)}, left to spend ${v.toFinish === null ? "not set" : inr(v.toFinish)}`);
}

export type Position = {
  id: number; name: string; active: boolean; client: string; contract: number | null; /** Extra work the client agreed to pay for. */ extra: number; budget: number | null; toFinish: number | null;
  received: number; paidBank: number; paidCash: number; unpaid: number; /** Days worked that no payment covers yet. */ accrued: number; clientDue: number; cost: number; budgetPct: number | null;
  /** Shown only when nothing in `missing`. */
  margin: number | null; missing: string[];
};
/** Everything known about each site to date. Cost = paid by bank + paid in cash + bills still unpaid. */
export async function positions(d: Db, a: Actor, openBills?: Promise<Bill[]>): Promise<Position[]> {
  office(a);
  const outs = COSTS.map((c) => c.key);
  const rows = await d.q(
    `select s.id, s.name, s.active, s.client, s.contract_value, coalesce((select sum(amount) from stage x where x.site_id=s.id and x.kind='extra' and x.agreed),0) as extra, s.budget, s.cost_to_finish, to_char(s.estimate_at,'YYYY-MM-DD') as at,
       coalesce((select sum(case when l.category='client' then l.amount else -l.amount end) from allocation l where l.site_id=s.id and l.category in ('client','client_refund')),0) as received,
       coalesce((select sum(case when l.category='supplier_refund' then -l.amount else l.amount end) from allocation l where l.site_id=s.id and (l.category = any($2) or l.category='supplier_refund')),0) as bank,
       coalesce((select sum(c.amount) from cash_entry c where c.site_id=s.id and c.kind='spent' and c.status='ok'),0) as cash,
       (select count(*)::int from cash_entry c where c.site_id=s.id and c.kind='spent' and c.status='pending') as waiting
     from site s where s.firm_id=$1 order by s.active desc, s.name`, [a.firmId, outs]);
  const [labour, matches] = await Promise.all([accruals(d,a), candidates(d,a)]);
  const open = await (openBills ?? bills(d, a)), [{ n }] = await d.q("select count(*)::int as n from bank_txn where firm_id=$1 and status='open'", [a.firmId]);
  const fresh = new Date(Date.parse(today()) - 30 * 864e5).toISOString().slice(0, 10), num = (x: unknown) => (x === null ? null : Number(x));
  return rows.map((r) => {
    const id = Number(r.id), sum = (k: string) => open.filter((b) => b.siteId === id && b.kind === k).reduce((x, b) => x + b.left, 0);
    const contract = num(r.contract_value), budget = num(r.budget), toFinish = num(r.cost_to_finish);
    const work = labour.filter((w) => Number(w.site_id) === id), accrued = work.reduce((x, w) => x + Math.max(0, Number(w.earned) - Number(w.covered)), 0);
    const extra = Number(r.extra), paidBank = Number(r.bank), paidCash = Number(r.cash), unpaid = sum("payable"), cost = paidBank + paidCash + unpaid + accrued;
    const missing = [
      ...(matches.some(m=>m.site===id) ? ["a check of possible duplicate costs on the Bills page"] : []),
      ...(work.some(w=>w.missing) ? ["daily wage rates"] : []),
      ...(work.some(w=>w.unnamed || w.other || Number(w.old_advance)>0 || open.some(b=>b.siteId===id && b.category==="labour")) ? ["a check of labour payments that may be for the same work"] : []),
      ...(contract === null ? ["contract value"] : []),
      ...(toFinish === null ? ["cost left to finish"] : r.at < fresh ? ["a newer figure for cost left to finish"] : []),
      ...(n ? [`${n} unexplained bank payment${n === 1 ? "" : "s"}`] : []),
      ...(r.waiting ? [`${r.waiting} cash expense${r.waiting === 1 ? "" : "s"} to check`] : []),
    ];
    return { id, name: r.name, active: r.active, client: r.client, contract, extra, budget, toFinish, received: Number(r.received), paidBank, paidCash, unpaid, accrued, clientDue: sum("receivable"), cost,
      budgetPct: budget ? Math.round((cost / budget) * 100) : null, margin: missing.length ? null : contract! + extra - cost - toFinish!, missing };
  });
}

/** Payments already categorised without choosing the bill. Never silently pair equal amounts. */
export async function candidates(d: Db, a: Actor) {
  office(a);
  return (await d.q(`with due as materialized (
    select b.id,b.firm_id,b.site_id,b.category,b.payee_id,b.bill_date,b.amount-(${SETTLED}) as remaining
    from bill b where b.firm_id=$1 and not b.closed
  ), payments as (
    select 'bank' as source, l.id, l.firm_id,l.site_id,l.category,l.amount,l.payee_id,t.txn_date as dt,t.party from allocation l join bank_txn t on t.id=l.txn_id where l.firm_id=$1 and l.bill_id is null
    union all select 'cash',c.id,c.firm_id,c.site_id,c.category,c.amount,c.payee_id,c.entry_date,c.note from cash_entry c where c.firm_id=$1 and c.bill_id is null and c.status='ok' and c.kind='spent')
    select p.source,p.id,b.id as bill,b.site_id,p.party,to_char(p.dt,'YYYY-MM-DD') as dt,p.amount
    from payments p join due b on b.firm_id=p.firm_id and b.site_id=p.site_id and b.category=p.category
    where p.dt>=b.bill_date and (p.payee_id is null or p.payee_id=b.payee_id)
    and p.amount=b.remaining order by p.dt desc`,[a.firmId])).map(x=>({
      source:String(x.source), id:Number(x.id), bill:Number(x.bill), site:Number(x.site_id), party:String(x.party), date:String(x.dt), amount:Number(x.amount)
    }));
}
export async function linkPayment(d:Db,a:Actor,source:string,id:number,bill:number) {
  office(a);
  const bank=source==="bank";
  if (!bank && source!=="cash") throw new UserError("Choose a payment.");
  const table=bank?"allocation":"cash_entry";
  await d.tx(async q=>{
    const [p]=await q(`select * from ${table} where firm_id=$1 and id=$2 and bill_id is null ${bank?"":"and kind='spent' and status='ok'"} for update`,[a.firmId,id]);
    if(!p) throw new UserError("Payment changed. Check again.");
    await checkBill(q,a,bill,p.category,Number(p.site_id),Number(p.amount));
    const [b]=await q(`select b.category,b.payee_id,b.party,b.amount-(${SETTLED}) as due from bill b where b.firm_id=$1 and b.id=$2`,[a.firmId,bill]);
    if(b.category!==p.category || (p.payee_id && String(p.payee_id)!==String(b.payee_id)) || Number(b.due)!==Number(p.amount)) throw new UserError("This payment no longer matches.");
    await q(`update ${table} set bill_id=$3,payee_id=coalesce(payee_id,$4) where firm_id=$1 and id=$2`,[a.firmId,id,bill,b.payee_id]);
    await log(q,a,"Matched bill",b.party+" "+inr(Number(p.amount)),bank?Number(p.txn_id):null);
  });
}

/** Accrue daily work once. A payment spanning sites needs review before quoting a per-site margin. */
async function accruals(d:Db,a:Actor) {
  const rows=await d.q(`with earned as (
    select w.payee_id,w.site_id,sum(round(w.count*w.rate + w.ot_hours*w.rate*w.ot_times/8)) as earned,bool_or(w.rate is null) as missing,
      min(min(w.work_date)) over(partition by w.payee_id) as start_date
    from work_day w where w.firm_id=$1 and not exists (select 1 from agreement ag where ag.payee_id=w.payee_id and ag.site_id=w.site_id) group by w.payee_id,w.site_id
  ), paid as (
    select l.payee_id,l.site_id,l.amount,t.txn_date dt from allocation l join bank_txn t on t.id=l.txn_id where l.firm_id=$1 and l.category='labour'
    union all select payee_id,site_id,amount,entry_date from cash_entry where firm_id=$1 and category='labour' and status='ok' and kind='spent'
  )
  select e.*,p.old_advance,
    coalesce((select sum(amount) from paid x where x.payee_id=e.payee_id and x.site_id=e.site_id and x.dt>=e.start_date),0) as covered,
    exists(select from paid x where x.site_id=e.site_id and x.payee_id is null and x.dt>=e.start_date) as unnamed,
    exists(select from paid x where x.payee_id=e.payee_id and x.site_id<>e.site_id and x.dt>=e.start_date) as other
    from earned e join payee p on p.id=e.payee_id`,[a.firmId]);
  return rows;
}

export async function pendingTotals(d:Db,a:Actor) {
  office(a);
  const [r]=await d.q(`select count(*)::int total, count(*) filter(where kind='spent')::int expenses,coalesce(sum(amount) filter(where kind='spent'),0) spending
    from cash_entry where firm_id=$1 and status='pending'`,[a.firmId]);
  return {total:r.total, expenses:r.expenses, spending:Number(r.spending)};
}
