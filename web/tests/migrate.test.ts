import { expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { MIGRATIONS } from "../lib/schema";
const NEEDED = ["firm.trial_until", "firm.paid_until", "bill.item", "bill.qty", "bill.unit", "bill.interstate", "bill.entry_key", "bill.gst_rate", "bill.hsn", "checkout.ref", "material_budget.qty", "attendance_receipt.client_key", "supervisor_invite.token_hash", "site_person.site_id", "stage.agreed", "work_day.ot_hours"];
/** A test copy of the app used numbers 12 and 13 for these. A database it touched must still get everything. */
const PREVIEW = `create index bank_latest_id on bank_txn(firm_id,id desc); create index work_type on work_day(firm_id, lower(item));
create table attendance_receipt (firm_id bigint not null, user_id bigint not null, client_key text not null, saved_at timestamptz not null default now(), primary key(firm_id,user_id,client_key), foreign key(firm_id,user_id) references app_user(firm_id,id));
create table supervisor_invite (token_hash text primary key, firm_id bigint not null, site_id bigint not null, owner_id bigint not null, phone text not null, name text not null, expires_at timestamptz not null default now()+interval '24 hours', unique(firm_id,phone));
create index invite_expiry on supervisor_invite(expires_at);`;
it.each([["the live app", 11, ""], ["a preview build", 13, PREVIEW]])("a database left by %s gets every table and keeps its records", async (_, from, extra) => {
  const d = await PGlite.create("memory://");
  for (const m of MIGRATIONS.slice(0, 11)) await d.exec(m);
  await d.exec(`insert into firm (name) values ('Old firm'); insert into site (firm_id, name) select id, 'Villa' from firm; ${extra}`);
  for (const m of MIGRATIONS.slice(from)) await d.exec(m);
  const has = new Set((await d.query<{ c: string }>("select table_name||'.'||column_name as c from information_schema.columns where table_schema='public'")).rows.map((r) => r.c));
  expect(NEEDED.filter((c) => !has.has(c))).toEqual([]);
  expect((await d.query("select s.name from site s join firm f on f.id=s.firm_id")).rows).toEqual([{ name: "Villa" }]);
  expect((await d.query("select relname from pg_class where relkind='r' and relnamespace='public'::regnamespace and not relrowsecurity")).rows).toEqual([]);
}, 60_000);
