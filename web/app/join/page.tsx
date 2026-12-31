"use client";
import { useEffect, useState } from "react";
import { Door } from "../door";
import { Field, PageHead, ButtonLink } from "../ui/basics";
import { Form } from "../ui/form";
import { joinAction } from "../actions";
export default function Join() {
  const [token, set] = useState("");
  useEffect(() => {
    set(location.hash.slice(1));
  }, []);
  return (
    <Door>
      <PageHead title="Join as supervisor">
        Use the number that received the invitation. Sign in after saving your password.
      </PageHead>
      {token ? (
        <Form action={joinAction} button="Create account">
          <input type="hidden" name="token" value={token} />
          <Field label="Mobile number">
            <input required type="tel" name="mobile" autoComplete="tel" />
          </Field>
          <Field label="New password" hint="At least 10 characters">
            <input type="password" name="password" autoComplete="new-password" minLength={10} required />
          </Field>
        </Form>
      ) : (
        <p>Open the complete invitation link from the owner.</p>
      )}
      <ButtonLink variant="text" href="/login">
        Sign in
      </ButtonLink>
    </Door>
  );
}
