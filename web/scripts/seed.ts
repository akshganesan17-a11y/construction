/** Creates an invented Chennai firm to try the app with. Refuses to run against a production setup. */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { db } from "../lib/db";
import { addPerson, createFirm } from "../lib/auth";
import { parseStatement, readGrid } from "../lib/statement";
import { owed, setAgreement } from "../lib/owed";
import { daysAgo, markWork } from "../lib/wages";
import { addStage, usualStages } from "../lib/stages";
import * as s from "../lib/service";
import * as c from "../lib/cash";
import { newMailCode } from "../lib/mail";
if (process.env.NODE_ENV === "production") throw new Error("Not for production.");
const email = "demo@example.com", password = process.env.DEMO_PASSWORD ?? "demo-password";
const d = await db();
if ((await d.q("select 1 from app_user where email=$1", [email])).length) { console.log(`Already there. Sign in with ${email}`); process.exit(0); }
const a = await createFirm(d, { firm: "Marina Interiors (demo)", name: "Demo Owner", email, password });
const site: Record<string, number> = {};
for (const n of ["Velachery villa", "Tambaram flats", "Anna Nagar office"]) site[n] = await s.addSite(d, a, n);
const acc = await s.addAccount(d, a, "Current account 4321");
await s.importStatement(d, a, acc, "november.csv", parseStatement(readGrid(readFileSync(new URL("../samples/november.csv", import.meta.url)))));
const by: [RegExp, string, string | null, Partial<s.Split>?][] = [[/BALAJI/, "material", "Velachery villa", { payee: "Sri Balaji Steels", item: "Steel" }], [/MURUGAN/, "labour", "Tambaram flats", { payee: "Murugan", item: "Mason" }], [/KUMAR ELECT/, "subcontractor", "Anna Nagar office", { payee: "Kumar Electricals", item: "Electrical" }], [/LAKSHMI/, "client", "Velachery villa"], [/RENT/, "office", null, { item: "Rent" }]];
for (const t of await s.transactions(d, a)) { const m = by.find(([re]) => re.test(t.party)); if (m) await s.explain(d, a, t.id, [{ category: m[1], siteId: m[2] ? site[m[2]] : null, amount: Math.abs(t.amount), ...m[3] }]); }
await s.importStatement(d, a, acc, "december.csv", parseStatement(readGrid(readFileSync(new URL("../samples/december.csv", import.meta.url)))));
const ramesh = await addPerson(d, a, "supervisor", "Ramesh", "9000000001", password);
const sup: s.Actor = { id: ramesh, firmId: a.firmId, role: "supervisor" };
const adv = (await s.transactions(d, a, { status: "open" })).find((t) => /RAMESH/.test(t.party))!;
await s.explain(d, a, adv.id, [{ category: "advance", siteId: null, personId: ramesh, amount: 2000000 }]);
const spent = (date: string, amount: number, category: string, name: string, note: string, i: number) => c.addCash(d, sup, { kind: "spent", date, amount, category, siteId: site[name], note, key: `seed-key-${i}` });
await c.decideCash(d, a, await spent("2026-12-05", 420000, "material", "Velachery villa", "Cement, 10 bags", 1), true);
await spent("2026-12-06", 650000, "labour", "Tambaram flats", "Two masons, two helpers", 2);
await spent("2026-12-08", 85000, "site_other", "Tambaram flats", "Auto for tiles", 3);
await c.addCash(d, sup, { kind: "request", date: "2026-12-09", amount: 1500000, note: "Next week wages", key: "seed-key-4" });
const bill = { kind: "payable", category: "material", billNo: "", note: "", due: "" };
await c.addBill(d, a, { ...bill, party: "Sri Balaji Steels", siteId: site["Velachery villa"], billNo: "SB-118", date: "2026-11-28", due: "2026-12-12", amount: 5640000, gstRate: "18" });
await c.addBill(d, a, { ...bill, kind: "receivable", party: "Lakshmi Homes", siteId: site["Velachery villa"], date: "2026-12-01", due: "2026-12-20", amount: 40000000 });
const kumar = (await owed(d, a)).find((p) => p.name === "Kumar Electricals")!;
await setAgreement(d, a, kumar.id, site["Anna Nagar office"], 30000000, 10000000);
for (const day of [4, 3, 2, 1]) await markWork(d, a, daysAgo(day), site["Tambaram flats"], [{ name: "Murugan", item: "Mason", count: day === 2 ? 2 : 3, rate: 90000 }, { name: "Murugan", item: "Helper", count: 2, rate: 60000 }, { name: "Selvam", item: "Painter", count: day === 3 ? 0.5 : 1, rate: 80000 }]);
await c.addCash(d, a, { kind: "spent", date: daysAgo(2), amount: 100000, category: "labour", siteId: site["Tambaram flats"], payee: "Selvam", note: "Advance", key: "seed-key-5" });
await c.setSiteMoney(d, a, site["Velachery villa"], { contract: 120000000, budget: 95000000, toFinish: 78000000 });
await c.setSiteMoney(d, a, site["Tambaram flats"], { contract: null, budget: 3000000, toFinish: null });
await usualStages(d, a, site["Velachery villa"]); await addStage(d, a, site["Velachery villa"], "extra", "One more bathroom", 6500000);
await addPerson(d, a, "auditor", "Meena", "9000000002", password);
mkdirSync(".data", { recursive: true });
writeFileSync(".data/demo-mail-code", await newMailCode(d, a), { mode: 0o600 }); // used by `npm run demo-mail`
console.log(`Ready. Owner: ${email} / ${password}   Supervisor: 9000000001 / ${password}`);
process.exit(0);
