import type { Db } from "./db";
import { DETAILS } from "./categories";
import { bills } from "./cash";
import { inr } from "./money";
import { EARNED } from "./wages";
import { log, office, UserError, type Actor } from "./service";

/** One person or company at one site. `left` below zero means paid more than agreed. */
export type SiteOwed = { siteId: number; site: string; agreed: number | null; before: number; bank: number; cash: number; waiting: number; bills: number; earned: number; /** Part of the agreed price kept back until the work is finished. Not in `left`. */ held: number; holdPct: number; left: number };
/** Daily wages, over all sites without a fixed price, because one payment often covers several sites. `left` below zero is an advance. */
export type Wage = { days: number; earned: number; before: number; paid: number; left: number; since: string; noRate: number };
export type Owed = { id: number; kind: string; name: string; paid: number; waiting: number; left: number; held: number; over: number; wage: Wage | null; sites: SiteOwed[]; last: { date: string; amount: number; site: string; cash: boolean }[] };
/**
 * What is left to pay each person. Where an amount was agreed for a site, it is that amount less everything paid.
 * Daily work at such a site is extra. Everywhere else it is their unpaid bills, and for daily workers what they earned less what they were paid since their first marked day.
 * The two are never added together, because bills are usually part of the agreed amount.
 */
export async function owed(d: Db, a: Actor): Promise<Owed[]> {
  office(a);
  const [names, pays, deals, days, open, sites] = await Promise.all([
    d.q("select id, kind, name, old_advance from payee where firm_id=$1 order by lower(name)", [a.firmId]),
    d.q(`select l.payee_id, l.site_id, l.amount, to_char(t.txn_date,'YYYY-MM-DD') as date, 'bank' as how, l.id from allocation l join bank_txn t on t.id=l.txn_id where l.firm_id=$1 and l.payee_id is not null and l.site_id is not null
      union all select c.payee_id, c.site_id, c.amount, to_char(c.entry_date,'YYYY-MM-DD'), case c.status when 'ok' then 'cash' else 'waiting' end, c.id from cash_entry c where c.firm_id=$1 and c.payee_id is not null and c.site_id is not null and c.kind='spent' and c.status in ('ok','pending')
      order by date desc, id desc`, [a.firmId]),
    d.q("select payee_id, site_id, amount, paid_before, hold_pct from agreement where firm_id=$1", [a.firmId]),
    d.q(`select payee_id, site_id, to_char(min(work_date),'YYYY-MM-DD') as since, sum(count) as days, coalesce(sum(${EARNED}),0) as earned, count(*) filter (where rate is null)::int as blank from work_day where firm_id=$1 group by payee_id, site_id`, [a.firmId]),
    bills(d, a), d.q("select id, name from site where firm_id=$1 order by name", [a.firmId])]);
  const all = new Map(names.map((n) => [Number(n.id), { n, at: new Map<number, SiteOwed>(), last: [] as Owed["last"] }])), title = new Map(sites.map((s) => [Number(s.id), s.name as string]));
  const spot = (payee: number, siteId: number) => {
    const at = all.get(payee)!.at;
    if (!at.has(siteId)) at.set(siteId, { siteId, site: title.get(siteId)!, agreed: null, before: 0, bank: 0, cash: 0, waiting: 0, bills: 0, earned: 0, held: 0, holdPct: 0, left: 0 });
    return at.get(siteId)!;
  };
  for (const x of deals) Object.assign(spot(Number(x.payee_id), Number(x.site_id)), { agreed: Number(x.amount), before: Number(x.paid_before), holdPct: Number(x.hold_pct) });
  const wages = new Map<number, Wage>();
  for (const w of days) {
    const id = Number(w.payee_id), s = spot(id, Number(w.site_id)); s.earned = Number(w.earned);
    if (s.agreed !== null) continue;
    const x = wages.get(id) ?? { days: 0, earned: 0, before: Number(all.get(id)!.n.old_advance), paid: 0, left: 0, since: w.since, noRate: 0 };
    x.days += Number(w.days); x.earned += s.earned; x.noRate += w.blank; if (w.since < x.since) x.since = w.since; wages.set(id, x);
  }
  for (const p of pays) {
    const id = Number(p.payee_id), siteId = Number(p.site_id), amount = Number(p.amount), last = all.get(id)!.last;
    spot(id, siteId)[p.how as "bank" | "cash" | "waiting"] += amount;
    const w = wages.get(id); if (w && p.how !== "waiting" && p.date >= w.since && spot(id, siteId).agreed === null) w.paid += amount;
    if (p.how !== "waiting" && last.length < 5) last.push({ date: p.date, amount, site: title.get(siteId)!, cash: p.how === "cash" });
  }
  for (const b of open) if (b.kind === "payable" && b.payeeId) spot(b.payeeId, b.siteId).bills += b.left;
  return [...all].map(([id, { n, at, last }]) => {
    const list = [...at.values()].sort((x, y) => x.site.localeCompare(y.site)), sum = (f: (s: SiteOwed) => number) => list.reduce((t, s) => t + f(s), 0);
    for (const s of list) { s.left = s.agreed === null ? s.bills : s.agreed + s.earned - s.before - s.bank - s.cash; if (s.agreed !== null) { s.held = Math.max(0, Math.min(s.left, Math.round((s.agreed * s.holdPct) / 100))); s.left -= s.held; } }
    const wage = wages.get(id) ?? null; if (wage) wage.left = wage.earned - wage.before - wage.paid;
    return { id, kind: n.kind, name: n.name, paid: sum((s) => s.before + s.bank + s.cash), waiting: sum((s) => s.waiting), left: sum((s) => Math.max(0, s.left)) + Math.max(0, wage?.left ?? 0), held: sum((s) => s.held), over: sum((s) => Math.max(0, -s.left)), wage, sites: list, last };
  }).sort((x, y) => y.left - x.left || y.over - x.over);
}
/** `amount` null removes the agreement. `before` is what was paid before the firm started using the app. */
export async function setAgreement(d: Db, a: Actor, payeeId: number, siteId: number, amount: number | null, before: number, holdPct = 0) {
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
  if (![0, 5, 10].includes(holdPct)) throw new UserError("Choose how much to hold back.");
  await d.q("insert into agreement (firm_id, payee_id, site_id, amount, paid_before, hold_pct) values ($1,$2,$3,$4,$5,$6) on conflict (payee_id, site_id) do update set amount=excluded.amount, paid_before=excluded.paid_before, hold_pct=excluded.hold_pct", [a.firmId, payeeId, siteId, amount, before, holdPct]);
  await log(d.q, a, "Set agreed amount", `${p.name}, ${s.name}, ${inr(amount)}${holdPct ? `, ${holdPct}% held back` : ""}`);
}
