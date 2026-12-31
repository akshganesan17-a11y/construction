import type { Db, Sql } from "./db";
import { category, type Direction, DETAILS, UNITS } from "./categories";
import { inr } from "./money";
import type { Parsed } from "./statement";
import { KNOWN, known as asKnown, pair } from "./mail";

/** Every function takes the signed-in user and only ever touches that user's firm. */
export type Actor = { id: number; firmId: number; role: "owner" | "accountant" | "supervisor" | "auditor" };
export class UserError extends Error {}
export type Split = { category: string; siteId: number | null; amount: number; personId?: number | null; billId?: number | null; /** Names, not numbers: a new one is saved with the payment. */ payee?: string; item?: string; qty?: number | null; unit?: string };

/** Supervisors may only use the functions in cash.ts that are written for them. */
export function office(a: Actor) { if (a.role !== "owner" && a.role !== "accountant") throw new UserError("Only the owner or accountant can do this."); }

/** An auditor may look at the books and change nothing. Everything that only reads the books uses this. */
export function reader(a: Actor) { if (a.role !== "auditor") office(a); }
/** For what supervisors may write too. */
export function writer(a: Actor) { if (a.role === "auditor") throw new UserError("You can look at the books, but not change them."); }
/** Supervisors work at the sites chosen for them, or at all sites when none are chosen. `s` is the site, `u` and `r` the numbers of the user and role. */
export const MINE = (s: string, r: string, u: string) => `(${r}::text <> 'supervisor' or not exists (select 1 from site_person sp where sp.user_id=${u}) or exists (select 1 from site_person sp where sp.user_id=${u} and sp.site_id=${s}))`;
/** No sites means all of them. */
export async function setPersonSites(d: Db, a: Actor, personId: number, ids: number[]) {
  office(a);
  await d.tx(async (q) => {
    await checkSupervisor(q, a, personId);
    const good = await q("select id, name from site where firm_id=$1 and id = any($2::bigint[]) order by name", [a.firmId, ids]);
    if (good.length !== new Set(ids).size) throw new UserError("Choose sites from the list.");
    await q("delete from site_person where user_id=$1", [personId]);
    if (good.length) await q("insert into site_person (firm_id, user_id, site_id) select $1, $2, unnest($3::bigint[])", [a.firmId, personId, good.map((g) => g.id)]);
    const [p] = await q("select name from app_user where id=$1", [personId]);
    await log(q, a, "Chose sites for", `${p.name}: ${good.length ? good.map((g) => g.name).join(", ") : "all sites"}`);
  });
}

export const log = (q: Sql, a: Actor, action: string, detail = "", txnId: number | null = null) =>
  q("insert into audit_log (firm_id, user_id, action, txn_id, detail) values ($1,$2,$3,$4,$5)", [a.firmId, a.id, action, txnId, detail]);

function named(name: string, what: string) {
  const n = name.trim().replace(/\s+/g, " ");
  if (!n) throw new UserError(`Enter a ${what} name.`);
  if (n.length > 80) throw new UserError(`That ${what} name is too long.`);
  return n;
}

export async function addSite(d: Db, a: Actor, name: string) {
  office(a);
  const n = named(name, "site");
  const r = await d.q("insert into site (firm_id, name) values ($1,$2) on conflict do nothing returning id", [a.firmId, n]);
  if (!r.length) throw new UserError("You already have a site with that name.");
  await log(d.q, a, "Added site", n);
  return Number(r[0].id);
}
export async function setSiteActive(d: Db, a: Actor, id: number, active: boolean) {
  office(a);
  const r = await d.q("update site set active=$3 where firm_id=$1 and id=$2 returning name", [a.firmId, id, active]);
  if (r.length) await log(d.q, a, active ? "Reopened site" : "Closed site", r[0].name);
}
export async function addAccount(d: Db, a: Actor, name: string) {
  office(a);
  const n = named(name, "bank account");
  if (/\d{7,}/.test(n)) throw new UserError("Use only the last 4 digits of the account number.");
  const r = await d.q("insert into bank_account (firm_id, name) values ($1,$2) on conflict do nothing returning id", [a.firmId, n]);
  if (!r.length) throw new UserError("You already have an account with that name.");
  await log(d.q, a, "Added bank account", n);
  return Number(r[0].id);
}
/** The digits in the name link bank emails to the account, so it must be possible to add them later. */
export async function renameAccount(d: Db, a: Actor, id: number, name: string) {
  office(a);
  const n = named(name, "bank account");
  if (/\d{7,}/.test(n)) throw new UserError("Use only the last 4 digits of the account number.");
  await d.tx(async (q) => {
    const [old] = await q("select name from bank_account where firm_id=$1 and id=$2 for update", [a.firmId, id]);
    if (!old) throw new UserError("Choose a bank account.");
    if (old.name === n) return;
    if ((await q("select 1 from bank_account where firm_id=$1 and name=$2 and id<>$3", [a.firmId, n, id])).length) throw new UserError("You already have an account with that name.");
    await q("update bank_account set name=$3 where firm_id=$1 and id=$2", [a.firmId, id, n]);
    await log(q, a, "Renamed bank account", `${old.name} to ${n}`);
  });
}
export const sites = async (d: Db, a: Actor) =>
  (await d.q(`select id, name, active from site where firm_id=$1 and ${MINE("site.id", "$2", "$3")} order by active desc, name`, [a.firmId, a.role, a.id]))
    .map((s) => ({ id: Number(s.id), name: s.name as string, active: s.active as boolean }));
export const accounts = async (d: Db, a: Actor) =>
  (office(a), await d.q("select id, name from bank_account where firm_id=$1 order by name", [a.firmId])).map((s) => ({ id: Number(s.id), name: s.name as string }));

export async function importStatement(d: Db, a: Actor, accountId: number, fileName: string, p: Parsed) {
  office(a);
  return d.tx(async (q) => {
    // Locking the account stops two uploads of the same file from racing.
    const acc = await q("select name from bank_account where firm_id=$1 and id=$2 for update", [a.firmId, accountId]);
    if (!acc.length) throw new UserError("Choose a bank account.");
    const known = new Set((await q("select fingerprint from bank_txn where account_id=$1 and txn_date between $2 and $3",
      [accountId, p.rows[0].date, p.rows[p.rows.length - 1].date])).map((r) => r.fingerprint));
    const unseen = p.rows.map((r, i) => ({ ...r, seq: i })).filter((r) => !known.has(r.fingerprint));
    // Payments that already came in by email: the statement confirms them, and their explanation stays.
    const mailed = (await q(`select ${KNOWN} from bank_txn where account_id=$1 and import_id is null and txn_date between $2::date-4 and $3::date+4`, [accountId, p.rows[0].date, p.rows[p.rows.length - 1].date])).map(asKnown);
    const pairs = pair(unseen, mailed), met = new Set(pairs.map(([i]) => i)), fresh = unseen.filter((_, i) => !met.has(i));
    const [b] = await q("insert into import_batch (firm_id, account_id, file_name, row_count, new_count, user_id) values ($1,$2,$3,$4,$5,$6) returning id",
      [a.firmId, accountId, fileName.slice(0, 120), p.rows.length, fresh.length, a.id]);
    if (fresh.length) await q(
      `insert into bank_txn (firm_id, account_id, import_id, txn_date, seq, description, ref, party, party_key, amount, balance, fingerprint)
       select $1, $2, $3, x.date, x.seq, x.description, x.ref, x.party, x."partyKey", x.amount, x.balance, x.fingerprint
       from jsonb_to_recordset($4::jsonb) as x(date date, seq int, description text, ref text, party text, "partyKey" text, amount bigint, balance bigint, fingerprint text)`,
      [a.firmId, accountId, b.id, JSON.stringify(fresh)]);
    for (const [i, j] of pairs) { const r = unseen[i]; await q(`update bank_txn set import_id=$2, txn_date=$3, seq=$4, description=$5, ref=$6, balance=$7, fingerprint=$8, party = case when party='Unknown' then $9 else party end, party_key = case when party_key='' then $10 else party_key end where id=$1`,
      [mailed[j].id, b.id, r.date, r.seq, r.description, r.ref, r.balance, r.fingerprint, r.party, r.partyKey]); }
    await log(q, a, "Uploaded statement", `${acc[0].name}: ${fresh.length} new, ${p.rows.length - fresh.length} already there`);
    return { added: fresh.length, duplicates: p.rows.length - fresh.length };
  });
}

/** For a file uploaded to the wrong account. Refused once any of its payments has been explained. */
export async function undoImport(d: Db, a: Actor, importId: number) {
  if (a.role !== "owner") throw new UserError("Only the owner can remove an upload.");
  await d.tx(async (q) => {
    const b = await q("select file_name from import_batch where firm_id=$1 and id=$2 for update", [a.firmId, importId]);
    if (!b.length) throw new UserError("Upload not found.");
    const rows = await q("select status from bank_txn where firm_id=$1 and import_id=$2 and email_key is null for update", [a.firmId, importId]);
    if (rows.some((r) => r.status === "done")) throw new UserError("Some payments in this upload are already explained, so it cannot be removed.");
    // Payments that also came by email go back to waiting for a statement.
    await q("update bank_txn set import_id=null, balance=null, fingerprint='email:' || email_key where firm_id=$1 and import_id=$2 and email_key is not null", [a.firmId, importId]);
    await q("delete from bank_txn where firm_id=$1 and import_id=$2", [a.firmId, importId]);
    await q("delete from import_batch where firm_id=$1 and id=$2", [a.firmId, importId]);
    await log(q, a, "Removed upload", b[0].file_name);
  });
}
export const imports = (d: Db, a: Actor) => (office(a), d.q(
  `select i.id::int, i.file_name, i.row_count, i.new_count, b.name as account, to_char(i.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') as day,
     exists (select 1 from bank_txn t where t.import_id=i.id and t.email_key is null and t.status='done') as used
   from import_batch i join bank_account b on b.id=i.account_id where i.firm_id=$1 order by i.id desc limit 20`, [a.firmId]));

export type Txn = {
  id: number; date: string; amount: number; description: string; ref: string; party: string; account: string;
  status: "open" | "done"; flagged: boolean; note: string; hidden: boolean;
  splits: { category: string; siteId: number | null; site: string | null; amount: number; personId: number | null; person: string | null; billId: number | null; payee: string | null; item: string; qty: number | null; unit: string }[];
  suggestion: { category: string; siteId: number | null; site: string | null; personId: number | null; person: string | null; payee: string | null; item: string; unit: string; times: number } | null;
  /** Date of another payment of the same amount to the same party within a week. */
  twin: string | null;
  /** Known only from a bank email so far. `stray`: a newer statement is in, and it was not on it. */
  emailed: boolean; stray: boolean;
};

export type Filter = { offset?:number; search?:string; category?:string; status?: "open" | "done"; from?: string; to?: string; siteId?: number; limit?: number };

/** The owner's personal payments: others see that money left, but not who it went to. */
function guard(t: Txn, a: Actor): Txn {
  if (a.role === "owner" || !t.splits.some((s) => s.category === "personal")) return t;
  return { ...t, hidden: true, party: "Owner's personal", description: "", ref: "", note: "" };
}

export async function transactions(d: Db, a: Actor, f: Filter = {}): Promise<Txn[]> {
  reader(a);
  const rows = await d.q(
    `select t.id, to_char(t.txn_date,'YYYY-MM-DD') as date, t.amount, t.description, t.ref, t.party, b.name as account, t.status, t.flagged, t.note,
       coalesce((select json_agg(json_build_object('category', l.category, 'siteId', l.site_id, 'site', s.name, 'amount', l.amount, 'personId', l.person_id, 'person', p.name, 'billId', l.bill_id, 'payee', pe.name, 'item', l.item, 'qty', l.qty, 'unit', l.unit) order by l.id)
         from allocation l left join site s on s.id=l.site_id left join app_user p on p.id=l.person_id left join payee pe on pe.id=l.payee_id where l.firm_id=t.firm_id and l.txn_id=t.id), '[]') as splits,
       case when t.status='open' and r.category is not null and (r.site_id is null or rs.active) and (r.person_id is null or rp.active)
         then json_build_object('category', r.category, 'siteId', r.site_id, 'site', rs.name, 'personId', r.person_id, 'person', rp.name, 'payee', rc.name, 'item', r.item, 'unit', r.unit, 'times', r.times) end as suggestion,
       (select to_char(max(w.txn_date),'YYYY-MM-DD') from bank_txn w where w.firm_id=t.firm_id and w.id<>t.id and t.amount<0 and w.amount=t.amount
         and t.party_key<>'' and w.party_key=t.party_key and w.txn_date between t.txn_date-7 and t.txn_date+7) as twin,
       t.import_id is null as emailed, t.import_id is null and exists (select 1 from bank_txn w where w.account_id=t.account_id and w.import_id is not null and w.txn_date>t.txn_date+1) as stray
     from bank_txn t join bank_account b on b.id=t.account_id
     left join vendor_rule r on r.firm_id=t.firm_id and r.party_key=t.party_key and t.party_key<>'' and r.direction = case when t.amount<0 then 'out' else 'in' end
     left join site rs on rs.id=r.site_id left join app_user rp on rp.id=r.person_id left join payee rc on rc.id=r.payee_id
     where t.firm_id=$1 and ($2::text is null or t.status=$2) and ($3::date is null or t.txn_date>=$3) and ($4::date is null or t.txn_date<=$4)
       and ($5::bigint is null or exists (select 1 from allocation l where l.firm_id=t.firm_id and l.txn_id=t.id and l.site_id=$5))
       and ($7::text is null or exists(select 1 from allocation l where l.firm_id=t.firm_id and l.txn_id=t.id and l.category=$7))
       and ($8::text is null or (($9::boolean or not exists(select 1 from allocation l where l.firm_id=t.firm_id and l.txn_id=t.id and l.category='personal'))
         and (strpos(lower(concat_ws(' ',t.party,t.description,t.ref,t.note)),lower($8))>0 or exists(
           select 1 from allocation l left join payee pe on l.payee_id=pe.id where l.firm_id=t.firm_id and l.txn_id=t.id and strpos(lower(concat_ws(' ',pe.name,l.item)),lower($8))>0))))
     order by t.txn_date desc, t.account_id, t.seq desc,t.id desc limit $6 offset $10`,
    [a.firmId, f.status ?? null, f.from ?? null, f.to ?? null, f.siteId ?? null, f.limit ?? 200, f.category||null, typeof f.search==="string"?f.search.trim().slice(0,100)||null:null, a.role==="owner", f.offset??0]);
  return rows.map((r) => guard({ ...r, id: Number(r.id), amount: Number(r.amount), hidden: false } as Txn, a));
}

export async function openCount(d: Db, a: Actor) {
  office(a);
  const [r] = await d.q("select count(*)::int as n, coalesce(sum(abs(amount)),0) as v, count(*) filter (where flagged)::int as f from bank_txn where firm_id=$1 and status='open'", [a.firmId]);
  return { count: r.n as number, value: Number(r.v), flagged: r.f as number };
}

/** Names are matched without regard to capitals or extra spaces, so the same firm is not saved twice. */
export async function savePayee(q: Sql, a: Actor, kind: string, name: string) {
  if (!DETAILS[kind]?.payee) throw new UserError("Choose what this payment was for.");
  const n = named(name, "person or company");
  const [made] = await q("insert into payee (firm_id, kind, name) values ($1,$2,$3) on conflict do nothing returning id", [a.firmId, kind, n]);
  if (made) { await log(q, a, "Added name", `${n} (${category(kind)!.label})`); return { id: Number(made.id), made: true }; }
  return { id: Number((await q("select id from payee where firm_id=$1 and kind=$2 and lower(name)=lower($3)", [a.firmId, kind, n]))[0].id), made: false };
}
export async function addPayee(d: Db, a: Actor, kind: string, name: string) {
  office(a);
  if (!(await d.tx((q) => savePayee(q, a, kind, name))).made) throw new UserError("You already have that name.");
}
export async function renamePayee(d: Db, a: Actor, id: number, name: string) {
  office(a);
  const n = named(name, "person or company");
  await d.tx(async (q) => {
    const [old] = await q("select name, kind from payee where firm_id=$1 and id=$2 for update", [a.firmId, id]);
    if (!old) throw new UserError("Choose a name from the list.");
    if ((await q("select 1 from payee where firm_id=$1 and kind=$2 and lower(name)=lower($3) and id<>$4", [a.firmId, old.kind, n, id])).length) throw new UserError("You already have that name.");
    if (old.name === n) return;
    await q("update payee set name=$3 where firm_id=$1 and id=$2", [a.firmId, id, n]);
    await q("update bill set party=$3 where firm_id=$1 and payee_id=$2", [a.firmId, id, n]);
    await log(q, a, "Renamed", `${old.name} to ${n}`);
  });
}
export type Payee = { kind: string; name: string };
/** Names only, for everyone who records payments. The ones paid most recently come first. */
export const payees = async (d: Db, a: Actor): Promise<Payee[]> => d.q(`select p.kind, p.name from payee p where p.firm_id=$1 order by greatest(
  (select max(t.txn_date) from allocation l join bank_txn t on t.id=l.txn_id where l.payee_id=p.id), (select max(c.entry_date) from cash_entry c where c.payee_id=p.id)) desc nulls last, p.name`, [a.firmId]);
/** Whose bill it is. A payment for a bill always belongs to them. */
export const billPayee = async (q: Sql, a: Actor, id: number) => { const [b] = await q("select payee_id from bill where firm_id=$1 and id=$2", [a.firmId, id]); return b?.payee_id ? Number(b.payee_id) : null; };
export type Known = { payees: Payee[]; items: { category: string; item: string; unit: string }[] };
/** Everything the firm has used before, latest first, to offer again. */
export const known = async (d: Db, a: Actor): Promise<Known> => ({ payees: await payees(d, a),
  items: (await d.q("select category, item, unit from (select distinct on (category, lower(item)) category, item, unit, id from allocation where firm_id=$1 and item<>'' order by category, lower(item), id desc) x order by id desc limit 200", [a.firmId])) as Known["items"] });
/** Keeps only what belongs to this kind of payment, in the spelling used before. */
async function details(q: Sql, a: Actor, s: Split) {
  const x = DETAILS[s.category], typed = (s.item ?? "").trim().replace(/\s+/g, " ");
  if (typed.length > 60) throw new UserError("Use a shorter name for what it was.");
  const item = !x || !typed ? "" : (await q("select item from allocation where firm_id=$1 and category=$2 and lower(item)=lower($3) order by id desc limit 1", [a.firmId, s.category, typed]))[0]?.item ?? x.items.find((i) => i.toLowerCase() === typed.toLowerCase()) ?? typed;
  const qty = x?.qty && s.qty != null ? s.qty : null;
  if (qty !== null && (!Number.isFinite(qty) || qty < 0.001 || qty > 1e9)) throw new UserError("Check the quantity. Use a number, such as 50 or 2.5.");
  const unit = x?.qty && UNITS.includes(s.unit ?? "") ? s.unit! : "";
  if (qty !== null && !unit) throw new UserError("Choose the unit for the quantity.");
  return { payee: (s.billId && (await billPayee(q, a, s.billId))) || (x?.payee && s.payee?.trim() ? (await savePayee(q, a, s.category, s.payee)).id : null), item, qty, unit };
}

export async function explain(d: Db, a: Actor, txnId: number, splits: Split[], note = "") {
  office(a);
  await d.tx(async (q) => {
    const [t] = await q("select amount, party_key, status from bank_txn where firm_id=$1 and id=$2 for update", [a.firmId, txnId]);
    if (!t) throw new UserError("Payment not found.");
    const before = await q("select category from allocation where firm_id=$1 and txn_id=$2", [a.firmId, txnId]);
    if (a.role !== "owner" && (before.some((b) => b.category === "personal") || splits.some((s) => s.category === "personal")))
      throw new UserError("Only the owner can mark or change personal payments.");
    const amount = Number(t.amount), dir: Direction = amount < 0 ? "out" : "in";
    if (!splits.length || splits.length > 20) throw new UserError("Choose what this payment was for.");
    if (splits.length > 1 && splits.some((s) => s.category === "personal")) throw new UserError("A personal payment cannot be split.");
    for (const s of splits) {
      const c = category(s.category);
      if (!c || c.dir !== dir) throw new UserError("Choose what this payment was for.");
      if (!Number.isSafeInteger(s.amount) || s.amount <= 0) throw new UserError("Each part needs an amount above zero.");
      if (c.site && !s.siteId) throw new UserError(`Choose a site for ${c.label}.`);
      if (!c.site) s.siteId = null;
      if (c.person && !s.personId) throw new UserError("Choose which supervisor. Add them in Setup first.");
      if (!c.person) s.personId = null;
    }
    const total = splits.reduce((x, s) => x + s.amount, 0);
    if (total !== Math.abs(amount)) throw new UserError(`The parts add up to ${inr(total)}, but the payment is ${inr(Math.abs(amount))}.`);
    const ids = [...new Set(splits.flatMap((s) => (s.siteId ? [s.siteId] : [])))];
    if (ids.length) {
      const ok = await q("select id from site where firm_id=$1 and id = any($2::bigint[])", [a.firmId, ids]);
      if (ok.length !== ids.length) throw new UserError("Choose a site from the list.");
    }
    for (const s of splits) if (s.personId) await checkSupervisor(q, a, s.personId);
    const more = [];
    for (const s of splits) more.push(await details(q, a, s));
    await q("delete from allocation where firm_id=$1 and txn_id=$2", [a.firmId, txnId]);
    for (const [i, s] of splits.entries()) {
      if (s.billId) await checkBill(q, a, s.billId, s.category, s.siteId, s.amount);
      await q("insert into allocation (firm_id, txn_id, site_id, category, amount, person_id, bill_id, payee_id, item, qty, unit) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)", [a.firmId, txnId, s.siteId, s.category, s.amount, s.personId ?? null, s.billId ?? null, more[i].payee, more[i].item, more[i].qty, more[i].unit]);
    }
    await q("update bank_txn set status='done', flagged=false, note=$3 where firm_id=$1 and id=$2", [a.firmId, txnId, note.trim().slice(0, 300)]);
    // Learn only from whole payments. Personal ones are not learnt, so they never show up as a suggestion to others.
    if (splits.length === 1 && t.party_key && splits[0].category !== "personal") await q(
      `insert into vendor_rule (firm_id, party_key, direction, category, site_id, person_id, payee_id, item, unit) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       on conflict (firm_id, party_key, direction) do update set category=excluded.category, site_id=excluded.site_id, person_id=excluded.person_id, payee_id=excluded.payee_id, item=excluded.item, unit=excluded.unit,
         times = case when vendor_rule.category=excluded.category and vendor_rule.person_id is not distinct from excluded.person_id and vendor_rule.payee_id is not distinct from excluded.payee_id and vendor_rule.item=excluded.item and vendor_rule.site_id is not distinct from excluded.site_id then vendor_rule.times+1 else 1 end`,
      [a.firmId, t.party_key, dir, splits[0].category, splits[0].siteId, splits[0].personId ?? null, more[0].payee, more[0].item, more[0].unit]);
    const detail = splits.some((s) => s.category === "personal") || before.some((b) => b.category === "personal") ? "Private"
      : splits.map((s) => `${category(s.category)!.label} ${inr(s.amount)}`).join(", ");
    await log(q, a, t.status === "done" ? "Changed explanation" : "Explained payment", detail, txnId);
  });
}

export async function checkSupervisor(q: Sql, a: Actor, id: number) {
  if (!(await q("select 1 from app_user where firm_id=$1 and id=$2 and role='supervisor'", [a.firmId, id])).length) throw new UserError("Choose a supervisor from the list.");
}

export const SETTLED = `(select coalesce(sum(l.amount),0) from allocation l where l.bill_id=b.id) + (select coalesce(sum(c.amount),0) from cash_entry c where c.bill_id=b.id and c.status='ok')`;

/** A payment can settle a bill of the same site, up to what is still owed. */
export async function checkBill(q: Sql, a: Actor, id: number, cat: string, siteId: number | null, amount: number) {
  const [b] = await q("select id, kind, site_id, closed, amount, party from bill where firm_id=$1 and id=$2 for update", [a.firmId, id]);
  const c = category(cat)!;
  if (!b || b.closed) throw new UserError("That bill is not open any more.");
  if (b.kind === "payable" ? c.dir !== "out" || c.effect !== "spend" : cat !== "client") throw new UserError("That bill does not fit this kind of payment.");
  if (Number(b.site_id) !== siteId) throw new UserError("That bill belongs to another site.");
  const [{ s }] = await q(`select ${SETTLED} as s from bill b where b.id=$1`, [id]);
  const left = Number(b.amount) - Number(s);
  if (amount > left) throw new UserError(`Only ${inr(left)} is still due on that bill. Split the payment if it covers more.`);
}

export async function setFlag(d: Db, a: Actor, txnId: number, flagged: boolean) {
  office(a);
  const r = await d.q("update bank_txn set flagged=$3 where firm_id=$1 and id=$2 and status='open' returning id", [a.firmId, txnId, flagged]);
  if (r.length) await log(d.q, a, flagged ? "Marked as not recognised" : "Removed 'not recognised' mark", "", txnId);
}

export type SiteLine = { site: string; siteId: number; received: number; paid: number; cash: number; byCategory: Record<string, number> };
export type Report = {
  from: string; to: string; moneyIn: number; moneyOut: number; openCount: number; openValue: number; explainedPct: number | null; cashSpent: number; cashPending: number;
  sites: SiteLine[]; other: { category: string; amount: number }[];
};

/** Money in and out always equals the bank. Unexplained money is shown apart and never counted against a site. */
export async function report(d: Db, a: Actor, from: string, to: string): Promise<Report> {
  reader(a);
  const [t] = await d.q(
    `select coalesce(sum(amount) filter (where amount>0),0) as i, coalesce(-sum(amount) filter (where amount<0),0) as o,
       count(*) filter (where status='open')::int as n, coalesce(sum(abs(amount)) filter (where status='open'),0) as v
     from bank_txn where firm_id=$1 and txn_date between $2 and $3`, [a.firmId, from, to]);
  const rows = await d.q(
    `select l.site_id, s.name, l.category, sum(l.amount) as amount from allocation l join bank_txn t on t.id=l.txn_id left join site s on s.id=l.site_id
     where l.firm_id=$1 and t.txn_date between $2 and $3 group by 1,2,3 order by s.name, l.category`, [a.firmId, from, to]);
  const cash = await d.q(
    `select c.site_id, s.name, c.category, sum(c.amount) as amount from cash_entry c left join site s on s.id=c.site_id
     where c.firm_id=$1 and c.kind='spent' and c.status='ok' and c.entry_date between $2 and $3 group by 1,2,3`, [a.firmId, from, to]);
  const [p] = await d.q("select count(*)::int as n from cash_entry where firm_id=$1 and kind='spent' and status='pending' and entry_date between $2 and $3", [a.firmId, from, to]);
  const bySite = new Map<number, SiteLine>();
  const other: Report["other"] = [];
  for (const r of [...rows, ...cash.map((x) => ({ ...x, cash: true }) as Record<string, any>)]) {
    const c = category(r.category)!, amount = Number(r.amount);
    if (!r.site_id) {
      const same = other.find((o) => o.category === r.category);
      if (same) same.amount += amount; else other.push({ category: r.category, amount });
      continue;
    }
    const id = Number(r.site_id);
    const s: SiteLine = bySite.get(id) ?? { site: r.name, siteId: id, received: 0, paid: 0, cash: 0, byCategory: {} };
    bySite.set(id, s);
    if (c.effect === "received") s.received += c.dir === "in" ? amount : -amount;
    if (c.effect === "spend") s.paid += c.dir === "out" ? amount : -amount;
    if (r.cash) s.cash += amount;
    s.byCategory[r.category] = (s.byCategory[r.category] ?? 0) + amount;
  }
  const moneyIn = Number(t.i), moneyOut = Number(t.o), openValue = Number(t.v), all = moneyIn + moneyOut;
  return { from, to, moneyIn, moneyOut, openCount: t.n, openValue, explainedPct: all ? Math.floor(((all - openValue) / all) * 100) : null, cashSpent: cash.reduce((x, r) => x + Number(r.amount), 0), cashPending: p.n,
    sites: [...bySite.values()].sort((x, y) => x.site.localeCompare(y.site)), other };
}

export async function latestDate(d: Db, a: Actor): Promise<string | null> {
  reader(a);
  return (await d.q("select to_char(greatest((select max(txn_date) from bank_txn where firm_id=$1), (select max(entry_date) from cash_entry where firm_id=$1 and kind='spent' and status in ('ok','pending'))),'YYYY-MM-DD') as x", [a.firmId]))[0].x;
}
export const history = (d: Db, a: Actor) => (office(a), d.q(
  `select to_char(l.at at time zone 'Asia/Kolkata','DD Mon YYYY HH24:MI') as at, u.name, l.action, l.detail, l.txn_id::int,
     to_char(t.txn_date,'YYYY-MM-DD') as date, t.amount::text as amount,
     case when $2='owner' or not exists (select 1 from allocation x where x.txn_id=t.id and x.category='personal') then t.party else 'Owner''s personal' end as party
   from audit_log l join app_user u on u.id=l.user_id left join bank_txn t on t.id=l.txn_id
   where l.firm_id=$1 order by l.id desc limit 200`, [a.firmId, a.role]));
