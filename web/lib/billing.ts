import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import type { Db } from "./db";
import { type Actor, UserError } from "./service";

export const monthly = 199900,
  annual = 10 * monthly;
export const billingOn = () => process.env.BILLING_ENABLED === "true";
export const configured = () =>
  !!(
    billingOn() &&
    process.env.RAZORPAY_KEY_ID &&
    process.env.RAZORPAY_KEY_SECRET &&
    process.env.RAZORPAY_WEBHOOK_SECRET
  );
export async function membership(d: Db, firm: number) {
  const [r] = await d.q(
    `select paid_until is not null as purchased,
    greatest(trial_until,paid_until)>now() as active,
    to_char(greatest(trial_until,paid_until) at time zone 'Asia/Kolkata','DD Mon YYYY, HH24:MI') as until
    from firm where id=$1`,
    [firm],
  );
  if (!r) throw new UserError("Firm not found.");
  return { active: !!r.active, purchased: !!r.purchased, until: String(r.until) };
}
export async function canWrite(d: Db, firm: number) {
  return !billingOn() || (await membership(d, firm)).active;
}
/** One outstanding hosted link per term. Repeated clicks reuse it until expiry. */
export async function checkout(d: Db, a: Actor, months: number) {
  if (a.role !== "owner" || ![1, 12].includes(months) || !configured())
    throw new UserError("Checkout is unavailable. Contact the owner or support.");
  const amount = months === 1 ? monthly : annual;
  const ref = randomUUID(),
    expiry = Math.floor(Date.now() / 1000) + 3600;
  const existing = await d.tx(async (q) => {
    await q("select id from firm where id=$1 for update", [a.firmId]);
    const [prior] = await q(
      "select url from checkout where firm_id=$1 and months=$2 and amount=$3 and paid_at is null and expires>now() order by expires desc limit 1",
      [a.firmId, months, amount],
    );
    if (prior) {
      if (!prior.url) throw new UserError("Checkout is being prepared. Try again shortly.");
      return String(prior.url);
    }
    await q("insert into checkout(ref,firm_id,amount,months,expires) values($1,$2,$3,$4,to_timestamp($5))", [
      ref,
      a.firmId,
      amount,
      months,
      expiry,
    ]);
    return null;
  });
  if (existing) return existing;
  try {
    const token = Buffer.from(process.env.RAZORPAY_KEY_ID + ":" + process.env.RAZORPAY_KEY_SECRET).toString("base64");
    const res = await fetch("https://api.razorpay.com/v1/payment_links/", {
      method: "POST",
      headers: { Authorization: "Basic " + token, "Content-Type": "application/json" },
      body: JSON.stringify({
        reference_id: ref,
        amount,
        currency: "INR",
        description: "Site Money access for " + months + " month(s)",
        accept_partial: false,
        expire_by: expiry,
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error();
    const link = await res.json();
    if (
      !link.id ||
      link.reference_id !== ref ||
      link.amount !== amount ||
      link.currency !== "INR" ||
      new URL(link.short_url).protocol !== "https:"
    )
      throw new Error();
    await d.q("update checkout set link_id=$1,url=$2 where ref=$3", [link.id, link.short_url, ref]);
    return String(link.short_url);
  } catch {
    await d.q("delete from checkout where ref=$1 and link_id is null", [ref]);
    throw new UserError("Could not create a payment link. Try again or contact support.");
  }
}
/** Only a captured, fully paid provider event can extend access. A browser return grants nothing. */
export async function confirmPayment(d: Db, raw: string, signature: string, secret: string) {
  if (
    !secret ||
    !/^[a-f0-9]{64}$/i.test(signature) ||
    !timingSafeEqual(createHmac("sha256", secret).update(raw).digest(), Buffer.from(signature, "hex"))
  )
    return false;
  let event;
  try {
    event = JSON.parse(raw);
  } catch {
    return false;
  }
  if (event?.event !== "payment_link.paid") return true;
  const l = event.payload?.payment_link?.entity,
    p = event.payload?.payment?.entity;
  if (
    !l?.reference_id ||
    !l.id ||
    !p?.id ||
    !p.captured ||
    p.status !== "captured" ||
    p.amount_refunded !== 0 ||
    p.currency !== "INR" ||
    l.currency !== "INR" ||
    l.status !== "paid" ||
    l.amount_paid !== l.amount ||
    p.amount !== l.amount
  )
    return false;
  return d.tx(async (q) => {
    const [order] = await q("select * from checkout where ref=$1 and link_id=$2 for update", [l.reference_id, l.id]);
    if (!order || Number(order.amount) !== l.amount) return false;
    if (order.paid_at) return order.payment_id === p.id;
    await q("update checkout set paid_at=now(),payment_id=$2 where ref=$1", [order.ref, p.id]);
    await q(
      "update firm set paid_until=greatest(now(),trial_until,paid_until)+make_interval(months => $2::int) where id=$1",
      [order.firm_id, order.months],
    );
    return true;
  });
}
