"use client";
import { useState } from "react";
import { inr, parsePaise } from "@/lib/money";
import { notes } from "@/lib/notes";
import { payWagesAction } from "../../actions";
import { Facts, Field } from "../../ui/basics";
import { Form } from "../../ui/form";
/** One envelope per person. The amounts can be changed, and the notes to bring from the bank follow. */
export function Pay({ people }: { people: { id: number; name: string; left: number; days: string }[] }) {
  const [v, setV] = useState<Record<number, string>>(Object.fromEntries(people.map((p) => [p.id, p.left > 0 ? String(p.left / 100) : ""])));
  const amounts = people.map((p) => parsePaise(v[p.id]) ?? 0).filter((x) => x > 0), n = notes(amounts), total = amounts.reduce((t, x) => t + x, 0);
  return <Form send={payWagesAction} button={amounts.length ? `Mark ${inr(total)} as paid in cash` : "Mark as paid in cash"}>
    {people.map((p) => <Field key={p.id} label={`${p.name} ₹`} hint={[p.days, p.left < 0 && `has ${inr(-p.left)} as advance`, p.left > 0 && (parsePaise(v[p.id]) ?? 0) > p.left && `${inr(parsePaise(v[p.id])! - p.left)} more than earned, kept as advance`].filter(Boolean).join(", ")}><input name={`pay-${p.id}`} inputMode="decimal" value={v[p.id]} onChange={(e) => setV({ ...v, [p.id]: e.target.value })} /></Field>)}
    {total > 0 && <Facts items={[...n.notes.map((x) => [`₹${x.note} × ${x.count}`, inr(x.note * x.count * 100)] as [string, string]), n.coins > 0 && ["Coins", inr(n.coins)], ["Cash to bring", inr(total), "total"]]} />}
    <p className="quiet">Leave empty anyone you are not paying now. If you pay someone by UPI, leave them empty too: that payment comes from your bank.</p></Form>;
}
