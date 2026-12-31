import type { Db } from "./db";
import { office, UserError, log, type Actor } from "./service";
import { UNITS } from "./categories";
import { bills, today } from "./cash";

export function quantity(qty: number, unit: string) {
  if (
    !Number.isFinite(qty) ||
    qty <= 0 ||
    qty >= 1e10 ||
    !/^\d+(\.\d{1,3})?$/.test(String(qty)) ||
    !UNITS.includes(unit)
  )
    throw new UserError("Enter a positive quantity with up to three decimal places and choose a unit.");
}
export async function budget(d: Db, a: Actor, site: number, name: string, qty: number, unit: string, amount: number) {
  office(a);
  const item = name.trim().replace(/\s+/g, " ").toLowerCase();
  if (!item || item.length > 60 || !Number.isSafeInteger(amount) || amount <= 0 || amount > 1e12)
    throw new UserError("Check the material and budget.");
  quantity(qty, unit);
  await d.tx(async (q) => {
    const saved = await q(
      `insert into material_budget(firm_id,site_id,item,qty,unit,amount)
      select firm_id,id,$3,$4,$5,$6 from site where firm_id=$1 and id=$2 and active
      on conflict(site_id,item,unit) do update set qty=excluded.qty, amount=excluded.amount returning site_id`,
      [a.firmId, site, item, qty, unit, amount],
    );
    if (!saved.length) throw new UserError("Choose an active site.");
    await log(q, a, "Updated material budget", item + " " + qty + " " + unit);
  });
}
/** Count the invoice in full. A settlement linked to that invoice adds no further materials. */
export async function materials(d: Db, a: Actor) {
  office(a);
  const rows = await d.q(
    `with entries as (
    select site_id,item,unit,qty,amount,0 planned,0 budget from bill where firm_id=$1 and category='material' and not closed
    union all select site_id,item,unit,qty,amount,0,0 from allocation where firm_id=$1 and category='material' and bill_id is null
    union all select site_id,'','',null,amount,0,0 from cash_entry where firm_id=$1 and category='material' and status='ok' and bill_id is null
    union all select site_id,item,unit,0,0,qty,amount from material_budget where firm_id=$1)
    select s.name,e.site_id,lower(trim(e.item)) as label,e.unit,sum(e.qty) actual,sum(e.amount) spent,sum(planned) planned,sum(e.budget) budget
    from entries e join site s on e.site_id=s.id group by s.name,e.site_id,label,e.unit order by s.name,label`,
    [a.firmId],
  );
  return rows.map((r) => ({
    id: Number(r.site_id),
    site: String(r.name),
    item: String(r.label),
    unit: String(r.unit),
    qty: Number(r.actual),
    spent: Number(r.spent),
    planned: Number(r.planned),
    budget: Number(r.budget),
  }));
}
export function period(month?: string) {
  return month && /^20\d\d-(0[1-9]|1[0-2])$/.test(month) ? month : today().slice(0, 7);
}
export async function taxes(d: Db, a: Actor, month: string) {
  return (await bills(d, a, false,period(month)))
    .filter((b) => !b.closed && b.date.startsWith(period(month)))
    .map((b) => {
      const tax = b.gst ?? 0,
        central = b.interstate ? 0 : Math.floor(tax / 2);
      return { ...b, central, state: b.interstate ? 0 : tax - central, integrated: b.interstate ? tax : 0 };
    });
}
export function csv(rows: (string | number | null)[][]) {
  return (
    "\uFEFF" +
    rows
      .map((row) =>
        row
          .map((x) => {
            const s = String(x ?? "");
            return '"' + (typeof x === "string" && /^[\s]*[=+@-]/.test(s) ? "'" : "") + s.replaceAll('"', '""') + '"';
          })
          .join(","),
      )
      .join("\r\n")
  );
}
