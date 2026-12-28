import Link from "next/link";
import { Form } from "../form";
import { signupAction } from "../actions";
export default function Signup() {
  return <main className="door"><p className="brand">Site Money</p><h1>Set up your firm</h1>
    <Form action={signupAction} button="Create firm">
      <label>Invite code<input name="code" autoComplete="off" required /></label>
      <label>Firm name<input name="firm" required /></label>
      <label>Your name<input name="name" autoComplete="name" required /></label>
      <label>Email or mobile number<input name="email" autoComplete="username" autoCapitalize="none" required /></label>
      <label>Password<input name="password" type="password" autoComplete="new-password" minLength={10} required /><small>At least 10 characters</small></label>
    </Form><p><Link href="/login">Sign in instead</Link></p></main>;
}
