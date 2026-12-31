import { randomBytes, createHash } from "node:crypto";
import type { Db } from "./db";
import { hashPassword, loginId } from "./auth";
import { billingOn } from "./billing";
import { type Actor, log, UserError } from "./service";
const digest = (value: string) => createHash("sha256").update(value).digest("hex");
export async function invite(d: Db, a: Actor, name: string, mobile: string, site: number) {
  if (a.role !== "owner") throw new UserError("Only the owner can invite people.");
  const phone = loginId(mobile),
    token = randomBytes(32).toString("base64url");
  name = name.trim();
  if (!/^[6-9]\d{9}$/.test(phone) || !name || name.length > 80)
    throw new UserError("Check the name and mobile number.");
  return d.tx(async (q) => {
    if (!(await q("select id from site where firm_id=$1 and id=$2 and active", [a.firmId, site])).length)
      throw new UserError("Choose an active site.");
    await q("delete from supervisor_invite where expires_at<=now()");
    await q(
      `insert into supervisor_invite(token_hash,firm_id,site_id,owner_id,phone,name) values ($1,$2,$3,$4,$5,$6)
      on conflict(firm_id,phone) do update set token_hash=excluded.token_hash,site_id=excluded.site_id,owner_id=excluded.owner_id,name=excluded.name,expires_at=excluded.expires_at`,
      [digest(token), a.firmId, site, a.id, phone, name],
    );
    await log(q, a, "Invited supervisor", name);
    return { token, phone };
  });
}
export async function revokeInvite(d: Db, a: Actor, phone: string) {
  if (a.role !== "owner") throw new UserError("Only the owner can cancel invitations.");
  await d.tx(async (q) => {
    const [row] = await q("delete from supervisor_invite where firm_id=$1 and phone=$2 returning name", [
      a.firmId,
      phone,
    ]);
    if (row) await log(q, a, "Cancelled invitation", row.name);
  });
}
export async function joinTeam(d: Db, token: string, mobile: string, password: string) {
  const invalid = new UserError("Check your number and invitation. Ask the owner for a new link if it expired.");
  if (!/^[\w-]{43}$/.test(token)) throw invalid;
  const args = [digest(token), loginId(mobile)];
  if (
    !(await d.q("select 1 from supervisor_invite where token_hash=$1 and phone=$2 and expires_at>now()", args)).length
  )
    throw invalid;
  const hash = await hashPassword(password);
  return d.tx(async (q) => {
    const [i] = await q(
      `delete from supervisor_invite i using site s,app_user u,firm f
      where i.token_hash=$1 and i.phone=$2 and i.expires_at>now()
      and s.id=i.site_id and s.active and u.id=i.owner_id and u.active and u.role='owner'
      and f.id=i.firm_id and (not $3::boolean or greatest(f.trial_until,f.paid_until)>now()) returning i.*`,
      [...args, billingOn()],
    );
    if (!i) throw invalid;
    const [person] = await q(
      `insert into app_user(firm_id,name,email,password_hash,role)
      values ($1,$2,$3,$4,'supervisor') on conflict(email) do nothing returning id`,
      [i.firm_id, i.name, i.phone, hash],
    );
    if (!person) throw new UserError("This number already has an account. Use your existing sign-in.");
    await q("insert into site_person (firm_id, user_id, site_id) values ($1,$2,$3)", [i.firm_id, person.id, i.site_id]);
    await log(
      q,
      { id: Number(person.id), firmId: Number(i.firm_id), role: "supervisor" },
      "Accepted invitation",
      i.name,
    );
    return Number(person.id);
  });
}
