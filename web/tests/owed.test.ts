import { beforeAll, expect, it } from "vitest";
import { addPerson, createFirm } from "../lib/auth";
import * as c from "../lib/cash";
import { db, type Db } from "../lib/db";
import * as m from "../lib/mail";
import { owed, setAgreement } from "../lib/owed";
import * as s from "../lib/service";
let d: Db, A: s.Actor, B: s.Actor, S: s.Actor, one: number, two: number, n = 0;
const L = 10000000; // one lakh rupees, in paise
const bank = async (rs: string) => { await m.pasteMail(d, A, `Rs.${rs} is debited from your account ending 4321 towards VPA x${++n}@ybl (P${n}). UPI transaction reference no.: 39770000${1000 + n}.`); return (await s.transactions(d, A, { status: "open" }))[0]; };
const pay = async (rs: string, x: Partial<s.Split>) => { const t = await bank(rs); await s.explain(d, A, t.id, [{ category: "subcontractor", siteId: one, amount: -t.amount, ...x }]); return t; };
const cash = (a: s.Actor, amount: number, x: Partial<c.CashInput> = {}) => c.addCash(d, a, { kind: "spent", date: c.today(), amount, category: "subcontractor", siteId: one, key: `owed-key-${++n}`, ...x });
const bill = (party: string, amount: number, x = {}) => c.addBill(d, A, { kind: "payable", party, siteId: one, category: "material", billNo: "", date: c.today(), due: "", amount, note: "", ...x });
const who = async (name: string) => (await owed(d, A)).find((p) => p.name === name)!;
beforeAll(async () => {
  d = await db();
  A = await createFirm(d, { firm: "Owed A", name: "Asha", email: `ow-a${Date.now()}@example.com`, password: "long-password" }); B = await createFirm(d, { firm: "Owed B", name: "Bala", email: `ow-b${Date.now()}@example.com`, password: "long-password" });
  S = { id: await addPerson(d, A, "supervisor", "Ramesh", `98${String(Date.now()).slice(-8)}`, "long-password"), firmId: A.firmId, role: "supervisor" };
  await s.addAccount(d, A, "HDFC 4321"); one = await s.addSite(d, A, "Tambaram"); two = await s.addSite(d, A, "Velachery");
});
it("takes bank, cash and earlier payments off the agreed amount", async () => {
  await pay("100000.00", { payee: "Kumar Electricals" });
  const k = await who("Kumar Electricals"); expect([k.paid, k.left]).toEqual([L, 0]);
  await setAgreement(d, A, k.id, one, 3 * L, L / 2);
  await cash(A, L / 4, { payee: "kumar electricals" });
  expect(await who("Kumar Electricals")).toMatchObject({ paid: 1.75 * L, left: 1.25 * L, over: 0, sites: [{ agreed: 3 * L, before: L / 2, bank: L, cash: L / 4, left: 1.25 * L }] });
});
it("counts a supervisor's cash only once it is accepted", async () => {
  const id = await cash(S, L / 4, { payee: "Kumar Electricals" });
  expect(await who("Kumar Electricals")).toMatchObject({ left: 1.25 * L, waiting: L / 4 });
  await c.decideCash(d, A, id, true); expect(await who("Kumar Electricals")).toMatchObject({ left: L, waiting: 0 });
  await c.cancelCash(d, A, id); expect((await who("Kumar Electricals")).left).toBe(1.25 * L);
});
it("does not add a bill on top of the agreed amount, and keeps sites apart", async () => {
  await bill("Kumar Electricals", L, { category: "subcontractor" }); expect((await who("Kumar Electricals")).left).toBe(1.25 * L);
  await bill("Kumar Electricals", L / 2, { category: "subcontractor", siteId: two });
  expect((await who("Kumar Electricals")).sites.map((x) => [x.site, x.left])).toEqual([["Tambaram", 1.25 * L], ["Velachery", L / 2]]);
});
it("shows a vendor's unpaid bills, and a payment for the bill is theirs even if nobody says so", async () => {
  await bill("Balaji  Steels", 5000000); await bill("BALAJI steels", 1000000);
  expect(await who("Balaji Steels")).toMatchObject({ left: 6000000, paid: 0 });
  const b = (await c.bills(d, A)).find((x) => x.amount === 5000000 && x.category === "material")!;
  await pay("20000.00", { category: "material", billId: b.id }); await cash(A, 500000, { category: "material", billId: b.id, payee: "Somebody Else" });
  expect(await who("Balaji Steels")).toMatchObject({ left: 3500000, paid: 2500000 });
  expect(await who("Somebody Else")).toBeUndefined();
  await s.renamePayee(d, A, (await who("Balaji Steels")).id, "Balaji Iron"); expect((await c.bills(d, A)).filter((x) => x.party === "Balaji Iron")).toHaveLength(2);
  await c.closeBill(d, A, b.id); expect((await who("Balaji Iron")).left).toBe(1000000);
});
it("says when more was paid than agreed, without hiding what others are owed", async () => {
  await pay("5000.00", { category: "labour", payee: "Murugan" }); const x = await who("Murugan");
  await setAgreement(d, A, x.id, one, 400000, 0); expect(await who("Murugan")).toMatchObject({ left: 0, over: 100000 });
  await setAgreement(d, A, x.id, one, null, 0); expect(await who("Murugan")).toMatchObject({ left: 0, over: 0, paid: 500000 });
});
it("refuses bad amounts, vendors, supervisors and other firms", async () => {
  const k = await who("Kumar Electricals"), v = await who("Balaji Iron");
  for (const bad of [0, -5, NaN, 1.5, 1e13]) await expect(setAgreement(d, A, k.id, one, bad, 0)).rejects.toThrow(/agreed amount/);
  for (const bad of [-5, NaN]) await expect(setAgreement(d, A, k.id, one, L, bad)).rejects.toThrow(/already paid/);
  await expect(setAgreement(d, A, v.id, one, L, 0)).rejects.toThrow(/from the list/);
  await expect(setAgreement(d, B, k.id, one, L, 0)).rejects.toThrow(/from the list/);
  await expect(setAgreement(d, S, k.id, one, L, 0)).rejects.toThrow(); await expect(owed(d, S)).rejects.toThrow();
  expect(await owed(d, B)).toEqual([]);
  expect(Object.keys((await s.payees(d, S))[0])).toEqual(["kind", "name"]); // supervisors see names, never amounts
});
