import { createServer } from "node:http";
import { describe, expect, it } from "vitest";
import { findAmounts, readEntry } from "../lib/entry";
const sites = [{ id: 1, name: "Velachery villa" }, { id: 2, name: "Tambaram flats" }, { id: 3, name: "Plot 12" }];
describe("spoken entries", () => {
  it.each([
    ["Velachery ku cement ku 42,000 pay panniten", 42000, "material", 1],
    ["Tambaram labour 18500", 18500, "labour", 2],
    ["50 bags cement 21000 rupees velachery villa", 21000, "material", 1],
    ["rs 500 auto tambaram", 500, "site_other", 2],
    ["Plot 12 sand 8k", 8000, "material", 3],
    ["2 lakh steel velachery", 200000, "material", 1],
    ["1.5 lakh steel", 150000, "material", null],
    ["pathayiram kooli Tambaram", 10000, "labour", 2],
    ["vela site mason ku ezhaayiram", 7000, "labour", null],
    ["rendu latcham kambi", 200000, "material", null],
    ["five thousand five hundred for plumber", 5500, "subcontractor", null],
    ["twenty two thousand wages", 22000, "labour", null],
    ["सीमेंट पांच हजार रुपये", 5000, "material", null],
    ["வேளச்சேரி சிமெண்ட் பத்தாயிரம் ரூபாய்", 10000, "material", null],
    ["கூலி 3 ஆயிரம்", 3000, "labour", null],
    ["hello", null, null, null],
    ["one more thing for the site", null, null, null],
  ])("%s", (t, rupees, category, siteId) => expect(readEntry(t, sites)).toMatchObject({ amount: rupees === null ? null : rupees * 100, category, siteId }));
  it("prefers the number marked as money", () => expect(findAmounts("5000 bricks for rs 900")[0]).toBe(90000));
});
it("uses the AI service only for gaps, and ignores made-up values", async () => {
  let reply = { rupees: 7000, category: "labour", siteId: 99 } as object, calls = 0;
  const srv = createServer((_, r) => { calls++; r.setHeader("content-type", "application/json"); r.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(reply) } }] })); });
  await new Promise<void>((r) => srv.listen(0, r));
  process.env.GROQ_API_KEY = "test"; process.env.AI_BASE_URL = `http://127.0.0.1:${(srv.address() as any).port}`;
  if (!process.env.DATABASE_URL) process.env.PGLITE_DIR = "memory://";
  const { db } = await import("../lib/db"), { understand } = await import("../lib/ai"), { createFirm } = await import("../lib/auth");
  const d = await db(), a = await createFirm(d, { firm: "AI", name: "x", email: `ai${Date.now()}@x.in`, password: "long-password" });
  expect(await understand(d, a, "vela site konjam panam", sites)).toMatchObject({ amount: 700000, category: "labour", siteId: null });
  await understand(d, a, "Tambaram labour 18500", sites);
  expect(calls).toBe(1);
  srv.close();
  expect(await understand(d, a, "cement", sites)).toMatchObject({ amount: null, category: "material" }); // service down
}, 30000); // starts a database
