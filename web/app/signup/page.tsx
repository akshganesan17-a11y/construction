import { Door } from "../door";
import { ButtonLink, Field, PageHead } from "../ui/basics";
import { Form } from "../ui/form";
import { signupAction } from "../actions";
export default function Signup() {
  return <Door><PageHead title="Set up your firm">It takes about a minute.</PageHead><Form action={signupAction} button="Create firm" busy="Creating your firm…">
    {process.env.PUBLIC_SIGNUP!=="true" && <Field label="Invite code"><input name="code" autoComplete="off" required /></Field>}<Field label="Firm name"><input name="firm" autoComplete="organization" required /></Field><Field label="Your name"><input name="name" autoComplete="name" required /></Field>
    <Field label="Email or mobile number"><input name="email" autoComplete="username" autoCapitalize="none" required /></Field><Field label="Password" hint="At least 10 characters"><input name="password" type="password" autoComplete="new-password" minLength={10} required /></Field></Form>
    <nav aria-label="Other ways in"><ButtonLink variant="text" href="/login">Sign in instead</ButtonLink></nav></Door>;
}
