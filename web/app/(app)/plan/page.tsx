import { requireUser } from "@/lib/session";
import { db } from "@/lib/db";
import { annual, monthly, configured, billingOn, membership } from "@/lib/billing";
import { inr } from "@/lib/money";
import { checkoutAction } from "../../actions";
import { Actions, ButtonLink, Field, Notice, PageHead, Section, Rows, Row, Facts } from "../../ui/basics";
import { Form } from "../../ui/form";
export default async function Plan() {
  const u = await requireUser(),
    d = await db();
  if (u.role !== "owner") return <PageHead title="Firm plan">Ask your firm owner about access.</PageHead>;
  const state = await membership(d, u.firmId);
  const history = await d.q(
    "select payment_id,amount,months,to_char(paid_at at time zone 'Asia/Kolkata','DD Mon YYYY') as paid from checkout where firm_id=$1 and paid_at is not null order by paid_at desc",
    [u.firmId],
  );
  return (
    <div className="narrow">
      <PageHead title="Firm plan">{u.firm} · All sites and team members included.</PageHead>
      <Facts
        items={[
          [
            "Access",
            !billingOn() ? "Unmetered" : !state.active ? "Read only" : state.purchased ? "Paid" : "Free trial",
          ],
          billingOn() && ["Access until (IST)", state.until],
        ]}
      />
      {!state.active && billingOn() && (
        <Notice tone="warning">Renew to record new entries. Your records and exports remain available.</Notice>
      )}
      <Section title="Professional">
        <p>One payment at a time. Extra months start after your current access ends. No automatic renewal.</p>
        {configured() ? (
          <Form action={checkoutAction} button="Continue to Razorpay" busy="Preparing checkout…">
            <Field label="Access period">
              <select name="months">
                <option value="1">One month · {inr(monthly)}</option>
                <option value="12">One year · {inr(annual)} · Save two months</option>
              </select>
            </Field>
          </Form>
        ) : (
          <Notice tone="info">Online payments are off. No charge will be made.</Notice>
        )}
      </Section>
      <Actions>
        <ButtonLink href="/plan" away>
          Refresh payment status
        </ButtonLink>
        <ButtonLink href="/report">View reports</ButtonLink>
      </Actions>
      {!!history.length && (
        <Section title="Payments">
          <Rows>
            {history.map((x) => (
              <Row key={x.payment_id} title={x.paid} meta={x.payment_id} end={inr(Number(x.amount))} />
            ))}
          </Rows>
        </Section>
      )}
    </div>
  );
}
