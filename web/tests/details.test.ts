import { beforeAll, expect, it } from "vitest";
import * as XLSX from "@e965/xlsx";
import { createFirm } from "../lib/auth";
import { db, type Db } from "../lib/db";
import * as m from "../lib/mail";
import { workbook } from "../lib/output";
import { owed } from "../lib/owed";
import * as s from "../lib/service";
let d: Db, A: s.Actor, B: s.Actor, site: number, n = 0;
const pay = async (who: string, rs = "5000.00") => { await m.pasteMail(d, A, `Rs.${rs} is debited from your account ending 4321 towards VPA ${who.toLowerCase()}@ybl (${who}). UPI transaction reference no.: 39660000${1000 + ++n}.`); return (await s.transactions(d, A, { status: "open" }))[0]; };
const one = (t: s.Txn, x: Partial<s.Split>) => s.explain(d, A, t.id, [{ category: "subcontractor", siteId: site, amount: -t.amount, ...x }]);
const saved = async (t: s.Txn) => (await s.transactions(d, A)).find((x) => x.id === t.id)!.splits;
const names = async (kind: string) => (await s.payees(d, A)).filter((x) => x.kind === kind).map((x) => x.name);
beforeAll(async () => {
  d = await db();
  A = await createFirm(d, { firm: "Details A", name: "Asha", email: `det-a${Date.now()}@example.com`, password: "long-password" }); B = await createFirm(d, { firm: "Details B", name: "Bala", email: `det-b${Date.now()}@example.com`, password: "long-password" });
  await s.addAccount(d, A, "HDFC 4321"); site = await s.addSite(d, A, "Tambaram");
});
it("keeps vendor, material and quantity, and suggests all but the quantity", async () => {
  const t = await pay("BALAJI", "31750.00");
  await one(t, { category: "material", payee: "  Sri   Balaji Steels ", item: "steel", qty: 500.5, unit: "kg" });
  expect(await saved(t)).toMatchObject([{ payee: "Sri Balaji Steels", item: "Steel", qty: 500.5, unit: "kg" }]);
  expect((await pay("BALAJI")).suggestion).toMatchObject({ category: "material", payee: "Sri Balaji Steels", item: "Steel", unit: "kg", site: "Tambaram" });
});
it("keeps who and what type of labour, and offers new words again", async () => {
  const t = await pay("MURUGAN"); await one(t, { category: "labour", payee: "Murugan", item: "Centring", qty: 5, unit: "bags" });
  expect(await saved(t)).toMatchObject([{ payee: "Murugan", item: "Centring", qty: null, unit: "" }]);
  const t2 = await pay("MURUGAN"); await one(t2, { category: "labour", payee: "MURUGAN", item: "CENTRING" });
  expect(await saved(t2)).toMatchObject([{ payee: "Murugan", item: "Centring" }]);
  expect((await s.known(d, A)).items.filter((x) => x.category === "labour").map((x) => x.item)).toEqual(["Centring"]);
});
it("keeps the lists apart: a vendor is not offered as a worker", async () => {
  await one(await pay("KUMAR"), { payee: "Kumar Electricals", item: "Electrical" });
  expect([await names("labour"), await names("material"), await names("subcontractor")]).toEqual([["Murugan"], ["Sri Balaji Steels"], ["Kumar Electricals"]]);
  expect((await owed(d, A)).find((x) => x.name === "Murugan")!.paid).toBe(1000000);
});
it("asks for nothing, and drops details that do not belong", async () => {
  const t = await pay("SHOP"); await one(t, { category: "material" });
  expect(await saved(t)).toMatchObject([{ payee: null, item: "", qty: null, unit: "" }]);
  await one(t, { category: "office", siteId: null, payee: "Not Saved", item: "Rent" });
  expect(await saved(t)).toMatchObject([{ payee: null, item: "Rent" }]);
  await one(t, { category: "tax", siteId: null, payee: "Not Saved", item: "Nothing" });
  expect(await saved(t)).toMatchObject([{ payee: null, item: "" }]);
});
it("refuses a bad quantity and saves nothing", async () => {
  const t = await pay("BAD");
  for (const x of [{ qty: 0, unit: "kg" }, { qty: -5, unit: "kg" }, { qty: NaN, unit: "kg" }, { qty: 5, unit: "" }, { qty: 5, unit: "hacks" }]) await expect(one(t, { category: "material", payee: "Never Saved", item: "Cement", ...x })).rejects.toThrow(/quantity/);
  expect(await names("material")).toEqual(["Sri Balaji Steels"]);
});
it("splits one bill into two materials, and puts them in Excel", async () => {
  const t = await pay("MIXED");
  await s.explain(d, A, t.id, [{ category: "material", siteId: site, amount: 200000, payee: "Kaveri Hardware", item: "Cement", qty: 5, unit: "bags" }, { category: "material", siteId: site, amount: 300000, payee: "Kaveri Hardware", item: "Paint" }]);
  const wb = XLSX.read(workbook("x", await s.report(d, A, t.date, t.date), await s.transactions(d, A), [], [])), rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets.Transactions);
  expect(rows.filter((r) => r["Paid to"] === "Kaveri Hardware")).toMatchObject([{ Details: "Cement", Quantity: 5, Unit: "bags", "Money out": 2000 }, { Details: "Paint", "Money out": 3000 }]);
});
it("renames everywhere, and keeps firms apart", async () => {
  const k = (await owed(d, A)).find((x) => x.name === "Kumar Electricals")!;
  await s.renamePayee(d, A, k.id, "Kumar Electricals Pvt Ltd");
  expect((await s.transactions(d, A)).some((x) => x.splits[0]?.payee === "Kumar Electricals Pvt Ltd")).toBe(true);
  await s.addPayee(d, A, "subcontractor", "Ravi Plumbing");
  await expect(s.renamePayee(d, A, k.id, "ravi plumbing")).rejects.toThrow(/already have/);
  await expect(s.addPayee(d, A, "subcontractor", "RAVI plumbing")).rejects.toThrow(/already have/);
  await expect(s.addPayee(d, A, "office", "x")).rejects.toThrow();
  await expect(s.renamePayee(d, B, k.id, "Stolen")).rejects.toThrow(/from the list/);
  expect(await s.known(d, B)).toEqual({ payees: [], items: [] });
  await expect(s.known(d, B).then(() => owed(d, { ...A, role: "supervisor" }))).rejects.toThrow();
});
