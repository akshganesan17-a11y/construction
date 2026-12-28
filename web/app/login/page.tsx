import Link from "next/link";
import { Form } from "../form";
import { loginAction } from "../actions";
export default function Login() {
  return <main className="door"><p className="brand">Site Money</p><h1>Sign in</h1>
    <Form action={loginAction} button="Sign in">
      <label>Email<input name="email" type="email" autoComplete="email" required /></label>
      <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
    </Form><p><Link href="/signup">I have an invite code</Link></p></main>;
}
