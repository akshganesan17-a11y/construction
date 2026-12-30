import type { Db } from "./db";
import { goodGst, today, type GstInput } from "./cash";
import { inr } from "./money";
import { log, office, SETTLED, UserError, type Actor } from "./service";

/** `stage` is part of the contract. `extra` is work the client agreed to pay for on top of it. */
export type Stage = { id: number; siteId: number; kind: "stage" | "extra"; name: string; amount: number; /** Extra work counts only after the client said yes. */ agreed: boolean; state: "planned" | "asked" | "paid"; left: number; date: string | null; due: string | null };
/** Asking for the money makes an ordinary client bill, so the bank payment settles it like any other. A bill that is no longer tracked puts the stage back. */
export async function stages(d: Db, a: Actor): Promise<Stage[]> {
  office(a);
  return (await d.q(`select g.id, g.site_id, g.kind, g.name, g.amount, g.agreed, b.id as bill, b.closed, to_char(b.bill_date,'YYYY-MM-DD') as date, to_char(b.due_date,'YYYY-MM-DD') as due, case when b.id is null then 0 else ${SETTLED} end as settled
    from stage g left join bill b on b.id=g.bill_id where g.firm_id=$1 order by g.id`, [a.firmId])).map((r) => {
    const amount = Number(r.amount), left = amount - Number(r.settled), state = r.bill && (left <= 0 || (r.closed && left < amount)) ? "paid" : r.bill && !r.closed ? "asked" : "planned";
    return { id: Number(r.id), siteId: Number(r.site_id), kind: r.kind, name: r.name, amount, agreed: r.agreed, state, left: state === "planned" ? amount : Math.max(0, left), date: state === "planned" ? null : r.date, due: state === "planned" ? null : r.due };
  });
}
const site = async (q: Db["q"], a: Actor, id: number) => {
  const [s] = await q("select name, client, contract_value from site where firm_id=$1 and id=$2 for update", [a.firmId, id]);
  if (!s) throw new UserError("Choose a site.");
  return s as { name: string; client: string; contract_value: string | null };
};
export async function addStage(d: Db, a: Actor, siteId: number, kind: string, name: string, amount: number, agreed = true) {
  office(a);
  const n = name.trim().replace(/\s+/g, " ").slice(0, 80);
  if (kind !== "stage" && kind !== "extra") throw new UserError("Choose a stage or extra work.");
  if (!n) throw new UserError(kind === "extra" ? "Say what the extra work is." : "Enter a name for this stage.");
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > 1e12) throw new UserError("Enter an amount above zero.");
  await d.tx(async (q) => {
    const s = await site(q, a, siteId);
    if ((await q("select count(*)::int as n from stage where site_id=$1", [siteId]))[0].n >= 60) throw new UserError("This site already has 60 stages.");
    await q("insert into stage (firm_id, site_id, kind, name, amount, agreed) values ($1,$2,$3,$4,$5,$6)", [a.firmId, siteId, kind, n, amount, kind === "stage" || agreed]);
    await log(q, a, kind === "extra" ? "Added extra work" : "Added client stage", `${s.name}, ${n}, ${inr(amount)}`);
  });
}
/** A usual start. Every stage can be removed and added again with other figures. */
export const USUAL: [string, number][] = [["Foundation", 20], ["Roof slab", 25], ["Brickwork", 25], ["Plastering and tiles", 20], ["Handover", 10]];
export async function usualStages(d: Db, a: Actor, siteId: number) {
  office(a);
  await d.tx(async (q) => {
    const s = await site(q, a, siteId), total = Number(s.contract_value ?? 0);
    if (total < 10000) throw new UserError("Save the contract value for this site first.");
    if ((await q("select 1 from stage where site_id=$1 and kind='stage' limit 1", [siteId])).length) throw new UserError("This site already has stages.");
    let left = total;
    for (const [i, [name, pct]] of USUAL.entries()) { const x = i === USUAL.length - 1 ? left : Math.round((total * pct) / 10000) * 100; left -= x; await q("insert into stage (firm_id, site_id, kind, name, amount) values ($1,$2,'stage',$3,$4)", [a.firmId, siteId, name, x]); }
    await log(q, a, "Added client stages", s.name);
  });
}
export async function removeStage(d: Db, a: Actor, id: number) {
  office(a);
  const s = (await stages(d, a)).find((x) => x.id === id);
  if (!s) throw new UserError("That stage is not there any more.");
  if (s.state !== "planned") throw new UserError("The client was already asked to pay this. Stop tracking its bill first.");
  await d.q("delete from stage where firm_id=$1 and id=$2", [a.firmId, id]);
  await log(d.q, a, s.kind === "extra" ? "Removed extra work" : "Removed client stage", `${s.name}, ${inr(s.amount)}`);
}
export async function agreeStage(d: Db, a: Actor, id: number) {
  office(a);
  const [g] = await d.q("update stage set agreed=true where firm_id=$1 and id=$2 and not agreed returning name, amount", [a.firmId, id]);
  if (g) await log(d.q, a, "Client agreed to extra work", `${g.name}, ${inr(Number(g.amount))}`);
}
/** The stage is finished: the client now owes it. */
export async function askStage(d: Db, a: Actor, id: number, client: string, due: string, gst: GstInput = {}) {
  office(a);
  const who = client.trim().replace(/\s+/g, " ").slice(0, 80);
  if (!who) throw new UserError("Enter the client's name.");
  if (due && (!/^\d{4}-\d{2}-\d{2}$/.test(due) || Number.isNaN(Date.parse(due)) || due < today())) throw new UserError("The due date cannot be in the past.");
  await d.tx(async (q) => {
    const [g] = await q(`select g.site_id, g.name, g.amount, g.agreed, b.closed, case when b.id is null then 0 else ${SETTLED} end as settled from stage g left join bill b on b.id=g.bill_id where g.firm_id=$1 and g.id=$2 for update of g`, [a.firmId, id]);
    if (!g) throw new UserError("That stage is not there any more.");
    if (!g.agreed) throw new UserError("Wait until the client agrees to this extra work.");
    if (g.closed === false || Number(g.settled)) throw new UserError("The client was already asked to pay this.");
    const t = goodGst(Number(g.amount), gst);
    const [b] = await q("insert into bill (firm_id, kind, party, site_id, category, bill_date, due_date, amount, note, created_by, gst_rate, gst, gstin, hsn) values ($1,'receivable',$2,$3,'client',$4,$5,$6,$7,$8,$9,$10,$11,$12) returning id",
      [a.firmId, who, g.site_id, today(), due || null, g.amount, g.name, a.id, t.rate, t.gst, t.gstin, t.hsn]);
    await q("update stage set bill_id=$2 where id=$1", [id, b.id]);
    await q("update site set client=$2 where id=$1", [g.site_id, who]);
    await log(q, a, "Asked client to pay", `${who}, ${g.name}, ${inr(Number(g.amount))}`);
  });
}
