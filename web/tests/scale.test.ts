import { beforeAll, it, expect } from "vitest";
import { db, type Db } from "../lib/db";
import { createFirm, addPerson } from "../lib/auth";
import { addSite, setPersonSites, type Actor } from "../lib/service";
import { cashEntries, today, addCash, pendingTotals } from "../lib/cash";
import { markWork, work } from "../lib/wages";
import { catalogue, includedTax } from "../lib/catalogue";
let d: Db, o: Actor, s: Actor, id: number;
beforeAll(async () => {
  if (!process.env.DATABASE_URL) process.env.PGLITE_DIR = "memory://";
  d = await db();
  const password = "synthetic-only",
    run = Date.now();
  o = await createFirm(d, { firm: "Test", name: "Office", email: run + "o@example.org", password });
  id = await addSite(d, o, "Site");
  s = {
    role: "supervisor",
    firmId: o.firmId,
    id: await addPerson(d, o, "supervisor", "Supervisor", run + "s@example.org", password),
  };
});
it("returns one id and one expense on concurrent retries", async () => {
  const ids = await Promise.all(
    Array.from({ length: 8 }, () =>
      addCash(d, s, {
        kind: "spent",
        date: today(),
        amount: 70000,
        siteId: id,
        category: "material",
        key: "one-submission",
      }),
    ),
  );
  expect(new Set(ids).size).toBe(1);
  expect(ids[0]).toBeGreaterThan(0);
  expect(await pendingTotals(d, o)).toEqual({ total: 1, expenses: 1, spending: 70000 });
  expect(await cashEntries(d, s)).toHaveLength(1);
});
it("replays attendance once without overwriting corrections or bypassing revocation", async () => {
  const line = { name: "Mason", item: "Labour", count: 2 };
  const send = () => markWork(d, s, today(), id, [line], "offline-mark");
  await Promise.all([send(), send()]);
  await markWork(d, o, today(), id, [{ ...line, count: 1 }]);
  await send();
  expect((await work(d, o))[0].count).toBe(1);
  await expect(markWork(d, s, today(), id, [line], "second-key")).rejects.toThrow("already exists");
  await setPersonSites(d, o, s.id, [await addSite(d, o, "Elsewhere")]);
  await expect(markWork(d, s, today(), id, [line], "third-key")).rejects.toThrow("Choose a site");
});
it("suggests included tax in integer paise", () => {
  expect(includedTax(11800, 18)).toBe(1800);
  expect(includedTax(10500, 5)).toBe(500);
  expect(includedTax(0, 5)).toBeNull();
  expect(new Set(catalogue.map((c) => c[1])).size).toBe(catalogue.length);
});

import { datasets, records } from "../lib/download";
it("exports only the owner's firm, escapes formulas and handles multiple pages", async () => {
  expect(() => records(d, s, "cash")).toThrow("available export");
  expect(() => records(d, o, "constructor")).toThrow("available export");
  await d.q("insert into site(firm_id,name) select $1,'=Sheet'||n from generate_series(1,502)n", [o.firmId]);
  for (const key of Object.keys(datasets)) {
    const data = await new Response(records(d, o, key)).text();
    expect(data).not.toContain("password_hash");
    if (key === "sites") {
      const rows = data.trimEnd().split("\r\n");
      expect(rows).toHaveLength(505);
      expect(new Set(rows).size).toBe(505);
      expect(data).toContain("'=Sheet502");
    }
    if (key === "cash") expect(data).toContain('"700"');
  }
});

import { invite, joinTeam, revokeInvite } from "../lib/invites";
it("restricts and consumes private supervisor invitations once", async () => {
  const mobile = "8" + String(Date.now()).slice(-9),
    password = "invitation-test";
  const issue = () => invite(d, o, "New supervisor", mobile, id);
  const use = (token: string) => joinTeam(d, token, mobile, password);
  await expect(invite(d, s, "Me", mobile, id)).rejects.toThrow("owner");
  await expect(invite(d, o, "Me", mobile, -1)).rejects.toThrow("active site");
  const first = await issue();
  const second = await issue();
  await expect(use(first.token)).rejects.toThrow("invitation");
  await expect(joinTeam(d, second.token, "wrong-number", password)).rejects.toThrow("invitation");
  await revokeInvite(d, o, mobile);
  await expect(use(second.token)).rejects.toThrow("invitation");
  const expired = await issue();
  await d.q("update supervisor_invite set expires_at=now() where firm_id=$1", [o.firmId]);
  await expect(use(expired.token)).rejects.toThrow("invitation");
  const { token } = await issue();
  const uses = await Promise.allSettled([use(token), use(token)]);
  expect(uses.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  const [person] = await d.q("select role, array(select site_id from site_person where user_id=app_user.id) as allowed from app_user where firm_id=$1 and email=$2", [
    o.firmId,
    mobile,
  ]);
  expect(person.role).toBe("supervisor");
  expect(person.allowed.map(Number)).toEqual([id]);
});
