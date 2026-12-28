import { beforeAll, expect, it } from "vitest";
import { db, type Db } from "../lib/db";
import { addPerson, createFirm, login, sessionUser, setUserActive } from "../lib/auth";
import { parseStatement, readGrid } from "../lib/statement";
import * as s from "../lib/service";
import { reportText, workbook } from "../lib/output";
import * as XLSX from "@e965/xlsx";

const parse = (t: string) => parseStatement(readGrid(new TextEncoder().encode(t)));
const HEAD = "Date,Description,Debit,Credit,Balance\n";
const L = ["01/12/2026,UPI/411111111111/x/steel@ok/A,400,,600", "02/12/2026,UPI/422222222222/x/client@ok/A,,1000,1600", "03/12/2026,UPI/433333333333/x/steel@ok/A,300,,1300", "04/12/2026,UPI/444444444444/School fees/school@ok/A,200,,1100"];
let d: Db, A: s.Actor, B: s.Actor, acc: number, site: number, site2: number, accountant: s.Actor;

beforeAll(async () => {
  if (!process.env.DATABASE_URL) process.env.PGLITE_DIR = "memory://";
  d = await db();
  const u = Date.now();
  A = await createFirm(d, { firm: "A", name: "Owner A", email: `a${u}@x.in`, password: "long-password" });
  B = await createFirm(d, { firm: "B", name: "Owner B", email: `b${u}@x.in`, password: "long-password" });
  await addPerson(d, A, "accountant", "Acc", `c${u}@x.in`, "long-password");
  accountant = (await sessionUser(d, await login(d, `c${u}@x.in`, "long-password")))!;
  acc = await s.addAccount(d, A, "Bank"); site = await s.addSite(d, A, "Velachery"); site2 = await s.addSite(d, A, "Tambaram");
});
const txns = (f: s.Filter = {}) => s.transactions(d, A, f);

it("imports overlapping statements without duplicates", async () => {
  expect(await s.importStatement(d, A, acc, "1.csv", parse(HEAD + L.slice(0, 3).join("\n")))).toEqual({ added: 3, duplicates: 0 });
  expect(await s.importStatement(d, A, acc, "1.csv", parse(HEAD + L.slice(0, 3).join("\n")))).toEqual({ added: 0, duplicates: 3 });
  const both = await Promise.all([1, 2].map(() => s.importStatement(d, A, acc, "2.csv", parse(HEAD + L.slice(1).join("\n")))));
  expect(both.map((b) => b.added).sort()).toEqual([0, 1]);
  expect(await txns()).toHaveLength(4);
});
it("validates explanations", async () => {
  const [t] = (await txns()).filter((x) => x.amount === -40000);
  const bad = (splits: s.Split[], m: RegExp) => expect(s.explain(d, A, t.id, splits)).rejects.toThrow(m);
  await bad([{ category: "material", siteId: site, amount: 39999 }], /add up/);
  await bad([{ category: "material", siteId: null, amount: 40000 }], /Choose a site/);
  await bad([{ category: "client", siteId: site, amount: 40000 }], /what this payment/);
  await bad([{ category: "material", siteId: site, amount: 50000 }, { category: "labour", siteId: site, amount: -10000 }], /above zero/);
  await s.explain(d, A, t.id, [{ category: "material", siteId: site, amount: 40000 }]);
});
it("suggests the last answer, and splits across sites", async () => {
  const [t] = (await txns({ status: "open" })).filter((x) => x.amount === -30000);
  expect(t.suggestion).toMatchObject({ category: "material", siteId: site, times: 1 });
  await s.explain(d, A, t.id, [{ category: "material", siteId: site, amount: 10000 }, { category: "labour", siteId: site2, amount: 20000 }]);
});
it("report matches the bank and keeps unexplained money apart", async () => {
  const r = await s.report(d, A, "2026-12-01", "2026-12-31");
  expect([r.moneyIn, r.moneyOut, r.openCount, r.openValue]).toEqual([100000, 90000, 2, 120000]);
  expect(r.sites.map((x) => [x.site, x.paid, x.received])).toEqual([["Tambaram", 20000, 0], ["Velachery", 50000, 0]]);
  expect(reportText("A", r)).toContain("Needs details: 2 payments, ₹1,200");
});
it("hides the owner's personal payments from the accountant", async () => {
  const [t] = (await txns()).filter((x) => x.amount === -20000);
  await expect(s.explain(d, accountant, t.id, [{ category: "personal", siteId: null, amount: 20000 }])).rejects.toThrow(/Only the owner/);
  await s.explain(d, A, t.id, [{ category: "personal", siteId: null, amount: 20000 }], "secret note");
  await expect(s.explain(d, accountant, t.id, [{ category: "office", siteId: null, amount: 20000 }])).rejects.toThrow(/Only the owner/);
  const seen = await s.transactions(d, accountant), r = await s.report(d, accountant, "2026-12-01", "2026-12-31");
  const wb = XLSX.read(workbook("A", r, seen, [], [])), dump = JSON.stringify(wb.SheetNames.map((n) => XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1 }))) + JSON.stringify([seen, await s.history(d, accountant)]);
  expect(dump).not.toMatch(/school|secret/i);
  expect(dump).toMatch(/Owner's personal/);
});
it("keeps firms apart", async () => {
  const [t] = await txns();
  expect(await s.transactions(d, B)).toHaveLength(0);
  await expect(s.explain(d, B, t.id, [{ category: "office", siteId: null, amount: 1 }])).rejects.toThrow(/not found/);
  await expect(s.importStatement(d, B, acc, "x", parse(HEAD + L[0]))).rejects.toThrow(/bank account/);
  const mine = (await txns({ status: "open" }))[0];
  const other = await s.addSite(d, B, "B site");
  await expect(s.explain(d, A, mine.id, [{ category: "client", siteId: other, amount: mine.amount }])).rejects.toThrow(/from the list/);
});
it("removes only untouched uploads", async () => {
  const list = await s.imports(d, A);
  await expect(s.undoImport(d, A, list[list.length - 1].id)).rejects.toThrow(/already explained/);
  await expect(s.undoImport(d, accountant, list[0].id)).rejects.toThrow(/Only the owner/);
  const acc2 = await s.addAccount(d, A, "Second");
  await s.importStatement(d, A, acc2, "wrong.csv", parse(HEAD + L[0]));
  await s.undoImport(d, A, (await s.imports(d, A))[0].id);
  expect(await txns()).toHaveLength(4);
});
it("limits password guesses and cuts access", async () => {
  for (let i = 0; i < 8; i++) await expect(login(d, "guess@x.in", "nope")).rejects.toThrow(/Wrong/);
  await expect(login(d, "guess@x.in", "nope")).rejects.toThrow(/Too many/);
  await setUserActive(d, A, accountant.id, false);
  const [u] = await d.q("select email from app_user where id=$1", [accountant.id]);
  await expect(login(d, u.email, "long-password")).rejects.toThrow(/Wrong/);
});
