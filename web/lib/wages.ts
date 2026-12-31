import type { Db } from "./db";
import { DETAILS } from "./categories";
import { today } from "./cash";
import { inr } from "./money";
import { log, MINE, office, savePayee, UserError, writer, type Actor } from "./service";

export const daysAgo = (n: number) => new Date(Date.parse(today()) - n * 864e5).toISOString().slice(0, 10);
/** How far back days can be marked. Supervisors only correct the last week, so paid weeks do not change quietly. */
export const firstDay = (a: Actor) => daysAgo(a.role === "supervisor" ? 7 : 60);
/** `count` is people times days: 0.5 is a half day, 3 is three masons under one head mason. */
export type Work = { id: number; payeeId: number; name: string; item: string; siteId: number; site: string; date: string; count: number; rate: number | null; by: string; /** Extra hours of everyone on this line together. */ ot: number; otTimes: number };
/** A day is 8 hours. One extra hour is an eighth of the daily rate, times what the firm pays for overtime. The same sum is in EARNED. */
export const earned = (w: Pick<Work, "count" | "rate" | "ot" | "otTimes">) => (w.rate === null ? 0 : Math.round(w.count * w.rate + (w.ot * w.rate * w.otTimes) / 8));
export const EARNED = "round(count*rate + ot_hours*rate*ot_times/8)";
export const OT_TIMES = [1, 1.5, 2];
export const otTimes = async (d: Db, a: Actor) => Number((await d.q("select ot_times from firm where id=$1", [a.firmId]))[0].ot_times);
/** Counts for days marked from now on. */
export async function setOvertime(d: Db, a: Actor, times: number) {
  office(a);
  if (!OT_TIMES.includes(times)) throw new UserError("Choose how overtime is paid.");
  await d.q("update firm set ot_times=$2 where id=$1", [a.firmId, times]);
  await log(d.q, a, "Set overtime pay", `${times} times the normal hour`);
}
/** Supervisors never receive rates. */
export async function work(d: Db, a: Actor, from = firstDay(a), to = today()): Promise<Work[]> {
  return (await d.q(`select w.id, w.payee_id, p.name, w.item, w.site_id, s.name as site, to_char(w.work_date,'YYYY-MM-DD') as date, w.count, w.rate, w.ot_hours, w.ot_times, u.name as by
    from work_day w join payee p on p.id=w.payee_id join site s on s.id=w.site_id join app_user u on u.id=w.created_by where w.firm_id=$1 and w.work_date between $2 and $3 and ${MINE("w.site_id", "$4", "$5")} order by w.work_date desc, p.name, w.item`, [a.firmId, from, to, a.role, a.id]))
    .map((r) => ({ id: Number(r.id), payeeId: Number(r.payee_id), name: r.name, item: r.item, siteId: Number(r.site_id), site: r.site, date: r.date, count: Number(r.count), rate: a.role === "supervisor" || r.rate === null ? null : Number(r.rate), by: r.by, ot: Number(r.ot_hours), otTimes: a.role === "supervisor" ? 1 : Number(r.ot_times) }));
}
const goodRate = (n: number) => { if (!Number.isSafeInteger(n) || n <= 0 || n > 1e8) throw new UserError("Check the daily rate."); return n; };
export type Line = { name: string; item: string; count: number; rate?: number | null; /** Left out: overtime stays as it was. */ ot?: number | null };
/** Marking the same day again corrects it, so nobody is counted twice. A count of 0 removes the day. */
export async function markWork(d: Db, a: Actor, date: string, siteId: number, lines: Line[], offlineKey?: string) {
  writer(a);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)) || date > today()) throw new UserError("Choose a day that is not in the future.");
  if (date < firstDay(a)) throw new UserError(a.role === "supervisor" ? "You can mark the last 7 days. Ask the owner to change older ones." : "Choose a day in the last 60 days.");
  if (!lines.length || lines.length > 100) throw new UserError("Mark at least one worker.");
  await d.tx(async (q) => {
    const [site] = await q(`select name from site where firm_id=$1 and id=$2 and active and ${MINE("site.id", "$3", "$4")}`, [a.firmId, siteId, a.role, a.id]);
    if (!site) throw new UserError("Choose a site.");
    if(offlineKey){
      if(!/^[\w-]{8,64}$/.test(offlineKey)||lines.length!==1||lines[0].count<=0) throw new UserError("Check the offline attendance.");
      const saved=await q("insert into attendance_receipt(firm_id,user_id,client_key) values($1,$2,$3) on conflict do nothing returning user_id",[a.firmId,a.id,offlineKey]);
      if(!saved.length) return;
    }
    for (const l of lines) {
      if (!Number.isFinite(l.count) || l.count < 0 || l.count > 200 || l.count * 2 % 1) throw new UserError(`Check the number for ${l.name}. Use full or half days, such as 1, 0.5 or 3.`);
      if (l.ot != null && (!Number.isFinite(l.ot) || l.ot < 0 || l.ot > 16 * Math.max(1, Math.ceil(l.count)) || l.ot * 2 % 1)) throw new UserError(`Check the overtime hours for ${l.name}.`);
      const { id } = await savePayee(q, a, "labour", l.name), typed = l.item.trim().replace(/\s+/g, " ").slice(0, 60);
      const item = (await q("select item from work_day where firm_id=$1 and lower(item)=lower($2) limit 1", [a.firmId, typed]))[0]?.item ?? DETAILS.labour.items.find((i) => i.toLowerCase() === typed.toLowerCase()) ?? typed;
      if (!l.count) { await q("delete from work_day where payee_id=$1 and site_id=$2 and work_date=$3 and item=$4", [id, siteId, date, item]); continue; }
      if (a.role !== "supervisor" && l.rate != null) await q("insert into day_rate (firm_id, payee_id, item, rate) values ($1,$2,$3,$4) on conflict (payee_id, item) do update set rate=excluded.rate", [a.firmId, id, item, goodRate(l.rate)]);
      const changed = await q(`insert into work_day (firm_id, payee_id, site_id, work_date, item, count, rate, created_by, ot_hours, ot_times) values ($1,$2,$3,$4,$5,$6,(select rate from day_rate where payee_id=$2 and item=$5),$7,coalesce($8::numeric,0),(select ot_times from firm where id=$1))
        on conflict (payee_id, site_id, work_date, item) do ${offlineKey ? "nothing" : "update set count=excluded.count, rate=coalesce(work_day.rate, excluded.rate), created_by=excluded.created_by, ot_hours=coalesce($8::numeric, work_day.ot_hours)"} returning id`, [a.firmId, id, siteId, date, item, l.count, a.id, l.ot ?? null]);
      if (!changed.length) throw new UserError("Attendance already exists. Check the online record before discarding this entry.");
      await q("update work_day w set rate=r.rate from day_rate r where r.payee_id=w.payee_id and r.item=w.item and w.payee_id=$1 and w.item=$2 and w.rate is null", [id, item]);
    }
    await log(q, a, "Marked workers", `${site.name}, ${date}: ${lines.map((l) => `${l.name} ${l.count}${l.ot ? ` + ${l.ot}h` : ""}`).join(", ")}`.slice(0, 500));
  });
}
const worker = async (d: Db, a: Actor, id: number) => {
  office(a);
  const [p] = await d.q("select name from payee where firm_id=$1 and id=$2 and kind='labour'", [a.firmId, id]);
  if (!p) throw new UserError("Choose a name from the list.");
  return p.name as string;
};
/** A new rate counts from a day. Days before it keep the old one. */
export async function setRate(d: Db, a: Actor, id: number, item: string, rate: number, from: string) {
  const name = await worker(d, a, id); goodRate(rate);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || Number.isNaN(Date.parse(from))) throw new UserError("Choose a valid date.");
  await d.tx(async (q) => {
    if (!(await q("select 1 from work_day where payee_id=$1 and item=$2 limit 1", [id, item])).length) throw new UserError("Mark a day for this type of work first.");
    await q("insert into day_rate (firm_id, payee_id, item, rate) values ($1,$2,$3,$4) on conflict (payee_id, item) do update set rate=excluded.rate", [a.firmId, id, item, rate]);
    await q("update work_day set rate=$3 where payee_id=$1 and item=$2 and (rate is null or work_date>=$4)", [id, item, rate, from]);
    await log(q, a, "Set daily rate", `${[name, item].filter(Boolean).join(", ")}: ${inr(rate)} from ${from}`);
  });
}
/** What they already owed the firm when their days were first marked. */
export async function setAdvance(d: Db, a: Actor, id: number, amount: number) {
  const name = await worker(d, a, id);
  if (!Number.isSafeInteger(amount) || amount < 0 || amount > 1e12) throw new UserError("Check the advance amount.");
  await d.q("update payee set old_advance=$3 where firm_id=$1 and id=$2", [a.firmId, id, amount]);
  await log(d.q, a, "Set earlier advance", `${name}, ${inr(amount)}`);
}
