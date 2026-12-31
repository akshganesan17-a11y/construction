import { importBills } from "../lib/bill-import";
import { beforeAll, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import { db, type Db } from "../lib/db";
import { createFirm, addPerson } from "../lib/auth";
import { addSite, sites, setPersonSites, type Actor } from "../lib/service";
import { addBill, bills, candidates, linkPayment, addCash, positions, setSiteMoney, today } from "../lib/cash";
import { markWork, work } from "../lib/wages";
import { budget, materials, csv } from "../lib/register";
import { gst } from "../lib/gst";
import { canWrite, checkout, confirmPayment, membership, monthly } from "../lib/billing";
let d: Db, a: Actor, s: Actor, site: number, other: number;
beforeAll(async () => {
  process.env.PGLITE_DIR = "memory://";
  d = await db();
  const password = "long-password";
  a = await createFirm(d, { firm: "Test", name: "Owner", email: "test" + Date.now() + "@example.com", password });
  site = await addSite(d, a, "One");
  other = await addSite(d, a, "Two");
  s = {
    role: "supervisor",
    firmId: a.firmId,
    id: await addPerson(d, a, "supervisor", "Ravi", "ravi" + Date.now() + "@example.com", password),
  };
});
it("charges marked wages to the site once, withholding margin for missing rates", async () => {
  await setSiteMoney(d, a, site, { contract: 10000000, budget: 9000000, toFinish: 0 });
  const row = { name: "Crew", item: "Mason", count: 10 };
  const pos = async () => (await positions(d, a)).find((p) => p.id === site);
  await markWork(d, s, today(), site, [row]);
  expect((await pos())?.margin).toBeNull();
  await markWork(d, a, today(), site, [{ ...row, rate: 90000 }]);
  expect(await pos()).toMatchObject({ cost: 900000, margin: 9100000 });
  await addCash(d, a, {
    kind: "spent",
    category: "labour",
    date: today(),
    amount: 200000,
    payee: "Crew",
    siteId: site,
    key: "partial-wages",
  });
  expect(await pos()).toMatchObject({ cost: 900000, accrued: 700000, margin: 9100000 });
});
it("restricts supervisor reads and writes to assigned sites", async () => {
  await setPersonSites(d, a, s.id, [other]);
  expect((await sites(d, s)).map((x) => x.id)).toEqual([other]);
  expect(await work(d, s)).toHaveLength(0);
  await expect(markWork(d, s, today(), site, [{ name: "Crew", item: "Mason", count: 1 }])).rejects.toThrow("Choose a site");
  await expect(
    addCash(d, s, {
      kind: "spent",
      category: "material",
      date: today(),
      amount: 1200,
      siteId: site,
      key: "wrong-site",
    }),
  ).rejects.toThrow("Choose a site");
  await expect(setPersonSites(d, s, s.id, [])).rejects.toThrow();
  await expect(setPersonSites(d, a, s.id, [99999999])).rejects.toThrow();
  await expect(gst(d, s, today().slice(0, 7))).rejects.toThrow();
});
it("handles bill retries and matches cash without counting material twice", async () => {
  const row = {
    key: "invoice-test",
    kind: "payable",
    party: "Shop",
    billNo: "A15",
    siteId: other,
    date: today(),
    due: "",
    amount: 11800,
    gstRate: "18",
    category: "material",
    item: "Cement",
    unit: "bags",
    qty: 2,
    note: "",
  };
  await addBill(d, a, row);
  await addBill(d, a, row);
  expect(await bills(d, a)).toHaveLength(1);
  await budget(d, a, other, "Cement", 4, "bags", 22000);
  const id = await addCash(d, a, {
    kind: "spent",
    category: "material",
    payee: "Shop",
    amount: 11800,
    date: today(),
    siteId: other,
    key: "cement-purchase",
  });
  const [match] = await candidates(d, a);
  expect(match.id).toBe(id);
  await linkPayment(d, a, "cash", id, match.bill);
  await expect(linkPayment(d, a, "cash", id, match.bill)).rejects.toThrow();
  expect(await bills(d, a)).toHaveLength(0);
  expect((await materials(d, a))[0]).toMatchObject({ spent: 11800, qty: 2, budget: 22000, planned: 4 });
  expect((await gst(d, a, today().slice(0, 7))).bills[0]).toMatchObject({ gst: 1800, interstate: false });
  await addBill(d, a, { ...row, kind: "receivable", key: "invoice-stage", interstate: true });
  expect((await gst(d, a, today().slice(0, 7))).bills).toContainEqual(
    expect.objectContaining({ kind: "receivable", gst: 1800, interstate: true }),
  );
  expect(csv([["=BAD", "A,B"]])).toContain('"\'=BAD","A,B"');
});
it("enforces expiry and grants one term per authenticated full payment", async () => {
  vi.stubEnv("BILLING_ENABLED", "true");
  vi.stubEnv("RAZORPAY_KEY_ID", "test");
  vi.stubEnv("RAZORPAY_KEY_SECRET", "test");
  vi.stubEnv("RAZORPAY_WEBHOOK_SECRET", "test");
  let ref = "";
  const api = vi.fn(async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    ref = body.reference_id;
    return Response.json({ ...body, id: "plink_1", short_url: "https://rzp.io/example" });
  });
  vi.stubGlobal("fetch", api);
  try {
    await d.q("update firm set trial_until=now()-interval '1 day' where id=$1", [a.firmId]);
    expect(await canWrite(d, a.firmId)).toBe(false);
    await expect(checkout(d, s, 1)).rejects.toThrow();
    await checkout(d, a, 1);
    await checkout(d, a, 1);
    expect(api).toHaveBeenCalledTimes(1);
    const event = (amount: number) =>
      JSON.stringify({
        event: "payment_link.paid",
        payload: {
          payment_link: {
            entity: { reference_id: ref, id: "plink_1", amount, amount_paid: amount, currency: "INR", status: "paid" },
          },
          payment: {
            entity: { id: "pay_1", amount, currency: "INR", captured: true, status: "captured", amount_refunded: 0 },
          },
        },
      });
    const confirm = (raw: string) =>
      confirmPayment(d, raw, createHmac("sha256", "key").update(raw).digest("hex"), "key");
    expect(await confirmPayment(d, event(monthly), "bad", "key")).toBe(false);
    expect(await confirm(event(1))).toBe(false);
    expect(await confirm(event(monthly))).toBe(true);
    const plan = await membership(d, a.firmId);
    expect(plan.active).toBe(true);
    expect(await confirm(event(monthly))).toBe(true);
    expect(await membership(d, a.firmId)).toEqual(plan);
  } finally {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  }
});

it("rolls back a whole spreadsheet on bad rows and rejects repeated invoice numbers", async () => {
  const first = "Site,Vendor,Invoice Date,Invoice No,Total,Type,Category\nTwo,ABC,01/01/2024,123,1190,payable,material";
  const read = (s: string) => importBills(d, a, Buffer.from(s));
  const initial = (await bills(d, a)).length;
  await expect(read(first + "\nInvalid,ABC,01/01/2024,999,800,payable,material")).rejects.toThrow("Row 3");
  expect(await bills(d, a)).toHaveLength(initial);
  expect(await read(first)).toBe(1);
  await expect(read(first)).rejects.toThrow("already");
  await expect(read(first + "x")).rejects.toThrow();
  await expect(importBills(d, s, Buffer.from(first))).rejects.toThrow();
});
