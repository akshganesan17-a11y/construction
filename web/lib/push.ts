import * as webpush from "web-push";
import type { Db } from "./db";
import { office, transactions, UserError, type Actor } from "./service";
import { category } from "./categories";
import { inr } from "./money";

/** What the phone shows. `tag`: a newer one replaces the older one instead of piling up. */
export type Note = { title: string; body: string; url: string; tag: string };
export type Device = { endpoint: string; keys: { p256dh: string; auth: string } };
type Send = (device: Device, note: Note) => Promise<number>;

/** Only the push services of real browsers. Without this, the server could be told to call any address. */
export const isPushService = (url: string) => {
  try { const u = new URL(url), h = u.hostname; return u.protocol === "https:" && !u.port && !u.username && (h === "fcm.googleapis.com" || [".push.apple.com", ".push.services.mozilla.com", ".notify.windows.com"].some((x) => h.endsWith(x))); } catch { return false; }
};
/** Made once on first use and kept in the database, so there is nothing to set up. */
async function keys(d: Db) {
  const read = async () => (await d.q("select public_key, private_key from push_key"))[0];
  let k = await read();
  if (!k) { const n = webpush.generateVAPIDKeys(); await d.q("insert into push_key values (1,$1,$2) on conflict do nothing", [n.publicKey, n.privateKey]); k = await read(); }
  return { publicKey: k.public_key as string, privateKey: k.private_key as string };
}
export const publicKey = async (d: Db, a: Actor) => (office(a), (await keys(d)).publicKey);

/** Tied to the sign-in: signing out, or changing the password elsewhere, also stops notifications on that phone. */
export async function addDevice(d: Db, a: Actor, sessionHash: string, x: Device) {
  office(a);
  if (!isPushService(x.endpoint) || x.endpoint.length > 1000 || !/^[\w-]{80,100}=*$/.test(x.keys.p256dh) || !/^[\w-]{20,30}=*$/.test(x.keys.auth)) throw new UserError("Notifications are not supported in this browser.");
  await d.q(`insert into push_device (endpoint, session_hash, user_id, p256dh, auth) values ($1,$2,$3,$4,$5)
    on conflict (endpoint) do update set session_hash=$2, user_id=$3, p256dh=$4, auth=$5`, [x.endpoint, sessionHash, a.id, x.keys.p256dh, x.keys.auth]);
  await d.q("delete from push_device where user_id=$1 and endpoint not in (select endpoint from push_device where user_id=$1 order by created_at desc limit 10)", [a.id]);
}
export const removeDevice = (d: Db, a: Actor, endpoint: string) => d.q("delete from push_device where user_id=$1 and endpoint=$2", [a.id, endpoint]);

const real = async (d: Db): Promise<Send> => {
  const vapidDetails = { ...(await keys(d)), subject: `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL || "site-money.example"}` };
  return async (x, n) => (await webpush.sendNotification(x, JSON.stringify(n), { vapidDetails, TTL: 6 * 3600, urgency: "high", topic: n.tag, timeout: 8000 })).statusCode;
};
/** Sends to every signed-in office phone of the firm, or to one device. Never throws: a payment is saved whether or not a phone hears about it. */
export async function notify(d: Db, firmId: number, note: Note, only?: string, send?: Send): Promise<number> {
  const list = await d.q(`select p.endpoint, p.p256dh, p.auth from push_device p join session s on s.token_hash=p.session_hash and s.expires_at>now()
    join app_user u on u.id=p.user_id where u.firm_id=$1 and u.active and u.role in ('owner','accountant') and ($2::text is null or p.endpoint=$2)`, [firmId, only ?? null]);
  if (!list.length) return 0;
  const go = send ?? (await real(d));
  const sent = await Promise.all(list.map(async (x) => {
    try { await go({ endpoint: x.endpoint, keys: { p256dh: x.p256dh, auth: x.auth } }, note); return 1; }
    catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await d.q("delete from push_device where endpoint=$1", [x.endpoint]); // the phone turned it off
      else console.error("Notification failed:", code ?? (e as Error).message);
      return 0;
    }
  }));
  return sent.reduce<number>((t, n) => t + n, 0);
}

const india = (at: Date) => new Date(+at + 19800000);
/** 10 at night to 7 in the morning. What arrives then is part of the evening reminder. */
export const quiet = (at: Date) => { const h = india(at).getUTCHours(); return h >= 22 || h < 7; };
const name = (s: string) => (s === "Unknown" ? "" : s.length > 3 && s === s.toUpperCase() ? s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()) : s).slice(0, 40);

/** A payment just came in by email. Older emails, read when a mailbox is first connected, stay silent. */
export async function paymentArrived(d: Db, a: Actor, mailAt: Date, now = new Date(), send?: Send) {
  if (quiet(now) || +now - +mailAt > 3 * 3600e3) return 0;
  const [m] = await d.q("select t.id from mail_in m join bank_txn t on t.id=m.txn_id where m.firm_id=$1 and m.status='added' and t.status='open' order by m.id desc limit 1", [a.firmId]);
  const open = await transactions(d, a, { status: "open", limit: 200 }), t = open.find((x) => x.id === Number(m?.id));
  if (!t) return 0;
  const who = name(t.party), s = t.suggestion, more = open.length - 1;
  const ask = t.twin ? "The same amount went to them this week. Paid twice?" : s ? `${[category(s.category)!.label, s.payee, s.item, s.site, s.person].filter(Boolean).join(", ")} again?` : t.amount < 0 ? "What was it for?" : "What is this money?";
  return notify(d, a.firmId, { title: t.amount < 0 ? `${inr(-t.amount)} paid${who && ` to ${who}`}` : `${inr(t.amount)} received${who && ` from ${who}`}`, body: ask + (more ? ` ${more} more to explain.` : ""), url: `/explain?pay=${t.id}`, tag: "payment" }, undefined, send);
}
/** Once a day, in the evening only, so calling it again does nothing. */
export async function remindAll(d: Db, now = new Date(), send?: Send) {
  const at = india(now), hour = at.getUTCHours();
  if (hour < 18 || hour >= 21) return 0;
  const firms = await d.q(`update firm f set reminded_on=$1 where (reminded_on is null or reminded_on<$1)
    and exists (select 1 from push_device p join app_user u on u.id=p.user_id where u.firm_id=f.id) returning id`, [at.toISOString().slice(0, 10)]);
  let n = 0;
  for (const f of firms) {
    const [c] = await d.q("select (select count(*)::int from bank_txn where firm_id=$1 and status='open') as pay, (select count(*)::int from cash_entry where firm_id=$1 and status='pending') as cash", [f.id]);
    const parts = [c.pay && `${c.pay} ${c.pay === 1 ? "payment" : "payments"} to explain`, c.cash && `${c.cash} cash ${c.cash === 1 ? "entry" : "entries"} to check`].filter(Boolean);
    if (parts.length) n += await notify(d, Number(f.id), { title: parts.join(", "), body: "It takes a minute while you still remember.", url: c.pay ? "/explain" : "/cash", tag: "reminder" }, undefined, send);
  }
  return n;
}
