import { beforeAll, expect, it } from "vitest";
import { db, type Db } from "../lib/db";
import * as auth from "../lib/auth";
import * as s from "../lib/service";
import * as c from "../lib/cash";
import { parseStatement, readGrid } from "../lib/statement";

let d: Db, A: s.Actor, B: s.Actor, sup: s.Actor, sup2: s.Actor, site: number, other: number, n = 0;
const u = String(Date.now()).slice(-8), day = "2026-12-01";
const key = () => `key-${u}-${++n}`;
const spend = (x: Partial<c.CashInput> = {}): c.CashInput => ({ kind: "spent", date: day, amount: 500000, category: "material", siteId: site, key: key(), ...x });
const pos = async () => (await c.positions(d, A)).find((p) => p.id === site)!;
beforeAll(async () => {
  if (!process.env.DATABASE_URL) process.env.PGLITE_DIR = "memory://";
  d = await db();
  A = await auth.createFirm(d, { firm: "A", name: "Owner", email: `ra${u}@x.in`, password: "long-password" });
  B = await auth.createFirm(d, { firm: "B", name: "Other", email: `rb${u}@x.in`, password: "long-password" });
  await auth.addPerson(d, A, "supervisor", "Ramesh", `+91 90${u}`, "long-password");
  await auth.addPerson(d, A, "supervisor", "Suresh", `91${u}`, "long-password");
  sup = (await auth.sessionUser(d, await auth.login(d, `090${u}`, "long-password")))!;
  sup2 = (await auth.sessionUser(d, await auth.login(d, `91${u}`, "long-password")))!;
  site = await s.addSite(d, A, "Velachery"); other = await s.addSite(d, A, "Tambaram");
  const acc = await s.addAccount(d, A, "Bank");
  await s.importStatement(d, A, acc, "x.csv", parseStatement(readGrid(new TextEncoder().encode(
    "Date,Description,Debit,Credit\n01/12/2026,UPI/411111111111/x/ramesh@ok/A,20000,\n02/12/2026,UPI/422222222222/x/steel@ok/A,30000,\n03/12/2026,UPI/433333333333/x/steel@ok/A,30000,\n04/12/2026,UPI/444444444444/x/client@ok/A,,100000"))));
});
const pay = async (amount: number, i = 0) => (await s.transactions(d, A)).filter((t) => t.amount === amount)[i];

it("tracks a supervisor's cash from bank advance to spending", async () => {
  const t = await pay(-2000000);
  await expect(s.explain(d, A, t.id, [{ category: "advance", siteId: null, amount: 2000000 }])).rejects.toThrow(/supervisor/);
  await expect(s.explain(d, A, t.id, [{ category: "advance", siteId: null, amount: 2000000, personId: A.id }])).rejects.toThrow(/supervisor/);
  await s.explain(d, A, t.id, [{ category: "advance", siteId: null, amount: 2000000, personId: sup.id }]);
  const e = spend();
  const id = await c.addCash(d, sup, e);
  expect(await c.addCash(d, sup, e)).toBe(id); // retry on a weak signal
  expect(await c.balances(d, sup)).toMatchObject([{ given: 2000000, spent: 0, pending: 500000, inHand: 1500000 }]);
  expect((await pos()).cost).toBe(0); // not a site cost until accepted
  await c.decideCash(d, A, id, true);
  await expect(c.decideCash(d, A, id, false)).rejects.toThrow(/already/);
  expect((await c.balances(d, A)).find((b) => b.id === sup.id)).toMatchObject({ spent: 500000, pending: 0, inHand: 1500000 });
  expect(await pos()).toMatchObject({ paidCash: 500000, cost: 500000 });
  const no = await c.addCash(d, sup, spend({ amount: 100 }));
  await c.decideCash(d, A, no, false, "No bill");
  expect((await c.balances(d, sup))[0].inHand).toBe(1500000);
  expect((await c.cashEntries(d, sup))[0]).toMatchObject({ status: "rejected", reason: "No bill" });
});
it("keeps supervisors to their own entries", async () => {
  expect(await c.cashEntries(d, sup2)).toHaveLength(0);
  expect(await c.balances(d, sup2)).toHaveLength(1);
  await expect(c.addCash(d, sup, spend({ kind: "given", personId: sup.id }))).rejects.toThrow(/cannot/);
  await c.addCash(d, sup, spend({ personId: sup2.id, amount: 111 })); // person is ignored, not obeyed
  expect((await c.balances(d, sup2))[0].pending).toBe(0);
  const mine = (await c.cashEntries(d, sup, { pending: true }))[0];
  await expect(c.cancelCash(d, sup2, mine.id)).rejects.toThrow(/cannot/);
  await c.cancelCash(d, sup, mine.id);
  for (const f of [() => s.transactions(d, sup), () => s.report(d, sup, day, day), () => s.openCount(d, sup), () => c.bills(d, sup), () => c.positions(d, sup), () => c.decideCash(d, sup, 1, true),
    () => s.addSite(d, sup, "x"), () => s.accounts(d, sup), () => s.latestDate(d, sup), () => s.explain(d, sup, 1, []), () => c.acceptAll(d, sup, sup.id, []), () => c.closeBill(d, sup, 1), () => c.setSiteMoney(d, sup, site, { contract: 1, budget: 1, toFinish: 1 })])
    await expect((async () => f())()).rejects.toThrow(/owner or accountant/);
  await expect((async () => s.history(d, sup))()).rejects.toThrow();
  await expect((async () => s.imports(d, sup))()).rejects.toThrow();
  await expect(auth.addPerson(d, sup, "accountant", "x", "z@z.in", "long-password")).rejects.toThrow(/owner/);
});
it("guards photos", async () => {
  const jpg = new Uint8Array([0xff, 0xd8, 0xff, 1, 2]);
  await expect(c.addPhoto(d, sup, new TextEncoder().encode("<svg onload=1>"))).rejects.toThrow(/could not be read/);
  const id = await c.addPhoto(d, sup, jpg);
  expect([...(await c.photo(d, A, id))!]).toEqual([...jpg]);
  expect(await c.photo(d, sup2, id)).toBeNull();
  expect(await c.photo(d, B, id)).toBeNull();
  await expect(c.addCash(d, sup2, spend({ photoId: id }))).rejects.toThrow(/Photo/);
});
it("settles bills without counting cost twice", async () => {
  await c.addBill(d, A, { kind: "payable", party: "Balaji", siteId: site, category: "material", billNo: "7", date: day, due: "", amount: 5000000, note: "" });
  await expect(c.addBill(d, A, { kind: "payable", party: "balaji", siteId: site, category: "material", billNo: "7", date: day, due: "", amount: 1, note: "" })).rejects.toThrow(/already/);
  expect(await pos()).toMatchObject({ unpaid: 5000000, cost: 5500000 });
  const [b] = await c.bills(d, A), first = await pay(-3000000, 0), second = await pay(-3000000, 1);
  expect(first.twin).toBeTruthy(); // same party, same amount, a day apart
  await s.explain(d, A, first.id, [{ category: "material", siteId: site, amount: 3000000, billId: b.id }]);
  expect(await pos()).toMatchObject({ unpaid: 2000000, paidBank: 3000000, cost: 5500000 });
  await expect(s.explain(d, A, second.id, [{ category: "material", siteId: site, amount: 3000000, billId: b.id }])).rejects.toThrow(/Only ₹20,000/);
  await expect(s.explain(d, A, second.id, [{ category: "material", siteId: other, amount: 3000000, billId: b.id }])).rejects.toThrow(/another site/);
  await s.explain(d, A, first.id, [{ category: "material", siteId: site, amount: 3000000, billId: b.id }]); // saving again is fine
  await s.explain(d, A, second.id, [{ category: "material", siteId: site, amount: 2000000, billId: b.id }, { category: "labour", siteId: other, amount: 1000000 }]);
  expect(await c.bills(d, A)).toHaveLength(0);
  expect(await pos()).toMatchObject({ unpaid: 0, cost: 5500000 });
});
it("shows margin only when everything is in", async () => {
  await c.setSiteMoney(d, A, site, { contract: 20000000, budget: 10000000, toFinish: 4500000 });
  let p = await pos();
  expect(p).toMatchObject({ margin: null, budgetPct: 55 });
  expect(p.missing).toEqual(["1 unexplained bank payment"]);
  await c.addBill(d, A, { kind: "receivable", party: "Client", siteId: site, category: "", billNo: "", date: day, due: "", amount: 15000000, note: "" });
  const [b] = await c.bills(d, A);
  await s.explain(d, A, (await pay(10000000)).id, [{ category: "client", siteId: site, amount: 10000000, billId: b.id }]);
  p = await pos();
  expect(p).toMatchObject({ missing: [], margin: 10000000, received: 10000000, clientDue: 5000000 });
  await d.q("update site set estimate_at='2026-01-01' where id=$1", [site]);
  expect((await pos()).margin).toBeNull();
});
it("report adds accepted cash to site cost but not to bank totals", async () => {
  const r = await s.report(d, A, "2026-12-01", "2026-12-31");
  expect([r.moneyOut, r.moneyIn, r.cashSpent]).toEqual([8000000, 10000000, 500000]);
  expect(r.sites.find((x) => x.siteId === site)).toMatchObject({ paid: 5500000, cash: 500000 });
});
it("resets and recovers passwords, ending old sessions", async () => {
  const old = await auth.login(d, `90${u}`, "long-password");
  await expect(auth.resetFor(d, B, sup.id, "another-password")).rejects.toThrow(/not found/);
  await expect(auth.resetFor(d, A, A.id, "another-password")).rejects.toThrow(/not found/);
  await auth.resetFor(d, A, sup.id, "another-password");
  expect(await auth.sessionUser(d, old)).toBeNull();
  const code = await auth.newRecoveryCode(d, A);
  await expect(auth.recover(d, `ra${u}@x.in`, "0".repeat(20), "third-password")).rejects.toThrow(/does not match/);
  await auth.recover(d, `ra${u}@x.in`, code.toLowerCase(), "third-password");
  await auth.login(d, `ra${u}@x.in`, "third-password");
  await expect(auth.recover(d, `ra${u}@x.in`, code, "fourth-password")).rejects.toThrow(/does not match/);
});
it("blocks the hosted web API from every table", async () => {
  expect(await d.q("select tablename from pg_tables where schemaname=current_schema() and not rowsecurity")).toEqual([]);
});
