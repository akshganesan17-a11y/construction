import { beforeAll, expect, it } from "vitest";
import { addPerson, createFirm, login, logout, sessionHash } from "../lib/auth";
import { db, type Db } from "../lib/db";
import * as m from "../lib/mail";
import * as p from "../lib/push";
import * as s from "../lib/service";
let d: Db, A: s.Actor, B: s.Actor, token: string, site: number, n = 0;
const keys = { p256dh: "B" + "a".repeat(86), auth: "c".repeat(22) }, phone = { endpoint: "https://web.push.apple.com/one", keys };
const noon = new Date("2026-12-28T06:30:00Z"), sent: { to: string; note: p.Note }[] = [];
const send = async (x: p.Device, note: p.Note) => { sent.push({ to: x.endpoint, note }); return 201; };
const take = () => sent.splice(0);
const pay = (rs: string, name: string) => m.pasteMail(d, A, `Rs.${rs} is debited from your account ending 4321 towards VPA ${name.toLowerCase()}@ybl (${name}). UPI transaction reference no.: 39550000${1000 + ++n}.`);
beforeAll(async () => {
  d = await db();
  const a = await createFirm(d, { firm: "Push A", name: "Asha", email: `push-a${Date.now()}@example.com`, password: "long-password" }), b = await createFirm(d, { firm: "Push B", name: "Bala", email: `push-b${Date.now()}@example.com`, password: "long-password" });
  A = { ...a }; B = { ...b };
  token = await login(d, (await d.q("select email from app_user where id=$1", [A.id]))[0].email, "long-password");
  await s.addAccount(d, A, "HDFC 4321"); await s.addSite(d, A, "Tambaram"); site = (await s.sites(d, A))[0].id;
  await p.addDevice(d, A, sessionHash(token), phone);
});
it("accepts only real push services", async () => {
  for (const x of ["https://fcm.googleapis.com/x", "https://web.push.apple.com/x", "https://updates.push.services.mozilla.com/x"]) expect(p.isPushService(x)).toBe(true);
  for (const x of ["http://web.push.apple.com/x", "https://169.254.169.254/x", "https://push.apple.com.evil.com/x", "https://evilpush.apple.com/x", "https://a@web.push.apple.com/x", "https://web.push.apple.com:8443/x", "nope"]) expect(p.isPushService(x), x).toBe(false);
  await expect(p.addDevice(d, A, sessionHash(token), { ...phone, endpoint: "https://localhost/x" })).rejects.toThrow(/not supported/);
});
it("keeps one key pair", async () => expect(await p.publicKey(d, A)).toBe(await p.publicKey(d, B)));
it("asks about a new payment, only in the right firm", async () => {
  await pay("18000.00", "MURUGAN");
  expect(await p.paymentArrived(d, A, noon, noon, send)).toBe(1);
  const [x] = take();
  expect(x).toMatchObject({ to: phone.endpoint, note: { title: "₹18,000 paid to Murugan", body: "What was it for?", tag: "payment" } });
  expect(x.note.url).toMatch(/^\/explain\?pay=\d+$/);
  expect(await p.paymentArrived(d, B, noon, noon, send)).toBe(0);
});
it("offers the last answer for a known name", async () => {
  const [t] = await s.transactions(d, A, { status: "open" });
  await s.explain(d, A, t.id, [{ category: "labour", siteId: site, amount: 1800000 }]);
  await pay("9500.00", "MURUGAN"); await p.paymentArrived(d, A, noon, noon, send);
  expect(take()[0].note.body).toBe("Labour, Tambaram again?");
});
it("stays silent at night and for old emails", async () => {
  const night = new Date("2026-12-28T17:00:00Z");
  expect(await p.paymentArrived(d, A, night, night, send)).toBe(0);
  expect(await p.paymentArrived(d, A, new Date(+noon - 4 * 3600e3), noon, send)).toBe(0);
  expect(take()).toEqual([]);
});
it("reminds once, in the evening", async () => {
  const evening = new Date("2026-12-28T13:40:00Z"), mine = () => take().filter((x) => x.to === phone.endpoint);
  await p.remindAll(d, noon, send); expect(mine()).toEqual([]);
  await p.remindAll(d, evening, send); expect(mine()).toMatchObject([{ note: { title: "1 payment to explain", url: "/explain" } }]);
  await p.remindAll(d, evening, send); expect(mine()).toEqual([]);
});
it("forgets a phone that turned it off, and survives other failures", async () => {
  const note = { title: "t", body: "b", url: "/", tag: "x" }, count = async () => (await d.q("select 1 from push_device where user_id=$1", [A.id])).length;
  expect(await p.notify(d, A.firmId, note, undefined, async () => { throw { statusCode: 500 }; })).toBe(0); expect(await count()).toBe(1);
  expect(await p.notify(d, A.firmId, note, undefined, async () => { throw { statusCode: 410 }; })).toBe(0); expect(await count()).toBe(0);
});
it("stops when the phone signs out, and is not for supervisors", async () => {
  await p.addDevice(d, A, sessionHash(token), phone); await logout(d, token);
  expect(await p.notify(d, A.firmId, { title: "t", body: "b", url: "/", tag: "x" }, undefined, send)).toBe(0);
  await expect(p.addDevice(d, { ...A, role: "supervisor" }, "x", phone)).rejects.toThrow();
});
