import type { Db } from "./db";
import { UserError, type Actor } from "./service";
import { COSTS } from "./categories";
import { readEntry, type Draft } from "./entry";

/** Optional. Works with Groq's free tier or any service with the same API. Without a key, typing and the phone keyboard's mic still work. */
const base = () => process.env.AI_BASE_URL ?? "https://api.groq.com/openai/v1";
export const voiceOn = () => !!process.env.GROQ_API_KEY;
const DAILY = 40;

async function call(path: string, body: BodyInit, json: boolean) {
  const r = await fetch(base() + path, { method: "POST", body, signal: AbortSignal.timeout(20000), headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, ...(json ? { "Content-Type": "application/json" } : {}) } });
  if (!r.ok) throw new Error(`AI service ${r.status}`);
  return r.json();
}
async function count(d: Db, a: Actor) {
  await d.q("delete from ai_use where at < now() - interval '2 days'");
  const [{ n }] = await d.q("select count(*)::int as n from ai_use where user_id=$1 and at > now() - interval '1 day'", [a.id]);
  if (n >= DAILY) throw new UserError("You have used voice many times today. Please type this one.");
  await d.q("insert into ai_use (user_id) values ($1)", [a.id]);
}

export async function hear(d: Db, a: Actor, audio: File, sites: { id: number; name: string }[]): Promise<string> {
  if (!voiceOn()) throw new UserError("Voice is not switched on. Please type.");
  if (!audio.size || audio.size > 3e6 || !/^audio\/|^video\/(webm|mp4)/.test(audio.type)) throw new UserError("That recording could not be used. Keep it under 30 seconds.");
  await count(d, a);
  const f = new FormData();
  f.set("file", audio, audio.type.includes("mp4") ? "voice.mp4" : audio.type.includes("ogg") ? "voice.ogg" : "voice.webm");
  f.set("model", process.env.AI_VOICE_MODEL ?? "whisper-large-v3");
  f.set("prompt", `Construction site expense in Tamil, Hindi or English. Sites: ${sites.map((s) => s.name).join(", ")}`.slice(0, 600));
  f.set("temperature", "0");
  try {
    const text = String((await call("/audio/transcriptions", f, false)).text ?? "").trim().slice(0, 500);
    if (!text) throw new Error("empty");
    return text;
  } catch { throw new UserError("Voice is busy or did not catch that. Try again, or type it."); }
}

/** Plain rules first; the model only fills what the rules could not find. Anything it returns is checked against real sites and categories. */
export async function understand(d: Db, a: Actor, text: string, sites: { id: number; name: string }[]): Promise<Draft> {
  const draft = readEntry(text.slice(0, 500), sites);
  if (!voiceOn() || (draft.amount && draft.category && draft.siteId)) return draft;
  try {
    await count(d, a);
    const r = await call("/chat/completions", JSON.stringify({
      model: process.env.AI_TEXT_MODEL ?? "openai/gpt-oss-20b", temperature: 0, response_format: { type: "json_object" },
      messages: [
        { role: "system", content: `Extract one site expense from a contractor's words (Tamil, Hindi, English or mixed). Reply only with JSON: {"rupees": number|null, "category": ${COSTS.map((c) => `"${c.key}"`).join("|")}|null, "siteId": number|null}. rupees is the money paid, not a quantity. Use null when it is not stated. Sites: ${JSON.stringify(sites.map(({ id, name }) => ({ id, name })))}` },
        { role: "user", content: text.slice(0, 500) },
      ],
    }), true);
    const j = JSON.parse(r.choices[0].message.content);
    if (!draft.amount && typeof j.rupees === "number" && j.rupees > 0 && j.rupees < 1e8) draft.amount = Math.round(j.rupees * 100);
    if (!draft.category && COSTS.some((c) => c.key === j.category)) draft.category = j.category;
    if (!draft.siteId && sites.some((s) => s.id === j.siteId)) draft.siteId = j.siteId;
  } catch { /* the person fills in the rest */ }
  return draft;
}
