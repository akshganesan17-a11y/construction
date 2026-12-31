import { Door } from "../door";
import { Actions, ButtonLink, Facts, PageHead, Section } from "../ui/basics";
import { annual, monthly, billingOn } from "@/lib/billing";
import { inr } from "@/lib/money";
export default async function Start() {
  const contact = process.env.SALES_WHATSAPP;
  return (
    <Door>
      <PageHead title="Where did this week’s money go?">
        Bring your bank statement and site cash together. See unassigned payments, outstanding bills and the balance
        each supervisor should hold.
      </PageHead>
      <Section title="One plan for your whole firm">
        <Facts
          items={[
            ["Monthly", inr(monthly)],
            ["Annual · save two months", inr(annual)],
          ]}
        />
        <p>
          {billingOn() ? "Try it for 14 days without a card. " : ""}Invite your supervisors and accountant at no extra
          cost.
        </p>
      </Section>
      <Actions>
        <ButtonLink variant="primary" href="/start/demo">
          Try a sample week
        </ButtonLink>
        {contact && /^\d{10,15}$/.test(contact) && (
          <ButtonLink
            href={
              "https://wa.me/" + contact + "?text=" + encodeURIComponent("I'd like to try Site Money for my sites.")
            }
          >
            Request a demo
          </ButtonLink>
        )}
        <ButtonLink href="/signup">
          {process.env.PUBLIC_SIGNUP === "true" ? "Create a firm" : "Use an invite code"}
        </ButtonLink>
        <ButtonLink href="/login" variant="text">
          Sign in
        </ButtonLink>
      </Actions>
    </Door>
  );
}
