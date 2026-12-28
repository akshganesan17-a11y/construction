import Link from "next/link";
import { Door } from "../door";
import { Form } from "../form";
import { loginAction } from "../actions";
export default function Login() {
  return <Door><h1>Sign in</h1><p className="lead">See where every rupee went.</p>
    <Form action={loginAction} button="Sign in">
      <label>Email or mobile number<input name="email" autoComplete="username" autoCapitalize="none" required /></label>
      <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
    </Form><p><Link href="/forgot">Forgot password</Link></p><p><Link href="/signup">I have an invite code</Link></p></Door>;
}
