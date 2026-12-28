"use client";
import { useState } from "react";
import { COSTS } from "@/lib/categories";
import { billAction } from "../../actions";
import { Field } from "../../ui/basics";
import { FileField, Form } from "../../ui/form";
export function AddBill({ sites, today }: { sites: { id: number; name: string }[]; today: string }) {
  const [kind, setKind] = useState("payable"), pay = kind === "payable";
  return <><div className="tabs" role="group" aria-label="Kind of bill">{[["payable", "I have to pay"], ["receivable", "Client owes me"]].map(([k, l]) => <button type="button" key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>{l}</button>)}</div>
    <Form send={billAction} button="Add bill" done="Bill added"><input type="hidden" name="kind" value={kind} /><Field label={pay ? "Who do you owe?" : "Client"}><input name="party" required /></Field><Field label="Amount ₹, including GST"><input name="amount" inputMode="decimal" required /></Field>
      <Field label="Site"><select name="site" required>{sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>{pay && <Field label="For"><select name="category" defaultValue="material">{COSTS.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</select></Field>}
      <div className="grid"><Field label="Bill date"><input type="date" name="date" defaultValue={today} max={today} required /></Field><Field label="Due date"><input type="date" name="due" /></Field></div><Field label="Bill number (optional)"><input name="billNo" maxLength={40} /></Field><FileField name="photo" label="Add bill photo" accept="image/*" camera /></Form></>;
}
