import { Door } from "../door";
import { ButtonLink, Field, Notice, PageHead } from "../ui/basics";
import { Form } from "../ui/form";
import { forgotAction } from "../actions";
export default function Forgot() {
  return <Door><PageHead title="Forgot password">Owners can use their recovery code.</PageHead><Form keep action={forgotAction} button="Change password">
    <Notice tone="info">Supervisors and accountants: ask the owner to set a new password for you.</Notice><Field label="Email or mobile number"><input name="email" autoComplete="username" autoCapitalize="none" required /></Field><Field label="Recovery code"><input name="code" autoComplete="off" required /></Field><Field label="New password" hint="At least 10 characters"><input name="password" type="password" autoComplete="new-password" minLength={10} required /></Field></Form>
    <nav aria-label="Other ways in"><ButtonLink variant="text" href="/login">Back to sign in</ButtonLink></nav></Door>;
}
