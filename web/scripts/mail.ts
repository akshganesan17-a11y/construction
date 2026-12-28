/** Watches a mailbox for bank alerts and hands them to the app. Opens it read-only: nothing is changed, sent or deleted. */
import { ImapFlow } from "imapflow";
import { bankDomains } from "../lib/alert";
import { app, post } from "./env";
const { MAIL_USER: user, MAIL_APP_PASSWORD: pass, MAIL_CODE: code, MAIL_HOST: host = "imap.gmail.com" } = process.env;
if (!user || !pass || !code) { console.error("Set MAIL_USER, MAIL_APP_PASSWORD and MAIL_CODE in .env.local first. The steps are in MAIL.md."); process.exit(1); }
const port = Number(process.env.MAIL_PORT || 993), here = ["localhost", "127.0.0.1"].includes(host), days = Number(process.env.MAIL_DAYS || 7), every = Number(process.env.MAIL_EVERY || 20) * 1000;
const fromBank = (a = "") => bankDomains().some((b) => { const h = a.toLowerCase().split("@")[1] ?? ""; return h === b || h.endsWith("." + b); });
const sent = new Set<number>(), said = { added: "payment added", known: "already here", no_account: "read, but that bank account is not in the app yet", unread: "could not be read, see Bank emails in the app", ignored: "not a payment", refused: "sender could not be confirmed, so not used" } as Record<string, string>;
let stop = false, wait = every;
process.on("SIGINT", () => { stop = true; console.log("\nStopped."); process.exit(0); });
console.log(`Watching ${host} for bank emails from the last ${days} days. Press Ctrl+C to stop.`);
while (!stop) {
  const box = new ImapFlow({ host, port, secure: !here, auth: { user, pass }, logger: false });
  box.on("error", () => {});
  try {
    await box.connect();
    await box.mailboxOpen(process.env.MAIL_FOLDER || "INBOX", { readOnly: true });
    wait = every;
    while (!stop) {
      await box.noop();
      const ids = ((await box.search({ since: new Date(Date.now() - days * 864e5) }, { uid: true })) || []).filter((u) => !sent.has(u)), mine: number[] = [];
      if (ids.length) for await (const m of box.fetch(ids, { envelope: true, size: true }, { uid: true })) { if (fromBank(m.envelope?.from?.[0]?.address) && (m.size ?? 0) < 1_400_000) mine.push(m.uid); else sent.add(m.uid); }
      for (const uid of mine) {
        const m = await box.fetchOne(String(uid), { source: true }, { uid: true });
        if (m && m.source) { const r = await post(code, m.source); console.log(`${new Date().toLocaleTimeString()}  Bank email: ${said[r] ?? r}`); }
        sent.add(uid);
      }
      await new Promise((r) => setTimeout(r, every));
    }
  } catch (e) {
    const x = e as Error & { authenticationFailed?: boolean };
    if (x.authenticationFailed) { console.error("The mailbox refused the sign-in. Use a Gmail app password, not your normal password. See MAIL.md."); process.exit(1); }
    if (/did not accept the code/.test(x.message)) { console.error(x.message); process.exit(1); }
    console.error(`${/fetch failed/.test(x.message) ? `The app is not running at ${app}.` : x.message} Trying again in ${wait / 1000} seconds.`);
    await new Promise((r) => setTimeout(r, wait)); wait = Math.min(wait * 2, 300000);
  } finally { box.close(); }
}
