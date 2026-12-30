import { beforeAll, expect, it } from "vitest";
import { createFirm, addPerson } from "../lib/auth";
import { addBill, bills, closeBill, goodGst, positions, setSiteMoney, today } from "../lib/cash";
import { db, type Db } from "../lib/db";
import { goodMonth, gst } from "../lib/gst";
import { askText, gstText, owedText, payoutText, slipText } from "../lib/output";
import { owed } from "../lib/owed";
import * as s from "../lib/service";
import { addStage, askStage, removeStage, stages, usualStages } from "../lib/stages";
import { daysAgo, earned, markWork, setOvertime, setRate, work } from "../lib/wages";
let d: Db, a: s.Actor, b: s.Actor, sup: s.Actor, site: number, acc: number, n = 0;
const month = today().slice(0, 7);
/** Client money that settles a bill. */
const receive = async (amount: number, billId: number) => {
  const [i] = await d.q("insert into import_batch (firm_id, account_id, file_name, row_count, new_count, user_id) values ($1,$2,'x',1,1,$3) returning id", [a.firmId, acc, a.id]);
  const [t] = await d.q("insert into bank_txn (firm_id, account_id, import_id, txn_date, seq, description, ref, party, party_key, amount, fingerprint) values ($1,$2,$3,$4,1,'x','','X','x',$5,$6) returning id", [a.firmId, acc, i.id, today(), amount, `f${n++}`]);
  await s.explain(d, a, Number(t.id), [{ category: "client", siteId: site, amount, billId }]);
};
beforeAll(async () => {
  if (!process.env.DATABASE_URL) process.env.PGLITE_DIR = "memory://";
  d = await db();
  const t = Date.now(); a = await createFirm(d, { firm: "S", name: "x", email: `st${t}@x.in`, password: "long-password" }); b = await createFirm(d, { firm: "T", name: "y", email: `su${t}@x.in`, password: "long-password" });
  site = await s.addSite(d, a, "Villa"); acc = await s.addAccount(d, a, "Bank 1234"); sup = { id: await addPerson(d, a, "supervisor", "R", `9${String(t).slice(-9)}`, "long-password"), firmId: a.firmId, role: "supervisor" };
}, 30000);

it("follows a stage from planned to paid", async () => {
  await expect(usualStages(d, a, site)).rejects.toThrow(/contract value/);
  await setSiteMoney(d, a, site, { contract: 100000001, budget: null, toFinish: 0 }); await usualStages(d, a, site);
  let l = await stages(d, a); expect(l).toHaveLength(5); expect(l.reduce((t, x) => t + x.amount, 0)).toBe(100000001); // nothing lost in rounding
  await expect(usualStages(d, a, site)).rejects.toThrow(/already has stages/);
  await askStage(d, a, l[0].id, "Mr Anand", "", { gstRate: "18" }); await expect(askStage(d, a, l[0].id, "Mr Anand", "")).rejects.toThrow(/already asked/); await expect(removeStage(d, a, l[0].id)).rejects.toThrow(/already asked/);
  const [bill] = await bills(d, a); expect(bill).toMatchObject({ kind: "receivable", party: "Mr Anand", note: "Foundation", amount: 20000000, gst: 3050847 });
  expect((await positions(d, a))[0]).toMatchObject({ client: "Mr Anand", clientDue: 20000000 });
  await receive(5000000, bill.id); expect((await stages(d, a))[0]).toMatchObject({ state: "asked", left: 15000000 });
  await receive(15000000, bill.id); expect((await stages(d, a))[0]).toMatchObject({ state: "paid", left: 0 });
  await askStage(d, a, l[1].id, "Mr Anand", ""); const two = (await bills(d, a))[0]; await closeBill(d, a, two.id); expect((await stages(d, a))[1].state).toBe("planned"); // asked by mistake
  await removeStage(d, a, l[4].id); l = await stages(d, a); expect(l).toHaveLength(4);
});
it("adds extra work to what the client pays", async () => {
  const before = (await positions(d, a))[0]; await addStage(d, a, site, "extra", " One more  bathroom ", 5000000);
  const after = (await positions(d, a))[0]; expect(after.extra).toBe(5000000); expect(after.margin! - before.margin!).toBe(5000000);
  await expect(addStage(d, a, site, "extra", "", 1)).rejects.toThrow(/extra work/); await expect(addStage(d, a, site, "stage", "x", 0)).rejects.toThrow(/above zero/);
});
it("keeps stages inside the firm and away from supervisors", async () => {
  expect(await stages(d, b)).toEqual([]); const [x] = await stages(d, a);
  await expect(addStage(d, b, site, "stage", "x", 100)).rejects.toThrow(/Choose a site/); await expect(removeStage(d, b, x.id)).rejects.toThrow(/not there/); await expect(askStage(d, b, x.id, "z", "")).rejects.toThrow(/not there/);
  await expect(stages(d, sup)).rejects.toThrow(); await expect(gst(d, sup, month)).rejects.toThrow(); await expect(setOvertime(d, sup, 2)).rejects.toThrow();
});
it("works out GST from an amount that includes it", async () => {
  expect(goodGst(11800, { gstRate: "18" })).toMatchObject({ rate: 18, gst: 1800 }); expect(goodGst(10500, { gstRate: "5" }).gst).toBe(500);
  expect(goodGst(10000, { gstRate: "mixed", gst: 900, gstin: " 33abcde1234f1z5 " })).toEqual({ rate: null, gst: 900, gstin: "33ABCDE1234F1Z5", hsn: "" });
  expect(() => goodGst(10000, { gstRate: "7" })).toThrow(); expect(() => goodGst(10000, { gstRate: "mixed", gst: 10000 })).toThrow(/less than/); expect(() => goodGst(10000, { gstin: "33ABC" })).toThrow(/GSTIN/); expect(() => goodGst(10000, { hsn: "12" })).toThrow(/HSN/);
});
it("adds up a month of GST, with paid bills kept only for their GST", async () => {
  const base = { kind: "payable", siteId: site, category: "material", billNo: "", date: today(), due: "", note: "" }, cost = (await positions(d, a))[0].cost;
  await addBill(d, a, { ...base, party: "Steels", billNo: "7", amount: 1180000, gstRate: "18", paidAlready: true });
  expect((await positions(d, a))[0].cost).toBe(cost); expect((await bills(d, a)).some((x) => x.party === "Steels")).toBe(false);
  await expect(addBill(d, a, { ...base, party: "Steels", billNo: "7", amount: 1180000, gstRate: "18" })).rejects.toThrow(/already entered/); await expect(addBill(d, a, { ...base, party: "S", amount: 100, paidAlready: true })).rejects.toThrow(/GST/);
  await addBill(d, a, { ...base, party: "Sand", amount: 1050000, gstRate: "5", gstin: "33ABCDE1234F1Z5" }); await addBill(d, a, { ...base, party: "Oops", amount: 118000, gstRate: "18" });
  await closeBill(d, a, (await bills(d, a)).find((x) => x.party === "Oops")!.id);
  const g = await gst(d, a, month); expect(g).toMatchObject({ output: 3050847, input: 230000, net: 2820847, noGstin: 1 });
  expect(g.inRates).toEqual([{ rate: 5, value: 1000000, gst: 50000 }, { rate: 18, value: 1000000, gst: 180000 }]); expect(gstText("S", g)).toContain("18%: value ₹10,000, GST ₹1,800");
  await closeBill(d, a, g.bills.find((x) => x.party === "Steels")!.id); expect((await gst(d, a, month)).input).toBe(50000);
  expect((await gst(d, a, "2020-01")).bills).toEqual([]); expect(goodMonth("2026-13")).toBe(month); expect((await gst(d, b, month)).bills).toEqual([]);
});
it("pays overtime the way the firm does, and shares it", async () => {
  await setOvertime(d, a, 1.5); await markWork(d, sup, daysAgo(2), site, [{ name: "Selvam", item: "Mason", count: 1, ot: 2 }]);
  let p = (await owed(d, a)).find((x) => x.name === "Selvam")!; expect(p.wage).toMatchObject({ earned: 0, noRate: 1 });
  await setRate(d, a, p.id, "Mason", 80000, daysAgo(2)); p = (await owed(d, a)).find((x) => x.name === "Selvam")!; expect(p.wage!.earned).toBe(80000 + 30000); // 2 hours of 100, one and a half times
  await setOvertime(d, a, 2); await markWork(d, a, daysAgo(2), site, [{ name: "Selvam", item: "Mason", count: 0.5 }]); expect((await owed(d, a)).find((x) => x.name === "Selvam")!.wage!.earned).toBe(40000 + 30000); // overtime and its old pay stay
  await markWork(d, a, daysAgo(1), site, [{ name: "Selvam", item: "Mason", count: 3, ot: 4.5 }]); p = (await owed(d, a)).find((x) => x.name === "Selvam")!; const days = await work(d, a);
  expect(p.wage!.earned).toBe(70000 + 240000 + 90000); expect(days.reduce((t, x) => t + earned(x), 0)).toBe(p.wage!.earned); expect((await work(d, sup))[0]).toMatchObject({ ot: 4.5, rate: null, otTimes: 1 });
  await expect(markWork(d, a, daysAgo(1), site, [{ name: "Selvam", item: "Mason", count: 1, ot: 30 }])).rejects.toThrow(/overtime/); await expect(setOvertime(d, a, 3)).rejects.toThrow();
  expect(payoutText("S", today(), [p])).toContain("*Total: ₹4,000*"); expect(slipText("S", p.name, p.wage!, days)).toMatch(/3 people \+ 4.5h overtime, ₹3,300[\s\S]*Left to pay: ₹4,000/); expect(owedText("S", p)).toContain("Total left to pay: ₹4,000");
  expect(askText("S", "Mr Anand", "Villa", "Roof slab", 5000000, null)).toContain("*Amount: ₹50,000*");
});
