/** Synthetic service-level workload. Only use a dedicated, disposable local database. */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { login, logout, hashPassword } from "../lib/auth";
import { db } from "../lib/db";
import { transactions, report, type Actor } from "../lib/service";
import { positions, addCash, balances, cashEntries, today } from "../lib/cash";
import { materials } from "../lib/register";
import { daysAgo } from "../lib/wages";

const url = new URL(process.env.DATABASE_URL || "http://invalid");
if (
  !["localhost", "127.0.0.1"].includes(url.hostname) ||
  url.pathname !== "/sitebench" ||
  url.searchParams.getAll("host").some((h) => !h.startsWith("/"))
)
  throw Error("Set DATABASE_URL to a local database named sitebench.");
const d = await db();
if (process.argv.includes("--seed")) {
  await d.tx(async (q) => {
    assert.equal((await q("select count(*)::int n from firm"))[0].n, 0, "Use a fresh sitebench database.");
    await q("insert into firm(name) select 'Benchmark '||n from generate_series(1,50) n");
    await q(`insert into app_user(firm_id,name,email,password_hash,role)
      select id,role,role||id||'@example.invalid','disabled',role from firm cross join (values ('owner'),('supervisor')) as u(role)`);
    await q("insert into site(firm_id,name) select id,'Site '||n from firm cross join generate_series(1,10) n");
    await q("insert into bank_account(firm_id,name) select id,'Account' from firm");
    await q(
      "insert into import_batch(firm_id,account_id,file_name,row_count,new_count,user_id) select b.firm_id,b.id,'test',2000,2000,u.id from bank_account b join app_user u using(firm_id) where role='owner'",
    );
    await q(`insert into bank_txn(firm_id,account_id,import_id,txn_date,seq,description,ref,party,party_key,amount,fingerprint,status)
      select b.firm_id,account_id,b.id,current_date-n%180,n,'Purchase',n::text,'Shop '||n%30,'shop'||n%30,-10000-n,'p'||n,case when n%20=0 then 'open' else 'done' end from import_batch b cross join generate_series(1,2000)n`);
    await q(
      "insert into allocation(firm_id,txn_id,site_id,category,amount,item) select t.firm_id,t.id,s.id,'material',-t.amount,'Cement' from bank_txn t join site s on s.firm_id=t.firm_id and s.name='Site '||(1+t.seq%10) where t.status='done'",
    );
    await q(`insert into cash_entry(firm_id,person_id,kind,entry_date,site_id,category,amount,status,client_key,created_by)
      select u.firm_id,u.id,'spent',current_date-n%180,s.id,'material',5000+n,case when n%5=0 then 'pending' else 'ok' end,'test-'||s.id||'-'||n,u.id from app_user u join site s using(firm_id) cross join generate_series(1,100)n where u.role='supervisor'`);
    await q(
      "insert into bill(firm_id,kind,party,site_id,category,bill_date,amount,created_by) select s.firm_id,'payable','Shop '||n,s.id,'material',current_date-n,11000+n,u.id from site s join app_user u using(firm_id) cross join generate_series(1,20)n where u.role='owner'",
    );
    await q(
      "insert into payee(firm_id,kind,name) select id,'labour','Crew '||n from firm cross join generate_series(1,10)n",
    );
    await q(
      "insert into work_day(firm_id,payee_id,site_id,work_date,item,count,rate,created_by) select s.firm_id,p.id,s.id,current_date-n,'Mason',1,90000,u.id from site s join payee p using(firm_id) join app_user u using(firm_id) cross join generate_series(1,50)n where u.role='supervisor' and replace(s.name,'Site','Crew')=p.name",
    );
  });
  for (const t of ["firm", "site", "app_user", "bank_txn", "allocation", "cash_entry", "bill", "work_day"])
    await d.q("analyze " + t);
}
const teams = await d.q(
  "select u.id,u.firm_id,u.email,f.name,v.id supervisor,min(s.id) site from app_user u join app_user v using(firm_id) join site s using(firm_id) join firm f on f.id=u.firm_id where u.role='owner' and v.role='supervisor' and f.name like 'Benchmark %' group by u.id,v.id,f.name order by u.id",
);
assert.equal(teams.length, 50);
const run = randomUUID(),
  samples: Record<string, number[]> = {},
  concurrency = Number(process.env.CLIENTS || 12),
  requests = Number(process.env.REQUESTS || 360);
const http = process.argv.includes("--http");
assert(Number.isSafeInteger(requests) && requests > 0 && Number.isSafeInteger(concurrency) && concurrency > 0);
const sessions = new Map<string, string>();
if (http) {
  // Only disposable benchmark owners, never real login names. No credentials in logs.
  const password = randomUUID(),
    hash = await hashPassword(password);
  for (const t of teams) {
    assert.equal(t.email, "owner" + t.firm_id + "@example.invalid");
    const changed = await d.q(
      "update app_user set password_hash=$1 where id=$2 and email=$3 and password_hash='disabled' returning id",
      [hash, t.id, t.email],
    );
    assert.equal(changed.length, 1);
    try {
      sessions.set(t.email, await login(d, t.email, password));
    } finally {
      await d.q("update app_user set password_hash='disabled' where id=$1 and password_hash=$2", [t.id, hash]);
    }
  }
}
const since = performance.now();
let next = 0;
async function task(i: number) {
  const t = teams[(i * 13 + Math.floor(i / 6)) % teams.length],
    a: Actor = { id: +t.id, firmId: +t.firm_id, role: "owner" },
    s: Actor = { id: +t.supervisor, firmId: a.firmId, role: "supervisor" };
  const kind = http
      ? ["sites", "payments", "cash", "report", "register", "wages"][i % 6]
      : ["sites", "payments", "cash", "report", "materials", "submit"][i % 6],
    start = performance.now();
  if (http) {
    const r = await fetch("http://127.0.0.1:3211/" + kind, {
      headers: { cookie: "session=" + sessions.get(t.email) },
      redirect: "error",
      signal: AbortSignal.timeout(30000),
    });
    assert.equal(r.status, 200);
    const html = await r.text();
    assert(
      html.includes(">" + t.name + "<") &&
        !/NEXT_REDIRECT|Something went wrong|Application error|\$RX\(|"digest":"[0-9]+"/.test(html),
      kind + " did not render for " + t.name,
    );
  } else
    switch (kind) {
      case "sites":
        assert.equal((await positions(d, a)).length, 10);
        break;
      case "payments":
        assert.equal((await transactions(d, a, { limit: 50, status: "open" })).length, 50);
        break;
      case "cash":
        assert.equal((await balances(d, a)).length, 1);
        assert.equal((await cashEntries(d, a, { pending: true, limit: 40 })).length, 40);
        break;
      case "report":
        assert.ok((await report(d, a, daysAgo(31), today())).moneyOut > 0);
        break;
      case "materials":
        assert.ok((await materials(d, a)).length >= 10);
        break;
      case "submit": {
        const input = {
          kind: "spent" as const,
          siteId: +t.site,
          date: today(),
          category: "material",
          amount: 8200,
          key: run + "-" + i,
        };
        const [one, two] = await Promise.all([addCash(d, s, input), addCash(d, s, input)]);
        assert.equal(one, two);
        break;
      }
    }
  (samples[kind] ??= []).push(performance.now() - start);
}
await Promise.all(
  Array.from({ length: concurrency }, async () => {
    while (next < requests) await task(next++);
  }),
);
const elapsed = performance.now() - since;
const writes = (await d.q("select count(*)::int n from cash_entry where client_key like $1", [run + "-%"]))[0].n;
assert.equal(writes, http ? 0 : Math.floor(requests / 6));
for (const session of sessions.values()) await logout(d, session);
console.log({
  requests,
  concurrency,
  writes,
  seconds: elapsed / 1000,
  perSecond: Math.round((requests * 1000) / elapsed),
});
for (const [kind, times] of Object.entries(samples)) {
  times.sort((a, b) => a - b);
  const p = (n: number) => Math.round(times[Math.ceil(n * times.length) - 1]);
  console.log(kind, "ms p50", p(0.5), "p95", p(0.95), "max", p(1));
}
process.exit(0);
