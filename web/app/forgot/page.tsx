import Link from "next/link";
import { Form } from "../form";
import { forgotAction } from "../actions";
export default function Forgot() {
  return <main className="door"><p className="brand">Site Money</p><h1>Forgot password</h1><p>Supervisors and accountants: ask the owner to set a new password for you.</p><p>Owners: use your recovery code.</p>
    <Form action={forgotAction} button="Change password"><label>Email or mobile number<input name="email" autoCapitalize="none" required /></label><label>Recovery code<input name="code" autoComplete="off" required /></label><label>New password<input name="password" type="password" autoComplete="new-password" minLength={10} required /></label></Form>
    <p><Link href="/login">Back to sign in</Link></p></main>;
}
