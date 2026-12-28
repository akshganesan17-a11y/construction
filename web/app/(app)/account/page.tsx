import { requireUser } from "@/lib/session";
import { changePasswordAction, logoutAction, recoveryCodeAction } from "../../actions";
import { Actions, Button, Field, PageHead, Rows } from "../../ui/basics";
import { Form } from "../../ui/form";
import { SheetRow } from "../../ui/sheet";
export default async function Account() {
  const u = await requireUser();
  return <div className="narrow"><PageHead title={u.name}>{u.firm}</PageHead><Rows>
    <SheetRow row={{ title: "Change password", meta: "Signs out your other devices" }} title="Change password"><Form action={changePasswordAction} button="Change password"><Field label="Current password"><input name="old" type="password" autoComplete="current-password" required /></Field><Field label="New password" hint="At least 10 characters"><input name="password" type="password" autoComplete="new-password" minLength={10} required /></Field></Form></SheetRow>
    {u.role === "owner" && <SheetRow row={{ title: "Recovery code", meta: "The only way back in if you forget your password" }} title="Recovery code" sub="Keep it on paper. A new code replaces the old one."><Form keep action={recoveryCodeAction} button="Create recovery code" busy="Creating…" /></SheetRow>}</Rows>
    {u.role !== "owner" && <p className="quiet">If you forget your password, the owner can set a new one in Setup.</p>}
    <form action={logoutAction}><Actions><Button type="submit" icon="out">Sign out</Button></Actions></form></div>;
}
