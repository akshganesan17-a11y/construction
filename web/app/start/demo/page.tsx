import { Demo } from "./demo";
import { Brand } from "../../ui/icons";
import { ButtonLink, Actions } from "../../ui/basics";

export default function Walkthrough() {
  const contact = process.env.SALES_WHATSAPP;
  return (
    <main className="narrow standalone">
      <Brand />
      <Demo />
      <Actions>
        {contact && /^\d{10,15}$/.test(contact) && (
          <ButtonLink
            href={
              "https://wa.me/" +
              contact +
              "?text=" +
              encodeURIComponent("I tried Site Money. Can we set up a pilot with my sites?")
            }
          >
            Discuss a pilot
          </ButtonLink>
        )}
        <ButtonLink href="/signup">
          {process.env.PUBLIC_SIGNUP === "true" ? "Start with your own sites" : "Use an invite code"}
        </ButtonLink>
        <ButtonLink href="/start" variant="text">
          See pricing
        </ButtonLink>
      </Actions>
    </main>
  );
}
