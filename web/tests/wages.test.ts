import { beforeAll, expect, it } from "vitest";
import { addPerson, createFirm } from "../lib/auth";
import * as c from "../lib/cash";
import { db, type Db } from "../lib/db";
import { owed, setAgreement } from "../lib/owed";
import * as s from "../lib/service";
import * as w from "../lib/wages";
let d: Db, A: s.Actor, B: s.Actor, S: s.Actor, one: number, two: number, n = 0;
const R = 100, at = w.daysAgo;
const mark = (a: s.Actor, day: number, name: string, item: string, count: number, rate?: number, site = one) => w.markWork(d, a, at(day), site, [{ name, item, count, rate }]);
const cash = (a: s.Actor, day: number, payee: string, amount: number, site = one) => c.addCash(d, a, { kind: "spent", date: at(day), amount, category: "labour", siteId: site, payee, key: `wage-key-${++n}` });
const who = async (name: string) => (await owed(d, A)).find((p) => p.name === name)!;
beforeAll(async () => {
  d = await db();
  A = await createFirm(d, { firm: "Wage A", name: "Asha", email: `wa-a${Date.now()}@example.com`, password: "long-password" }); B = await createFirm(d, { firm: "Wage B", name: "Bala", email: `wa-b${Date.now()}@example.com`, password: "long-password" });
  S = { id: await addPerson(d, A, "supervisor", "Ramesh", `97${String(Date.now()).slice(-8)}`, "long-password"), firmId: A.firmId, role: "supervisor" };
  one = await s.addSite(d, A, "Tambaram"); two = await s.addSite(d, A, "Velachery");
});
it("adds full and half days, and takes off an advance", async () => {
  await mark(A, 5, "Selvam", "Mason", 1, 900 * R); await mark(A, 4, "Selvam", "mason", 0.5); await mark(A, 3, "Selvam", "Mason", 1);
  expect((await who("Selvam")).wage).toMatchObject({ days: 2.5, earned: 2250 * R, left: 2250 * R });
  await cash(A, 4, "Selvam", 500 * R); expect((await who("Selvam")).left).toBe(1750 * R);
  await cash(A, 3, "Selvam", 3000 * R); expect(await who("Selvam")).toMatchObject({ left: 0, over: 0, wage: { left: -1250 * R } });
  await mark(A, 2, "Selvam", "Mason", 1.5); expect((await who("Selvam")).left).toBe(100 * R);
});
it("ignores payments from before the first marked day, except an advance entered by hand", async () => {
  await cash(A, 20, "Raja", 9000 * R); await mark(A, 2, "Raja", "Helper", 1, 600 * R); const r = await who("Raja");
  expect(r.wage!.left).toBe(600 * R); await w.setAdvance(d, A, r.id, 200 * R); expect((await who("Raja")).left).toBe(400 * R);
});
it("keeps a gang under one head mason, with a rate for each type", async () => {
  await w.markWork(d, A, at(1), one, [{ name: "Murugan", item: "Mason", count: 3, rate: 900 * R }, { name: "Murugan", item: "Helper", count: 2, rate: 600 * R }]);
  expect((await who("Murugan")).left).toBe(3900 * R);
});
it("corrects a day instead of counting it twice, and 0 removes it", async () => {
  await mark(A, 1, "Murugan", "Helper", 1); expect((await who("Murugan")).left).toBe(3300 * R);
  await mark(A, 1, "Murugan", "Helper", 0); expect((await who("Murugan")).left).toBe(2700 * R);
});
it("nets one payment over several sites", async () => {
  await mark(A, 3, "Kannan", "Painter", 1, 800 * R, one); await mark(A, 2, "Kannan", "Painter", 1, undefined, two); await cash(A, 1, "Kannan", 1600 * R, one);
  expect(await who("Kannan")).toMatchObject({ left: 0, over: 0, wage: { left: 0, earned: 1600 * R } });
});
it("keeps old days at the old rate", async () => {
  await mark(A, 6, "Devi", "Helper", 1, 500 * R); await mark(A, 2, "Devi", "Helper", 1); const x = await who("Devi");
  await w.setRate(d, A, x.id, "Helper", 600 * R, at(2)); expect((await who("Devi")).left).toBe(1100 * R);
  await mark(A, 1, "Devi", "Helper", 1); expect((await who("Devi")).left).toBe(1700 * R);
});
it("a fixed price is separate, and daily work at that site is extra", async () => {
  await mark(A, 2, "Gopi", "Carpenter", 1, 1000 * R, two); const g = await who("Gopi"); await setAgreement(d, A, g.id, one, 20000 * R, 0); await cash(A, 1, "Gopi", 5000 * R, one);
  expect(await who("Gopi")).toMatchObject({ left: 16000 * R, wage: { left: 1000 * R, paid: 0 } });
  await mark(A, 1, "Gopi", "Carpenter", 1, undefined, one); expect(await who("Gopi")).toMatchObject({ left: 17000 * R, wage: { earned: 1000 * R } });
});
it("lets a supervisor mark, without rates, for the last week only", async () => {
  await mark(S, 1, "Newman", "Mason", 1, 99999 * R); expect((await who("Newman")).wage).toMatchObject({ noRate: 1, earned: 0 });
  await w.setRate(d, A, (await who("Newman")).id, "Mason", 900 * R, at(0)); expect((await who("Newman")).left).toBe(900 * R);
  await mark(S, 0, "Newman", "Mason", 1); expect((await who("Newman")).left).toBe(1800 * R);
  expect((await w.work(d, S)).every((x) => x.rate === null)).toBe(true); expect((await w.work(d, S)).length).toBeGreaterThan(3);
  await expect(mark(S, 8, "Newman", "Mason", 1)).rejects.toThrow(/last 7 days/);
  await expect(w.setRate(d, S, 1, "Mason", 5, at(0))).rejects.toThrow(); await expect(w.setAdvance(d, S, 1, 5)).rejects.toThrow();
});
it("refuses bad entries and other firms", async () => {
  for (const x of [-1, 0.3, NaN, 201]) await expect(mark(A, 1, "Bad", "Mason", x)).rejects.toThrow(/Check the number/);
  await expect(mark(A, -1, "Bad", "Mason", 1)).rejects.toThrow(/future/); await expect(mark(A, 1, "Bad", "Mason", 1, NaN)).rejects.toThrow(/rate/); await expect(mark(B, 1, "Bad", "Mason", 1)).rejects.toThrow(/site/);
  expect(await who("Bad")).toBeUndefined(); const x = await who("Devi");
  await expect(w.setRate(d, B, x.id, "Helper", 5, at(0))).rejects.toThrow(/from the list/); await expect(w.setAdvance(d, B, x.id, 5)).rejects.toThrow(/from the list/); expect(await w.work(d, B)).toEqual([]);
});
