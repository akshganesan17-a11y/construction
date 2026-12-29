import type { Db } from "./db";
import { office, UserError, type Actor } from "./service";
import { parsePaise } from "./money";
import { parseDate } from "./statement";
import { COSTS } from "./categories";
import { billFrom, type BillDraft } from "./billtext";
import { readPhoto } from "./ocr";
import { readEntry, type Draft } from "./entry";

/**
 * Optional. AI_PROVIDER=ollama runs everything on this computer; AI_PROVIDER=groq uses the online service and needs GROQ_API_KEY.
 * Both speak the same API, so AI_BASE_URL can point at any other service that does too. Without AI, typing still works.
 */
export function aiSetup() {
  const e = process.env, kind = e.AI_PROVIDER?.trim().toLowerCase() || (e.GROQ_API_KEY ? "groq" : "off"), local = kind === "ollama", on = local || (kind === "groq" && !!e.GROQ_API_KEY);
  const model = (set: string | undefined, usual: string) => (!on || set === "off" ? "" : set || usual), one = "gemma4:e2b"; // reads text, pictures and speech
  return { local, base: e.AI_BASE_URL || (local ? (e.OLLAMA_URL || "http://127.0.0.1:11434").replace(/\/+$/, "") + "/v1" : "https://api.groq.com/openai/v1"),
    text: model(e.AI_TEXT_MODEL, local ? one : "openai/gpt-oss-20b"), voice: model(e.AI_VOICE_MODEL, local ? one : "whisper-large-v3"), vision: model(e.AI_VISION_MODEL, "") };
}
export type { BillDraft };
export const voiceOn = () => !!aiSetup().voice;
/** Bill photos are read inside the app, by the models in ocr/. No key, and nothing is sent out. AI_VISION_MODEL swaps in another reader; "off" hides it. */
export const scanOn = () => process.env.AI_VISION_MODEL !== "off";
const DAILY = 40;

class Refused extends Error { constructor(readonly status: number) { super(`AI service ${status}`); } }
async function call(path: string, body: BodyInit, json: boolean) {
  const { local, base } = aiSetup(); // a laptop is slower, most of all on the first request
  const r = await fetch(base + path, { method: "POST", body, signal: AbortSignal.timeout(local ? 180000 : 20000), headers: { Authorization: `Bearer ${local ? "ollama" : process.env.GROQ_API_KEY}`, ...(json ? { "Content-Type": "application/json" } : {}) } });
  if (!r.ok) throw new Refused(r.status);
  return r.json();
}
async function ask(model: string, system: string, user: unknown) {
  const r = await call("/chat/completions", JSON.stringify({ model, temperature: 0, response_format: { type: "json_object" }, ...(aiSetup().local ? { reasoning_effort: "none" } : {}),
    messages: [{ role: "system", content: system }, { role: "user", content: user }] }), true);
  return JSON.parse(String(r.choices[0].message.content).replace(/^\s*```(?:json)?|```\s*$/g, ""));
}
async function count(d: Db, a: Actor) {
  if (aiSetup().local) return; // free, so not limited
  await d.q("delete from ai_use where at < now() - interval '2 days'");
  const [{ n }] = await d.q("select count(*)::int as n from ai_use where user_id=$1 and at > now() - interval '1 day'", [a.id]);
  if (n >= DAILY) throw new UserError("You have reached today's limit for voice and bill reading. Please type this one.");
  await d.q("insert into ai_use (user_id) values ($1)", [a.id]);
}

export async function hear(d: Db, a: Actor, audio: File, sites: { id: number; name: string }[]): Promise<string> {
  if (!voiceOn()) throw new UserError("Voice is not switched on. Please type.");
  if (!audio.size || audio.size > 3e6 || !/^audio\/|^video\/(webm|mp4)/.test(audio.type)) throw new UserError("That recording could not be used. Keep it under 30 seconds.");
  await count(d, a);
  const f = new FormData();
  f.set("file", audio, audio.type.includes("wav") ? "voice.wav" : audio.type.includes("mp4") ? "voice.mp4" : audio.type.includes("ogg") ? "voice.ogg" : "voice.webm");
  f.set("model", aiSetup().voice);
  if (!aiSetup().local) f.set("prompt", `Construction site expense in Tamil, Hindi or English. Sites: ${sites.map((s) => s.name).join(", ")}`.slice(0, 600));
  if (!aiSetup().local) f.set("temperature", "0");
  if (/^[a-z]{2}$/.test(process.env.AI_VOICE_LANGUAGE ?? "")) f.set("language", process.env.AI_VOICE_LANGUAGE!);
  const send = async () => String((await call("/audio/transcriptions", f, false)).text ?? "").trim().slice(0, 500);
  let text = "";
  try {
    text = await send().catch((e) => {
      // The usual model is gone or full: its faster version has its own limit.
      if (aiSetup().local || process.env.AI_VOICE_MODEL || !(e instanceof Refused) || ![404, 429].includes(e.status)) throw e;
      f.set("model", "whisper-large-v3-turbo"); return send();
    });
  } catch (e) {
    console.error("Voice failed:", (e as Error).message);
    const s = e instanceof Refused ? e.status : 0;
    throw new UserError(s === 401 || s === 403 ? "The voice service refused the app's key. The owner needs to check it. You can type instead." : s === 429 ? "The voice service has reached its limit for now. Try again in a few minutes, or type it."
      : `The voice service did not answer${s ? ` (code ${s})` : ""}. Try again, or type it.`);
  }
  if (!text) throw new UserError("No words were heard. Hold the phone closer and try again, or type it.");
  return text;
}

/** Plain rules first; the model only fills what the rules could not find. Anything it returns is checked against real sites and categories. */
export async function understand(d: Db, a: Actor, text: string, sites: { id: number; name: string }[], counted = false): Promise<Draft> {
  const draft = readEntry(text.slice(0, 500), sites);
  if (!aiSetup().text || (draft.amount && draft.category && draft.siteId)) return draft;
  try {
    if (!counted) await count(d, a);
    const j = await ask(aiSetup().text, `Extract one site expense from a contractor's words (Tamil, Hindi, English or mixed). Reply only with JSON: {"rupees": number|null, "category": ${COSTS.map((c) => `"${c.key}"`).join("|")}|null, "siteId": number|null}. rupees is the money paid, not a quantity. Use null when it is not stated. Sites: ${JSON.stringify(sites.map(({ id, name }) => ({ id, name })))}`, text.slice(0, 500));
    if (!draft.amount && typeof j.rupees === "number" && j.rupees > 0 && j.rupees < 1e8) draft.amount = Math.round(j.rupees * 100);
    if (!draft.category && COSTS.some((c) => c.key === j.category)) draft.category = j.category;
    if (!draft.siteId && sites.some((s) => s.id === j.siteId)) draft.siteId = j.siteId;
  } catch (e) { console.error("Reading words failed:", (e as Error).message); /* the person fills in the rest */ }
  return draft;
}

/** Reads a supplier's bill from a photo. A draft only: the person checks it against the bill before saving. */
export async function readBill(d: Db, a: Actor, photo: Uint8Array, today: string): Promise<BillDraft> {
  office(a);
  if (!scanOn()) throw new UserError("Bill reading is not switched on. Please type the details.");
  if (photo.length > 1_500_000 || photo[0] !== 0xff || photo[1] !== 0xd8) throw new UserError("That photo could not be read. Try another one.");
  const recent = (x: string) => (x && x <= today && Date.parse(today) - Date.parse(x) < 730 * 864e5 ? x : ""), real = (x: number | null) => (x && x > 0 && x < 1e11 ? x : null);
  const done = (out: BillDraft) => { if (!out.party && !out.amount) throw new UserError("Nothing could be read from that photo. Take it closer and in good light, or type the details."); return out; };
  if (!aiSetup().vision) {
    let b: BillDraft;
    try { b = billFrom(await readPhoto(photo)); } catch (e) { console.error("Bill reading failed:", (e as Error).message); throw new UserError("The bill could not be read just now. Type the details, or try the photo again."); }
    return done({ ...b, date: recent(b.date), amount: real(b.amount) });
  }
  await count(d, a);
  let j: Record<string, unknown>;
  try {
    j = await ask(aiSetup().vision, `You read Indian supplier bills and tax invoices, printed or handwritten. Copy what is written; never work anything out. Reply only with JSON holding these four keys, all strings:
- "supplier": the shop that issued the bill, at the top, not the customer it is billed to
- "invoice_number": the characters printed next to "Invoice No" or "Bill No"
- "date": the bill date as YYYY-MM-DD. Dates on the bill are day first
- "total": the final amount to pay including GST, copied digit by digit
Use "" for anything that is not on the bill or that you cannot read.`,
      [{ type: "text", text: "Read this bill." }, { type: "image_url", image_url: { url: `data:image/jpeg;base64,${Buffer.from(photo).toString("base64")}` } }]);
  } catch (e) { console.error("Bill reading failed:", (e as Error).message); throw new UserError("The bill could not be read just now. Type the details, or try the photo again."); }
  const str = (v: unknown, n: number) => (typeof v === "string" || typeof v === "number" ? String(v).replace(/\s+/g, " ").trim().slice(0, n) : "").replace(/^(null|none|n\/a|unknown)$/i, "");
  const amount = parsePaise(str(j.total, 30).replace(/^(rs\.?|inr|₹)\s*/i, "").replace(/\/-$/, "")), date = parseDate(str(j.date, 20));
  return done({ party: str(j.supplier, 80), billNo: str(j.invoice_number, 40), date: recent(date ?? ""), amount: real(amount), items: "" });
}
