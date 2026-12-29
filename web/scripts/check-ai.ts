/** Checks that the AI set in .env.local answers, using made-up words. */
import "./env";
import { aiSetup } from "../lib/ai";
const s = aiSetup();
if (!s.text) { console.log("AI is off. To use Ollama, put AI_PROVIDER=ollama in .env.local."); process.exit(0); }
console.log(`Using ${s.local ? "Ollama on this computer" : "the online service"} at ${s.base}`);
if (s.local) {
  const r = await fetch(s.base + "/models").catch(() => null);
  if (!r?.ok) { console.error("Ollama is not answering. Install it from ollama.com and open it, then try again."); process.exit(1); }
  const have: string[] = ((await r.json()).data ?? []).map((m: { id: string }) => m.id);
  const need = [...new Set([s.text, s.voice, s.vision].filter(Boolean))].filter((m) => !have.some((h) => h === m || h === `${m}:latest`));
  if (need.length) { console.error(`Not downloaded yet. Run:\n${need.map((m) => `  ollama pull ${m}`).join("\n")}`); process.exit(1); }
}
const t = Date.now(), r = await fetch(s.base + "/chat/completions", { method: "POST", signal: AbortSignal.timeout(300000), headers: { "Content-Type": "application/json", Authorization: `Bearer ${s.local ? "ollama" : process.env.GROQ_API_KEY}` },
  body: JSON.stringify({ model: s.text, temperature: 0, response_format: { type: "json_object" }, ...(s.local ? { reasoning_effort: "none" } : {}), messages: [{ role: "user", content: 'Reply only with JSON {"rupees": number}. How many rupees: "cement four thousand two hundred"?' }] }) });
if (!r.ok) { console.error(`It answered with an error (${r.status}): ${(await r.text()).slice(0, 300)}`); process.exit(1); }
const said = (await r.json()).choices?.[0]?.message?.content ?? "";
console.log(`Answer: ${said.trim()}  (${((Date.now() - t) / 1000).toFixed(1)}s, the first one is the slowest)`);
console.log(`${/4200\b/.test(said) ? "Working." : "It answers, but got this wrong. A larger model may do better."}  Voice: ${s.voice || "off"}. Bill photos: ${s.vision || "read inside the app, no AI service needed"}.`);
