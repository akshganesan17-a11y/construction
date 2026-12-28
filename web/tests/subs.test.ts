import { beforeAll, expect, it } from "vitest";
import { createFirm } from "../lib/auth";
import { db, type Db } from "../lib/db";
import * as m from "../lib/mail";
import * as s from "../lib/service";
let d: Db, A: s.Actor, B: s.Actor, site: number, n = 0;
const pay = async (who: string, rs = "5000.00") => { await m.pasteMail(d, A, `Rs.${rs} is debited from your account ending 4321 towards VPA ${who.toLowerCase()}@ybl (${who}). UPI transaction reference no.: 39660000${1000 + ++n}.`); return (await s.transactions(d, A, { status: "open" }))[0]; };
const one = (t: s.Txn, x: Partial<s.Split>) => s.explain(d, A, t.id, [{ category: "subcontractor", siteId: site, amount: -t.amount, ...x }]);
beforeAll(async () => {
  d = await db();
  A = await createFirm(d, { firm: "Subs A", name: "Asha", email: `subs-a${Date.now()}@example.com`, password: "long-password" }); B = await createFirm(d, { firm: "Subs B", name: "Bala", email: `subs-b${Date.now()}@example.com`, password: "long-password" });
  await s.addAccount(d, A, "HDFC 4321"); site = await s.addSite(d, A, "Tambaram");
});
it("saves a new name with the payment, and suggests it next time", async () => {
  await one(await pay("KUMAR"), { subName: "  Kumar   Electricals " });
  expect(await s.subs(d, A)).toMatchObject([{ name: "Kumar Electricals", paid: 500000 }]);
  expect((await pay("KUMAR")).suggestion).toMatchObject({ category: "subcontractor", sub: "Kumar Electricals", site: "Tambaram" });
});
it("reuses a saved name, however it is typed", async () => {
  const [k] = await s.subs(d, A), [t] = await s.transactions(d, A, { status: "open" });
  await one(t, { subName: "KUMAR electricals" });
  await one(await pay("OTHER"), { subId: k.id });
  expect(await s.subs(d, A)).toMatchObject([{ id: k.id, paid: 1500000 }]);
  await expect(s.addSub(d, A, "kumar electricals")).rejects.toThrow(/already have/);
});
it("can be left out, and is dropped for other kinds of payment", async () => {
  const t = await pay("MURUGAN"); await one(t, {});
  expect((await s.transactions(d, A)).find((x) => x.id === t.id)!.splits[0].sub).toBeNull();
  await one(t, { category: "labour", subName: "Not Saved" });
  expect((await s.subs(d, A)).map((x) => x.name)).toEqual(["Kumar Electricals"]);
});
it("splits one payment between two", async () => {
  const t = await pay("GROUP");
  await s.explain(d, A, t.id, [{ category: "subcontractor", siteId: site, amount: 200000, subName: "Ravi Plumbing" }, { category: "subcontractor", siteId: site, amount: 300000, subName: "SK Painters" }]);
  expect((await s.transactions(d, A)).find((x) => x.id === t.id)!.splits.map((x) => x.sub)).toEqual(["Ravi Plumbing", "SK Painters"]);
});
it("renames everywhere, and keeps firms apart", async () => {
  const k = (await s.subs(d, A)).find((x) => x.name === "Kumar Electricals")!, t = await pay("LAST");
  await s.renameSub(d, A, k.id, "Kumar Electricals Pvt Ltd");
  expect((await s.transactions(d, A)).some((x) => x.splits[0]?.sub === "Kumar Electricals Pvt Ltd")).toBe(true);
  await expect(s.renameSub(d, A, k.id, "ravi plumbing")).rejects.toThrow(/already have/);
  await expect(s.renameSub(d, B, k.id, "Stolen")).rejects.toThrow(/from the list/);
  const other = (await s.addSub(d, B, "B only"), (await s.subs(d, B))[0].id);
  await expect(one(t, { subId: other })).rejects.toThrow(/from the list/);
  expect(await s.subs(d, B)).toHaveLength(1);
  await expect(s.subs(d, { ...A, role: "supervisor" })).rejects.toThrow();
});
