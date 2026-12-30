import type { Db } from "./db";
import { balances, bills, today } from "./cash";
import { inr } from "./money";
import { owed } from "./owed";
import { log, office, UserError, type Actor } from "./service";
import { earned, work } from "./wages";

export type Bank = { id: number; name: string; /** Null until a statement with balances, or a typed balance. */ balance: number | null; at: string | null };
export type Money = { banks: Bank[]; cash: number; owe: number; held: number; /** Below zero: short. Null while a bank balance is not known. */ after: number | null };
/** What each bank account should hold: its newest known balance, and every payment since. */
export async function banks(d: Db, a: Actor): Promise<Bank[]> {
  office(a);
  return (await d.q(`select b.id, b.name, to_char(coalesce(x.at, b.balance_at),'YYYY-MM-DD') as at,
      case when x.at is not null then x.balance + (select coalesce(sum(t.amount),0) from bank_txn t where t.account_id=b.id and t.balance is null and t.txn_date >= x.at)
        when b.balance is not null then b.balance + (select coalesce(sum(t.amount),0) from bank_txn t where t.account_id=b.id and t.txn_date > b.balance_at) end as balance
    from bank_account b left join lateral (select t.txn_date as at, t.balance from bank_txn t where t.account_id=b.id and t.balance is not null and (b.balance_at is null or t.txn_date >= b.balance_at) order by t.txn_date desc, t.import_id desc, t.seq desc limit 1) x on true
    where b.firm_id=$1 order by b.name`, [a.firmId])).map((r) => ({ id: Number(r.id), name: r.name, at: r.at, balance: r.balance === null ? null : Number(r.balance) }));
}
/** The closing balance of a day that is over, so that no payment of that day is counted twice. */
export async function setBalance(d: Db, a: Actor, id: number, balance: number, at: string) {
  office(a);
  if (!Number.isSafeInteger(balance) || Math.abs(balance) > 1e13) throw new UserError("Check the balance.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(at) || Number.isNaN(Date.parse(at)) || at >= today()) throw new UserError("Choose yesterday or an earlier day.");
  const [b] = await d.q("update bank_account set balance=$3, balance_at=$4 where firm_id=$1 and id=$2 returning name", [a.firmId, id, balance, at]);
  if (!b) throw new UserError("Choose a bank account.");
  await log(d.q, a, "Set bank balance", `${b.name}, ${inr(balance)} on ${at}`);
}
/** If everyone were paid today, what would be left. */
export async function money(d: Db, a: Actor): Promise<Money> {
  const [b, c, p, l] = await Promise.all([banks(d, a), balances(d, a), owed(d, a), bills(d, a)]);
  const cash = c.reduce((t, x) => t + x.inHand, 0), owe = p.reduce((t, x) => t + x.left, 0) + l.filter((x) => x.kind === "payable" && !x.payeeId).reduce((t, x) => t + x.left, 0);
  return { banks: b, cash, owe, held: p.reduce((t, x) => t + x.held, 0), after: b.length && b.every((x) => x.balance !== null) ? b.reduce((t, x) => t + x.balance!, 0) + cash - owe : null };
}

export const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const payday = async (d: Db, a: Actor) => Number((await d.q("select payday from firm where id=$1", [a.firmId]))[0].payday);
export async function setPayday(d: Db, a: Actor, day: number) {
  office(a);
  if (!Number.isInteger(day) || day < 0 || day > 6) throw new UserError("Choose a day.");
  await d.q("update firm set payday=$2 where id=$1", [a.firmId, day]);
  await log(d.q, a, "Set payday", DAYS[day]);
}
const move = (date: string, n: number) => new Date(Date.parse(date) + n * 864e5).toISOString().slice(0, 10);
/** The 7 days that end on the payday on or after `date`. */
export function week(date: string, day: number) {
  const end = move(date, (day - new Date(date).getUTCDay() + 7) % 7);
  return Array.from({ length: 7 }, (_, i) => move(end, i - 6));
}
/** Wages handed over in cash. Each person's money is shared over the sites they worked at, by what they earned there this week. */
export async function payWages(d: Db, a: Actor, list: { id: number; amount: number }[], key: string) {
  office(a);
  if (!/^[\w-]{8,64}$/.test(key)) throw new UserError("Reload the page and try again.");
  if (!list.length || list.length > 200 || new Set(list.map((x) => x.id)).size !== list.length) throw new UserError("Choose who was paid.");
  const now = today(), days = week(now, await payday(d, a)), [all, done] = await Promise.all([owed(d, a), work(d, a, days[0], now)]);
  await d.tx(async (q) => {
    // One at a time for a firm, so that a repeated request sees the first one.
    await q("select 1 from firm where id=$1 for update", [a.firmId]);
    if ((await q("select 1 from cash_entry where firm_id=$1 and starts_with(client_key, $2 || '-') limit 1", [a.firmId, key])).length) return;
    for (const { id, amount } of list) {
      const p = all.find((x) => x.id === id && x.wage);
      if (!p) throw new UserError("Choose a name from the list.");
      if (!Number.isSafeInteger(amount) || amount <= 0 || amount > 1e10) throw new UserError(`Check the amount for ${p.name}.`);
      const open = p.sites.filter((s) => s.agreed === null && s.earned > 0), here = open.map((s) => ({ id: s.siteId, w: done.filter((x) => x.payeeId === id && x.siteId === s.siteId).reduce((t, x) => t + earned(x), 0) }));
      const share = here.some((s) => s.w) ? here.filter((s) => s.w) : open.map((s) => ({ id: s.siteId, w: s.earned }));
      if (!share.length) throw new UserError(`Set the daily rate for ${p.name} first.`);
      const total = share.reduce((t, s) => t + s.w, 0); let left = amount;
      for (const [i, s] of share.entries()) {
        const x = i === share.length - 1 ? left : Math.min(left, Math.round((amount * s.w) / total / 100) * 100); left -= x;
        if (x > 0) await q("insert into cash_entry (firm_id, person_id, kind, entry_date, site_id, category, amount, note, status, client_key, created_by, payee_id) values ($1,$2,'spent',$3,$4,'labour',$5,'Wages','ok',$6,$2,$7)", [a.firmId, a.id, now, s.id, x, `${key}-${id}-${s.id}`, id]);
      }
    }
    await log(q, a, "Paid wages in cash", `${list.length === 1 ? all.find((x) => x.id === list[0].id)!.name : `${list.length} people`}, ${inr(list.reduce((t, x) => t + x.amount, 0))}`);
  });
}
