import type { Db } from "./db";
import { DETAILS } from "./categories";
import { bills } from "./cash";
import { inr } from "./money";
import { log, office, UserError, type Actor } from "./service";

/** One person or company at one site. `left` below zero means paid more than agreed. */
export type SiteOwed = { siteId: number; site: string; agreed: number | null; before: number; bank: number; cash: number; waiting: number; bills: number; left: number };
export type Owed = { id: number; kind: string; name: string; paid: number; waiting: number; left: number; over: number; sites: SiteOwed[]; last: { date: string; amount: number; site: string; cash: boolean }[] };
/**
 * What is left to pay each person. Where an amount was agreed for a site, it is that amount less everything paid.
 * Otherwise it is their unpaid bills. The two are never added together, because bills are usually part of the agreed amount.
 */
export async function owed(d: Db, a: Actor): Promise<Owed[]> {
  office(a);
  const [names, pays, deals, open, sites] = await Promise.all([
    d.q("select id, kind, name from payee where firm_id=$1 order by lower(name)", [a.firmId]),
    d.q(`select l.payee_id, l.site_id, l.amount, to_char(t.txn_date,'YYYY-MM-DD') as date, 'bank' as how, l.id from allocation l join bank_txn t on t.id=l.txn_id where l.firm_id=$1 and l.payee_id is not null and l.site_id is not null
      union all select c.payee_id, c.site_id, c.amount, to_char(c.entry_date,'YYYY-MM-DD'), case c.status when 'ok' then 'cash' else 'waiting' end, c.id from cash_entry c where c.firm_id=$1 and c.payee_id is not null and c.site_id is not null and c.kind='spent' and c.status in ('ok','pending')
      order by date desc, id desc`, [a.firmId]),
    d.q("select payee_id, site_id, amount, paid_before from agreement where firm_id=$1", [a.firmId]),
    bills(d, a), d.q("select id, name from site where firm_id=$1 order by name", [a.firmId])]);
  const all = new Map(names.map((n) => [Number(n.id), { n, at: new Map<number, SiteOwed>(), last: [] as Owed["last"] }])), title = new Map(sites.map((s) => [Number(s.id), s.name as string]));
  const spot = (payee: number, siteId: number) => {
    const at = all.get(payee)!.at;
    if (!at.has(siteId)) at.set(siteId, { siteId, site: title.get(siteId)!, agreed: null, before: 0, bank: 0, cash: 0, waiting: 0, bills: 0, left: 0 });
    return at.get(siteId)!;
  };
  for (const x of deals) Object.assign(spot(Number(x.payee_id), Number(x.site_id)), { agreed: Number(x.amount), before: Number(x.paid_before) });
  for (const p of pays) {
    const id = Number(p.payee_id), siteId = Number(p.site_id), amount = Number(p.amount), last = all.get(id)!.last;
    spot(id, siteId)[p.how as "bank" | "cash" | "waiting"] += amount;
    if (p.how !== "waiting" && last.length < 5) last.push({ date: p.date, amount, site: title.get(siteId)!, cash: p.how === "cash" });
  }
  for (const b of open) if (b.kind === "payable" && b.payeeId) spot(b.payeeId, b.siteId).bills += b.left;
  return [...all].map(([id, { n, at, last }]) => {
    const list = [...at.values()].sort((x, y) => x.site.localeCompare(y.site)), sum = (f: (s: SiteOwed) => number) => list.reduce((t, s) => t + f(s), 0);
    for (const s of list) s.left = s.agreed === null ? s.bills : s.agreed - s.before - s.bank - s.cash;
    return { id, kind: n.kind, name: n.name, paid: sum((s) => s.before + s.bank + s.cash), waiting: sum((s) => s.waiting), left: sum((s) => Math.max(0, s.left)), over: sum((s) => Math.max(0, -s.left)), sites: list, last };
  }).sort((x, y) => y.left - x.left || y.over - x.over);
}
/** `amount` null removes the agreement. `before` is what was paid before the firm started using the app. */
export async function setAgreement(d: Db, a: Actor, payeeId: number, siteId: number, amount: number | null, before: number) {
  office(a);
  const [p] = await d.q("select name, kind from payee where firm_id=$1 and id=$2", [a.firmId, payeeId]);
  if (!p || !DETAILS[p.kind]?.agreed) throw new UserError("Choose a name from the list.");
  const [s] = await d.q("select name from site where firm_id=$1 and id=$2", [a.firmId, siteId]);
  if (!s) throw new UserError("Choose a site.");
  if (amount === null) {
    if ((await d.q("delete from agreement where firm_id=$1 and payee_id=$2 and site_id=$3 returning 1", [a.firmId, payeeId, siteId])).length) await log(d.q, a, "Removed agreed amount", `${p.name}, ${s.name}`);
    return;
  }
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > 1e12) throw new UserError("Enter an agreed amount above zero.");
  if (!Number.isSafeInteger(before) || before < 0 || before > 1e12) throw new UserError("Check the amount already paid.");
  await d.q("insert into agreement (firm_id, payee_id, site_id, amount, paid_before) values ($1,$2,$3,$4,$5) on conflict (payee_id, site_id) do update set amount=excluded.amount, paid_before=excluded.paid_before", [a.firmId, payeeId, siteId, amount, before]);
  await log(d.q, a, "Set agreed amount", `${p.name}, ${s.name}, ${inr(amount)}`);
}
