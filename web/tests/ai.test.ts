import { createServer, type Server } from "node:http";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { db, type Db } from "../lib/db";
import { createFirm } from "../lib/auth";
import { aiSetup, hear, readBill, scanOn, understand, voiceOn } from "../lib/ai";
import type { Actor } from "../lib/service";
let srv: Server, d: Db, a: Actor, reply = "", heard = "cement 500", refuse: Record<string, number> = {}, seen: { url: string; body: string }[] = [];
const photo = new Uint8Array([0xff, 0xd8, 0xff, 1]), read = () => readBill(d, a, photo, "2026-12-10");
beforeAll(async () => {
  if (!process.env.DATABASE_URL) process.env.PGLITE_DIR = "memory://";
  srv = createServer((q, r) => { let b = ""; q.setEncoding("latin1").on("data", (x) => (b += x)).on("end", () => { seen.push({ url: q.url!, body: b }); r.setHeader("content-type", "application/json"); const no = Object.keys(refuse).find((m) => b.includes(m + "\r\n")); if (no) { r.statusCode = refuse[no]; return r.end("{}"); } r.end(q.url!.includes("audio") ? JSON.stringify({ text: heard }) : JSON.stringify({ choices: [{ message: { content: reply } }] })); }); });
  await new Promise<void>((r) => srv.listen(0, r));
  d = await db(); a = await createFirm(d, { firm: "AI", name: "x", email: `ab${Date.now()}@x.in`, password: "long-password" });
}, 30000);
afterAll(() => srv.close());
beforeEach(() => { seen = []; refuse = {}; heard = "cement 500"; for (const k of ["GROQ_API_KEY", "AI_BASE_URL", "AI_TEXT_MODEL", "AI_VOICE_MODEL", "AI_VISION_MODEL"]) delete process.env[k]; process.env.AI_PROVIDER = "ollama"; process.env.OLLAMA_URL = `http://127.0.0.1:${(srv.address() as any).port}/`; });
it("is chosen by settings", () => {
  expect(aiSetup()).toMatchObject({ local: true, text: "gemma4:e2b", voice: "gemma4:e2b", vision: "" });
  process.env.AI_VOICE_MODEL = "off"; expect(voiceOn()).toBe(false); expect(scanOn()).toBe(true);
  process.env.AI_PROVIDER = ""; expect(scanOn()).toBe(true); process.env.AI_VISION_MODEL = "off"; expect(scanOn()).toBe(false); delete process.env.AI_VISION_MODEL;
  delete process.env.AI_VOICE_MODEL; process.env.GROQ_API_KEY = "k"; expect(aiSetup()).toMatchObject({ local: false, voice: "whisper-large-v3", vision: "" });
  process.env.AI_PROVIDER = "off"; expect(voiceOn()).toBe(false);
});
it("reads speech and words locally, without a daily limit", async () => {
  await d.q("insert into ai_use (user_id) select $1 from generate_series(1,60)", [a.id]);
  expect(await hear(d, a, new File([new Uint8Array(50)], "x.wav", { type: "audio/wav" }), [])).toBe("cement 500");
  expect(seen[0].url).toBe("/v1/audio/transcriptions"); expect(seen[0].body).toContain('filename="voice.wav"'); expect(seen[0].body).not.toContain('name="prompt"');
  reply = '```json\n{"rupees":700,"category":"labour","siteId":null}\n```'; expect(await understand(d, a, "vela", [])).toMatchObject({ amount: 70000, category: "labour" });
});
it("says what went wrong with online voice", async () => {
  process.env.AI_PROVIDER = "groq"; process.env.GROQ_API_KEY = "k"; process.env.AI_BASE_URL = `http://127.0.0.1:${(srv.address() as any).port}`; await d.q("delete from ai_use where user_id=$1", [a.id]);
  const say = () => hear(d, a, new File([new Uint8Array(50)], "x.wav", { type: "audio/wav" }), []), uses = async () => (await d.q("select count(*)::int as n from ai_use where user_id=$1", [a.id]))[0].n;
  const usual = "whisper-large-v3", fast = "whisper-large-v3-turbo";
  refuse = { [usual]: 429 }; expect(await say()).toBe("cement 500"); expect(seen).toHaveLength(2); // the faster version has its own limit
  refuse = { [usual]: 429, [fast]: 429 }; await expect(say()).rejects.toThrow(/reached its limit/);
  seen = []; refuse = { [usual]: 401 }; await expect(say()).rejects.toThrow(/refused the app's key/); expect(seen).toHaveLength(1);
  refuse = { [usual]: 500 }; await expect(say()).rejects.toThrow(/code 500/);
  refuse = {}; heard = " "; await expect(say()).rejects.toThrow(/No words were heard/);
  const n = await uses(); reply = '{"rupees":700}'; await understand(d, a, "vela", [], true); expect(await uses()).toBe(n); await understand(d, a, "vela", []); expect(await uses()).toBe(n + 1);
});
it("can use another model for bill photos", async () => {
  process.env.AI_VISION_MODEL = "gemma4:e2b";
  reply = '{"supplier":" Anbu  Paints ","invoice_number":118,"date":"2026-12-08","total":"₹31,750.50"}';
  expect(await read()).toEqual({ party: "Anbu Paints", billNo: "118", date: "2026-12-08", amount: 3175050, items: "" });
  expect(JSON.parse(seen[0].body).messages[1].content[1].image_url.url).toMatch(/^data:image\/jpeg;base64,/);
  reply = '{"supplier":"A","invoice_number":"null","date":"2027-01-01","total":"-5"}'; expect(await read()).toEqual({ party: "A", billNo: "", date: "", amount: null, items: "" }); // future date and odd total are dropped
  reply = '{"supplier":null,"total":null}'; await expect(read()).rejects.toThrow(/Nothing could be read/);
  reply = "sorry"; await expect(read()).rejects.toThrow(/could not be read just now/);
  await expect(readBill(d, a, new Uint8Array([1, 2, 3]), "2026-12-10")).rejects.toThrow(/photo/);
});
