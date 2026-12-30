import { beforeAll, expect, it } from "vitest";
import * as auth from "../lib/auth";
import * as c from "../lib/cash";
import { db, type Db } from "../lib/db";
import { gst } from "../lib/gst";
import * as mail from "../lib/mail";
import { notes } from "../lib/notes";
import { owed, setAgreement } from "../lib/owed";
import { banks, money, payWages, setBalance, setPayday, week } from "../lib/payday";
import * as push from "../lib/push";
import * as s from "../lib/service";
import * as st from "../lib/stages";
import * as w from "../lib/wages";
let d: Db, a: s.Actor, b: s.Actor, sup: s.Actor, aud: s.Actor, one: number, two: number, acc: number, n = 0;
const R = 100, at = w.daysAgo, who = async (name: string) => (await owed(d, a)).find((p) => p.name === name)!;
/** A row as a statement (with a balance) or an email (without) would leave it. */
const row = async (date: string, amount: number, balance: number | null, account = acc) => {
  const imp = balance === null ? null : Number((await d.q("insert into import_batch (firm_id, account_id, file_name, row_count, new_count, user_id) values ($1,$2,'x',1,1,$3) returning id", [a.firmId, account, a.id]))[0].id);
  await d.q("insert into bank_txn (firm_id, account_id, import_id, txn_date, seq, description, ref, party, party_key, amount, balance, fingerprint, email_key) values ($1,$2,$3,$4,1,'x','','X','x',$5,$6,$7::text,$7::text)", [a.firmId, account, imp, date, amount, balance, `pd${n++}`]);
};
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 1]);
beforeAll(async () => {
  if (!process.env.DATABASE_URL) process.env.PGLITE_DIR = "memory://";
  d = await db(); const t = String(Date.now()).slice(-8);
  a = await auth.createFirm(d, { firm: "P", name: "x", email: `pa${t}@x.in`, password: "long-password" }); b = await auth.createFirm(d, { firm: "Q", name: "y", email: `pb${t}@x.in`, password: "long-password" });
  sup = { id: await auth.addPerson(d, a, "supervisor", "Ramesh", `91${t}`, "long-password"), firmId: a.firmId, role: "supervisor" }; aud = { id: await auth.addPerson(d, a, "auditor", "Priya", `92${t}`, "long-password"), firmId: a.firmId, role: "auditor" };
  one = await s.addSite(d, a, "Villa"); two = await s.addSite(d, a, "Flats"); acc = await s.addAccount(d, a, "Bank 1234");
}, 30000);

it("knows the bank balance from statements, typed balances and later payments", async () => {
  expect((await money(d, a)).after).toBeNull();
  await setBalance(d, a, acc, 1000 * R, at(10)); await row(at(10), -50 * R, null); await row(at(9), -200 * R, null); expect((await banks(d, a))[0]).toMatchObject({ balance: 800 * R, at: at(10) }); // that day's own payments are in it already
  await row(at(8), 500 * R, 1300 * R); await row(at(7), -100 * R, 1200 * R); expect((await banks(d, a))[0]).toMatchObject({ balance: 1200 * R, at: at(7) });
  await row(at(7), -20 * R, null); await row(at(1), 70 * R, null); expect((await banks(d, a))[0].balance).toBe(1250 * R);
  await setBalance(d, a, acc, 5000 * R, at(2)); expect((await banks(d, a))[0]).toMatchObject({ balance: 5070 * R, at: at(2) }); // the newer one wins
  await setBalance(d, a, acc, 9 * R, at(20)); expect((await banks(d, a))[0].balance).toBe(1250 * R);
  await expect(setBalance(d, a, acc, 1, c.today())).rejects.toThrow(/yesterday/); await expect(setBalance(d, b, acc, 1, at(2))).rejects.toThrow(/bank account/); await expect(setBalance(d, a, acc, NaN, at(2))).rejects.toThrow(/balance/);
});
it("shares wages over the sites and never records the same tap twice", async () => {
  const mark = (day: number, site: number, count: number) => w.markWork(d, a, at(day), site, [{ name: "Selvam", item: "Mason", count, rate: 900 * R }]);
  await setPayday(d, a, new Date(c.today()).getUTCDay()); await mark(2, one, 2); await mark(1, two, 1); const p = await who("Selvam"); expect(p.left).toBe(2700 * R);
  await payWages(d, a, [{ id: p.id, amount: 2000 * R }], "tap-key-1"); await payWages(d, a, [{ id: p.id, amount: 2000 * R }], "tap-key-1");
  const l = (await c.cashEntries(d, a)).filter((x) => x.payee === "Selvam"); expect(l.map((x) => [x.site, x.amount]).sort()).toEqual([["Flats", 667 * R], ["Villa", 1333 * R]]); expect(l[0]).toMatchObject({ status: "ok", category: "labour", date: c.today() });
  expect((await who("Selvam")).left).toBe(700 * R); await payWages(d, a, [{ id: p.id, amount: 1000 * R }], "tap-key-2"); expect((await who("Selvam")).wage!.left).toBe(-300 * R); // the rest is an advance
  await expect(payWages(d, a, [{ id: 999999, amount: 1 }], "tap-key-3")).rejects.toThrow(/list/); await expect(payWages(d, b, [{ id: p.id, amount: 100 }], "tap-key-4")).rejects.toThrow(/list/); await expect(payWages(d, a, [], "tap-key-5")).rejects.toThrow(/who was paid/); await expect(payWages(d, a, [{ id: p.id, amount: -1 }], "tap-key-6")).rejects.toThrow(/amount/); await expect(payWages(d, sup, [{ id: p.id, amount: 1 }], "tap-key-7")).rejects.toThrow();
});
it("counts notes for each envelope, and finds the week", () => {
  expect(notes([1230 * R, 700 * R, 55 * R])).toEqual({ notes: [{ note: 500, count: 3 }, { note: 200, count: 2 }, { note: 50, count: 1 }, { note: 20, count: 1 }, { note: 10, count: 1 }], coins: 5 * R });
  expect(week("2026-12-30", 6)).toEqual(["2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]); expect(week("2027-01-02", 6)[6]).toBe("2027-01-02"); expect(week("2027-01-03", 6)[6]).toBe("2027-01-09");
});
it("holds back a part until the work is finished", async () => {
  const id = await d.tx(async (q) => (await s.savePayee(q, a, "subcontractor", "Kumar")).id); await setAgreement(d, a, id, one, 100000 * R, 80000 * R, 10); expect(await who("Kumar")).toMatchObject({ left: 10000 * R, held: 10000 * R, over: 0 });
  const m = await money(d, a); expect(m).toMatchObject({ owe: 10000 * R, held: 10000 * R, after: 1250 * R - 10000 * R });
  await setAgreement(d, a, id, one, 100000 * R, 95000 * R, 10); expect(await who("Kumar")).toMatchObject({ left: 0, held: 5000 * R }); await setAgreement(d, a, id, one, 100000 * R, 95000 * R); expect(await who("Kumar")).toMatchObject({ left: 5000 * R, held: 0 }); await expect(setAgreement(d, a, id, one, 1, 0, 50)).rejects.toThrow(/hold/);
});
it("counts extra work only after the client says yes", async () => {
  await st.addStage(d, a, one, "extra", "Loft", 500 * R, false); const x = (await st.stages(d, a))[0], extra = async () => (await c.positions(d, a)).find((p) => p.id === one)!.extra; expect(x.agreed).toBe(false); expect(await extra()).toBe(0);
  await expect(st.askStage(d, a, x.id, "Anand", "")).rejects.toThrow(/agrees/); await st.agreeStage(d, b, x.id); expect(await extra()).toBe(0); await st.agreeStage(d, a, x.id); expect(await extra()).toBe(500 * R); await st.askStage(d, a, x.id, "Anand", "");
});
it("keeps a supervisor at the chosen sites", async () => {
  expect(await s.sites(d, sup)).toHaveLength(2); await s.setPersonSites(d, a, sup.id, [two]); expect((await s.sites(d, sup)).map((x) => x.name)).toEqual(["Flats"]); expect(new Set((await w.work(d, sup)).map((x) => x.site))).toEqual(new Set(["Flats"])); expect(await s.sites(d, a)).toHaveLength(2);
  const spend = (siteId: number, key: string) => c.addCash(d, sup, { kind: "spent", date: c.today(), amount: 100 * R, category: "material", siteId, key });
  await expect(spend(one, "site-key-1")).rejects.toThrow(/Choose a site/); await expect(w.markWork(d, sup, c.today(), one, [{ name: "Selvam", item: "Mason", count: 1 }])).rejects.toThrow(/Choose a site/);
  const id = await spend(two, "site-key-2"), pic = await c.addPhoto(d, sup, jpeg); await expect(c.attachPhoto(d, b, id, pic)).rejects.toThrow(); await expect(c.attachPhoto(d, a, id, pic)).rejects.toThrow(); await c.attachPhoto(d, sup, id, pic); await expect(c.attachPhoto(d, sup, id, pic)).rejects.toThrow(/already has/);
  await expect(s.setPersonSites(d, b, sup.id, [])).rejects.toThrow(); await expect(s.setPersonSites(d, a, aud.id, [one])).rejects.toThrow(/supervisor/); await s.setPersonSites(d, a, sup.id, []); expect(await s.sites(d, sup)).toHaveLength(2);
});
it("lets an auditor look and change nothing", async () => {
  await c.addBill(d, a, { kind: "payable", party: "Steels", siteId: one, category: "material", billNo: "1", date: c.today(), due: "", amount: 1180 * R, note: "", gstRate: "18", hsn: "7214" });
  expect(await c.bills(d, aud)).toHaveLength(2); expect((await gst(d, aud, c.today().slice(0, 7))).byHsn).toEqual([{ hsn: "7214", value: 1000 * R, gst: 180 * R }]); expect((await s.report(d, aud, at(30), c.today())).moneyIn).toBeGreaterThan(0); await s.transactions(d, aud); await s.latestDate(d, aud);
  const bill = (await c.bills(d, a))[0].id, cash = (await c.cashEntries(d, a))[0].id, p = await who("Selvam"), open = (await s.transactions(d, a))[0].id, before = (await d.q("select count(*)::int as n from audit_log where firm_id=$1", [a.firmId]))[0].n;
  const tries: (() => Promise<unknown>)[] = [
    () => c.addCash(d, aud, { kind: "spent", date: c.today(), amount: 1, category: "material", siteId: one, key: "aud-key-1" }), () => c.cancelCash(d, aud, cash), () => c.decideCash(d, aud, cash, true), () => c.addPhoto(d, aud, jpeg), () => c.attachPhoto(d, aud, cash, 1), () => c.closeBill(d, aud, bill), () => c.acceptAll(d, aud, sup.id, [cash]),
    () => c.addBill(d, aud, { kind: "payable", party: "S", siteId: one, category: "material", billNo: "", date: c.today(), due: "", amount: 1, note: "" }), () => c.setSiteMoney(d, aud, one, { contract: 1, budget: null, toFinish: null }),
    () => w.markWork(d, aud, c.today(), one, [{ name: "S", item: "", count: 1 }]), () => w.setRate(d, aud, p.id, "Mason", 1, c.today()), () => w.setAdvance(d, aud, p.id, 1), () => w.setOvertime(d, aud, 2), () => payWages(d, aud, [{ id: p.id, amount: 1 }], "aud-key-2"), () => setPayday(d, aud, 1), () => setBalance(d, aud, acc, 1, at(2)),
    () => s.explain(d, aud, open, [{ category: "material", siteId: one, amount: 1 }]), () => s.setFlag(d, aud, open, true), () => s.addSite(d, aud, "N"), () => s.setSiteActive(d, aud, one, false), () => s.addAccount(d, aud, "N 1111"), () => s.renameAccount(d, aud, acc, "M 1111"), () => s.addPayee(d, aud, "labour", "N"), () => s.renamePayee(d, aud, p.id, "N"), () => s.setPersonSites(d, aud, sup.id, []), () => s.undoImport(d, aud, 1),
    () => setAgreement(d, aud, p.id, one, 1, 0), () => st.addStage(d, aud, one, "extra", "N", 1), () => st.agreeStage(d, aud, 1), () => st.removeStage(d, aud, 1), () => st.askStage(d, aud, 1, "x", ""), () => st.usualStages(d, aud, one), () => mail.newMailCode(d, aud), () => mail.stopMail(d, aud), () => mail.pasteMail(d, aud, "x"),
    () => auth.addPerson(d, aud, "supervisor", "x", "9333333333", "long-password"), () => auth.resetFor(d, aud, sup.id, "long-password"), () => auth.newRecoveryCode(d, aud), () => push.addDevice(d, aud, "x", { endpoint: "https://web.push.apple.com/x", keys: { p256dh: "a", auth: "b" } })];
  for (const [i, t] of tries.entries()) await expect((async () => t())(), `try ${i}`).rejects.toThrow();
  await auth.setUserActive(d, aud, sup.id, false).catch(() => {}); expect((await d.q("select active from app_user where id=$1", [sup.id]))[0].active).toBe(true);
  expect((await d.q("select count(*)::int as n from audit_log where firm_id=$1", [a.firmId]))[0].n).toBe(before);
});
