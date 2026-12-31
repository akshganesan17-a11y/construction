"use client";
import { useState } from "react";
import { inviteAction } from "../../actions";
import { ButtonLink, Field } from "../../ui/basics";
import { Form } from "../../ui/form";

export function Invitation({ sites }: { sites: { id: number; name: string }[] }) {
  const [link, set] = useState("");
  async function send(f: FormData) {
    set("");
    const result = await inviteAction(f);
    if (!result?.ok) return result;
    const { phone, token } = JSON.parse(result.ok);
    const message =
      "Join Site Money as a supervisor within 24 hours. Keep this link private. " + location.origin + "/join#" + token;
    set("https://wa.me/91" + phone + "?text=" + encodeURIComponent(message));
    return { ok: "Invite ready. Confirm the recipient in WhatsApp." };
  }
  return (
    <>
      <Form keep send={send} button="Create private link">
        <Field label="Name">
          <input name="name" maxLength={80} required />
        </Field>
        <Field label="Mobile number">
          <input type="tel" name="mobile" required />
        </Field>
        <Field label="Site">
          <select required name="site">
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
      </Form>
      {link && (
        <ButtonLink href={link} variant="primary">
          Share on WhatsApp
        </ButtonLink>
      )}
    </>
  );
}
