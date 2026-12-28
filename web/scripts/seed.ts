/** Creates an invented Chennai firm to try the app with. Refuses to run against a production setup. */
import { readFileSync } from "node:fs";
import { db } from "../lib/db";
import { createFirm } from "../lib/auth";
import { parseStatement, readGrid } from "../lib/statement";
import * as s from "../lib/service";
if (process.env.NODE_ENV === "production") throw new Error("Not for production.");
const email = "demo@example.com", password = process.env.DEMO_PASSWORD ?? "demo-password";
const d = await db();
if ((await d.q("select 1 from app_user where email=$1", [email])).length) { console.log(`Already there. Sign in with ${email}`); process.exit(0); }
const a = await createFirm(d, { firm: "Marina Interiors (demo)", name: "Demo Owner", email, password });
const site: Record<string, number> = {};
for (const n of ["Velachery villa", "Tambaram flats", "Anna Nagar office"]) site[n] = await s.addSite(d, a, n);
const acc = await s.addAccount(d, a, "Current account 4321");
await s.importStatement(d, a, acc, "november.csv", parseStatement(readGrid(readFileSync(new URL("../samples/november.csv", import.meta.url)))));
const by: [RegExp, string, string | null][] = [[/BALAJI/, "material", "Velachery villa"], [/MURUGAN/, "labour", "Tambaram flats"], [/KUMAR ELECT/, "subcontractor", "Anna Nagar office"], [/LAKSHMI/, "client", "Velachery villa"], [/RENT/, "office", null]];
for (const t of await s.transactions(d, a)) { const m = by.find(([re]) => re.test(t.party)); if (m) await s.explain(d, a, t.id, [{ category: m[1], siteId: m[2] ? site[m[2]] : null, amount: Math.abs(t.amount) }]); }
await s.importStatement(d, a, acc, "december.csv", parseStatement(readGrid(readFileSync(new URL("../samples/december.csv", import.meta.url)))));
console.log(`Ready. Sign in with ${email} / ${password}`);
process.exit(0);
