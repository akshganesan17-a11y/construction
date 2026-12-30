import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { Db } from "./db";
import { UserError, type Actor } from "./service";

const kdf = promisify(scrypt) as (p: string, s: Buffer, n: number) => Promise<Buffer>;
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
export const SESSION_DAYS = 30;
export type Session = Actor & { name: string; firm: string };

export async function hashPassword(p: string) {
  if (p.length < 10) throw new UserError("Use a password of at least 10 characters.");
  if (p.length > 200) throw new UserError("That password is too long.");
  const salt = randomBytes(16);
  return salt.toString("hex") + ":" + (await kdf(p, salt, 32)).toString("hex");
}
async function verify(p: string, stored: string) {
  const [salt, hash] = stored.split(":");
  return timingSafeEqual(await kdf(p, Buffer.from(salt, "hex"), 32), Buffer.from(hash, "hex"));
}
const DUMMY = "00".repeat(16) + ":" + "00".repeat(32);
/** People sign in with an email address or an Indian mobile number. */
export const loginId = (e: string) => {
  const v = e.trim().toLowerCase(), phone = v.replace(/[\s()-]/g, "").replace(/^(\+91|0091|91(?=\d{10}$)|0)/, "");
  return /^[6-9]\d{9}$/.test(phone) ? phone : v.slice(0, 200);
};
const mail = (e: string) => {
  const v = loginId(e);
  if (!/^[6-9]\d{9}$/.test(v) && !/^\S+@\S+\.\S+$/.test(v)) throw new UserError("Enter a valid email or 10-digit mobile number.");
  return v;
};

export async function createFirm(d: Db, i: { firm: string; name: string; email: string; password: string }) {
  if (!i.firm.trim() || !i.name.trim()) throw new UserError("Enter your name and firm name.");
  const email = mail(i.email), hash = await hashPassword(i.password);
  return d.tx(async (q) => {
    const [f] = await q("insert into firm (name) values ($1) returning id", [i.firm.trim().slice(0, 80)]);
    const u = await q("insert into app_user (firm_id, name, email, password_hash, role) values ($1,$2,$3,$4,'owner') on conflict (email) do nothing returning id", [f.id, i.name.trim().slice(0, 80), email, hash]);
    if (!u.length) throw new UserError("That email or mobile number is already in use.");
    return { id: Number(u[0].id), firmId: Number(f.id), role: "owner" } as Actor;
  });
}
export async function addPerson(d: Db, a: Actor, role: string, name: string, login: string, password: string) {
  if (a.role !== "owner") throw new UserError("Only the owner can add people.");
  if (role !== "accountant" && role !== "supervisor" && role !== "auditor") throw new UserError("Choose what they may do.");
  if (!name.trim()) throw new UserError("Enter a name.");
  const r = await d.q("insert into app_user (firm_id, name, email, password_hash, role) values ($1,$2,$3,$4,$5) on conflict (email) do nothing returning id", [a.firmId, name.trim().slice(0, 80), mail(login), await hashPassword(password), role]);
  if (!r.length) throw new UserError("That email or mobile number is already in use.");
  await d.q("insert into audit_log (firm_id, user_id, action, detail) values ($1,$2,$3,$4)", [a.firmId, a.id, `Added ${role}`, name.trim()]);
  return Number(r[0].id);
}
/** The owner sets a new password for someone who forgot theirs. */
export async function resetFor(d: Db, a: Actor, id: number, password: string) {
  if (a.role !== "owner") throw new UserError("Only the owner can do this.");
  const [u] = await d.q("update app_user set password_hash=$3 where firm_id=$1 and id=$2 and role<>'owner' returning name, email", [a.firmId, id, await hashPassword(password)]);
  if (!u) throw new UserError("Person not found.");
  await d.q("delete from session where user_id=$1", [id]);
  await d.q("delete from login_attempt where email=$1", [u.email]);
  await d.q("insert into audit_log (firm_id, user_id, action, detail) values ($1,$2,'Set a new password for',$3)", [a.firmId, a.id, u.name]);
}
export async function changePassword(d: Db, a: Actor, old: string, next: string, keepToken: string) {
  await limit(d, `change:${a.id}`);
  const [u] = await d.q("select password_hash from app_user where id=$1", [a.id]);
  if (!(await verify(old.slice(0, 200), u.password_hash))) throw new UserError("Your current password is not right.");
  await d.q("update app_user set password_hash=$2 where id=$1", [a.id, await hashPassword(next)]);
  await d.q("delete from session where user_id=$1 and token_hash<>$2", [a.id, sha(keepToken)]);
}
/** A one-time code the owner keeps safe. It replaces reset emails, which need a paid sender. */
export async function newRecoveryCode(d: Db, a: Actor) {
  if (a.role !== "owner") throw new UserError("Only the owner needs a recovery code.");
  const code = randomBytes(10).toString("hex").toUpperCase().match(/.{5}/g)!.join("-");
  await d.q("update app_user set recovery_hash=$2 where id=$1", [a.id, sha(code.replace(/-/g, ""))]);
  await d.q("insert into audit_log (firm_id, user_id, action) values ($1,$2,'Created a recovery code')", [a.firmId, a.id]);
  return code;
}
export async function recover(d: Db, login: string, code: string, password: string) {
  const id = loginId(login);
  await limit(d, `recover:${id}`);
  const hash = await hashPassword(password);
  const [u] = await d.q("update app_user set password_hash=$3, recovery_hash=null where email=$1 and active and recovery_hash=$2 returning id", [id, sha(code.toUpperCase().replace(/[^0-9A-F]/g, "")), hash]);
  if (!u) throw new UserError("That code does not match.");
  await d.q("delete from session where user_id=$1", [u.id]);
  await d.q("delete from login_attempt where email=$1", [id]);
}
async function limit(d: Db, key: string) {
  await d.q("delete from login_attempt where at < now() - interval '15 minutes'");
  // Record first, so parallel guesses are counted too.
  await d.q("insert into login_attempt (email) values ($1)", [key]);
  const [{ n }] = await d.q("select count(*)::int as n from login_attempt where email=$1", [key]);
  if (n > 8) throw new UserError("Too many attempts. Try again in 15 minutes.");
}
export async function setUserActive(d: Db, a: Actor, id: number, active: boolean) {
  if (a.role !== "owner") throw new UserError("Only the owner can change access.");
  const r = await d.q("update app_user set active=$3 where firm_id=$1 and id=$2 and role<>'owner' returning name", [a.firmId, id, active]);
  if (!r.length) return;
  if (!active) await d.q("delete from session where user_id=$1", [id]);
  await d.q("insert into audit_log (firm_id, user_id, action, detail) values ($1,$2,$3,$4)", [a.firmId, a.id, active ? "Restored access" : "Removed access", r[0].name]);
}

export async function login(d: Db, email: string, password: string): Promise<string> {
  const e = loginId(email);
  await limit(d, e);
  const [u] = await d.q("select id, password_hash from app_user where email=$1 and active", [e]);
  const ok = await verify(password.slice(0, 200), u?.password_hash ?? DUMMY);
  if (!u || !ok) throw new UserError("Wrong sign-in or password.");
  await d.q("delete from login_attempt where email=$1", [e]);
  const token = randomBytes(32).toString("base64url");
  await d.q("delete from session where expires_at < now()");
  await d.q("insert into session (token_hash, user_id, expires_at) values ($1,$2, now() + make_interval(days => $3))", [sha(token), u.id, SESSION_DAYS]);
  return token;
}
export async function sessionUser(d: Db, token: string | undefined): Promise<Session | null> {
  if (!token) return null;
  const [u] = await d.q("select u.id, u.firm_id, u.role, u.name, f.name as firm from session s join app_user u on u.id=s.user_id join firm f on f.id=u.firm_id where s.token_hash=$1 and s.expires_at>now() and u.active", [sha(token)]);
  return u ? { id: Number(u.id), firmId: Number(u.firm_id), role: u.role, name: u.name, firm: u.firm } : null;
}
export const sessionHash = (token: string) => sha(token);
export const logout = (d: Db, token: string) => d.q("delete from session where token_hash=$1", [sha(token)]);
