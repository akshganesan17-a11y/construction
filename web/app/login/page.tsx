import { Door } from "../door";
import { ButtonLink, Field, PageHead } from "../ui/basics";
import { Form } from "../ui/form";
import { loginAction } from "../actions";
export default function Login() {
  return <Door><PageHead title="Sign in">See where every rupee went.</PageHead><Form action={loginAction} button="Sign in" busy="Signing in…">
    <Field label="Email or mobile number"><input name="email" autoComplete="username" autoCapitalize="none" required /></Field><Field label="Password"><input name="password" type="password" autoComplete="current-password" required /></Field></Form>
    <nav aria-label="Other ways in"><ButtonLink variant="text" href="/forgot">Forgot password</ButtonLink><ButtonLink variant="text" href="/signup">{process.env.PUBLIC_SIGNUP==="true"?"Create a firm":"I have an invite code"}</ButtonLink><ButtonLink variant="text" href="/start">Plans and demo</ButtonLink></nav></Door>;
}
