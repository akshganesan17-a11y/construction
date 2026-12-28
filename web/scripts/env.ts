import { existsSync, readFileSync } from "node:fs";
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
export const app = (process.env.APP_URL || "http://localhost:3000").replace(/\/+$/, "");
export const demoCode = () => (existsSync(".data/demo-mail-code") ? readFileSync(".data/demo-mail-code", "utf8").trim() : "");
export async function post(code: string, raw: Uint8Array | string): Promise<string> {
  const r = await fetch(app + "/mail", { method: "POST", headers: { Authorization: `Bearer ${code}`, "Content-Type": "message/rfc822" }, body: raw as BodyInit, redirect: "manual" });
  if (r.status === 401) throw new Error("The app did not accept the code. Make a new one under Bank emails and put it in MAIL_CODE.");
  if (!r.ok) throw new Error(`The app answered ${r.status}. Check APP_URL.`);
  return (await r.json()).result;
}
