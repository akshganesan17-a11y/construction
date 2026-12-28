import { requireUser } from "@/lib/session";
import { changePasswordAction, recoveryCodeAction } from "../../actions";
import { Form } from "../../form";
export default async function Account() {
  const u = await requireUser();
  return <><h1>{u.name}</h1><div className="cols"><section className="card"><h2>Change password</h2><Form action={changePasswordAction} button="Change password"><label>Current password<input name="old" type="password" autoComplete="current-password" required /></label><label>New password<input name="password" type="password" autoComplete="new-password" minLength={10} required /></label></Form></section>
    {u.role === "owner" ? <section className="card"><h2>Recovery code</h2><p>If you forget your password, this code is the only way back in. Keep it on paper. A new code replaces the old one.</p><Form action={recoveryCodeAction} button="Create recovery code" /></section> : <p className="meta">If you forget your password, the owner can set a new one in Setup.</p>}</div></>;
}
