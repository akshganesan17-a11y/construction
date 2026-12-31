"use client";
import {Label} from "../../ui/locale";
import { catalogue,includedTax } from "@/lib/catalogue";
import {parsePaise} from "@/lib/money";
import { UNITS, DETAILS } from "@/lib/categories";
import { useRef, useState, useTransition } from "react";
import { COSTS } from "@/lib/categories";
import { billAction, scanAction } from "../../actions";
import { shrink } from "../../client";
import { Button, Field, Notice } from "../../ui/basics";
import { FileField, Form, safely } from "../../ui/form";
export function AddBill({ sites, today, scan }: { sites: { id: number; name: string }[]; today: string; scan: boolean }) {
  const [category,setCategory]=useState("material");
  const [kind, setKind] = useState("payable"), pay = kind === "payable";
  const [reading, read] = useTransition(), [said, setSaid] = useState<{ tone: "warning" | "error"; text: string } | null>(null), hidden = useRef<HTMLInputElement>(null), latest = useRef<File | null>(null);
  /** Fills only what is still empty, so nothing typed is lost. */
  const fill = (photo: File | null) => {
    latest.current = photo; setSaid(null);
    if (photo && scan && pay) read(async () => {
      const f = new FormData();
      try { f.set("photo", await shrink(photo), "bill.jpg"); } catch (e) { return setSaid({ tone: "error", text: (e as Error).message }); }
      const r = await safely(() => scanAction(f)), form = hidden.current?.form;
      if (latest.current !== photo || !form) return; // another photo was chosen meanwhile
      if ("error" in r) return setSaid({ tone: "error", text: r.error });
      const put = (name: string, v: string, empty = "") => { const el = form.elements.namedItem(name) as HTMLInputElement; if (v && el.value === empty) el.value = v; };
      put("party", r.party); put("amount", r.amount ? String(r.amount / 100) : ""); put("billNo", r.billNo); put("date", r.date, today); put("note", r.items);
      setSaid({ tone: "warning", text: "Check the name, amount, date and items against the bill before you add it." });
    });
  };
  const applyMaterial=()=>{
    const f=hidden.current?.form;
    if(!f) return;
    const field=(key:string)=>f.elements.namedItem(key) as HTMLInputElement;
    const entry=catalogue.find(x=>x[1]===field("catalogue").value);
    if(!entry) return;
    const [item,code,unit,rate]=entry;
    const tax=includedTax(parsePaise(field("amount").value)??0,rate);
    if(tax===null || field("date").value<"2025-09-22") return setSaid({tone:"error",text:"Enter a total and check the invoice date. Suggestions start on 22 Sep 2025."});
    field("item").value=item; field("unit").value=unit;
    field("taxCode").value=code; field("gst").value=(tax/100).toFixed(2);
    field("gst").closest("details")!.open=true;
    setSaid({tone:"warning",text:"Check HSN, tax type and included GST against your invoice. Reapply if the total changes."});
  };
  const photo = <FileField name="photo" label={scan && pay ? "Take a photo to fill this in" : "Add bill photo"} accept="image/*" camera onPick={fill} />;
  return <><div className="tabs" role="group" aria-label="Kind of bill">{[["payable", "I have to pay"], ["receivable", "Client owes me"]].map(([k, l]) => <button type="button" key={k} aria-pressed={kind === k} onClick={() => setKind(k)}><Label>{l}</Label></button>)}</div>
    <Form send={billAction} button="Add bill" done="Bill added"><input ref={hidden} type="hidden" name="kind" value={kind} />{scan && photo}
      <div role="status">{reading ? <Notice tone="info">Reading the bill… You can keep typing.</Notice> : said && <Notice tone={said.tone}>{said.text}</Notice>}</div>
      <Field label={pay ? "Who do you owe?" : "Client"}><input name="party" maxLength={80} required /></Field><Field label="Amount ₹, including GST"><input name="amount" inputMode="decimal" required /></Field>
      <Field label="Site"><select name="site" required>{sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>{pay && <Field label="For"><select name="category" value={category} onChange={e=>setCategory(e.target.value)}>{COSTS.map((c) => <option key={c.key} value={c.key}><Label>{c.label}</Label></option>)}</select></Field>}
      {!pay && <Field label="Billing stage (optional)"><input name="stage" placeholder="Foundation complete" maxLength={80}/></Field>}
      {pay && category==="material" && <details><summary>Material quantity</summary><div className="form">
        <Field label="Material catalogue" hint="For single-item bills. Applying a suggestion replaces the material, unit, HSN and GST amount."><select name="catalogue"><option value="">Choose a suggestion</option>{catalogue.map(([name,code,,rate,ta])=><option key={code} value={code}>{name} · {ta} · {code} · {rate}%</option>)}</select></Field>
        <Button onClick={applyMaterial}>Fill material and included tax</Button>
        <Field label="Material" hint="Use for a single material bill."><input name="item" list="materials" maxLength={60}/></Field>
        <datalist id="materials">{DETAILS.material.items.map(i=><option key={i}>{i}</option>)}</datalist>
        <div className="grid"><Field label="Quantity"><input name="qty" inputMode="decimal"/></Field><Field label="Unit"><select name="unit">{UNITS.map(x=><option key={x}>{x}</option>)}</select></Field></div>
      </div></details>}
      <details><summary>GST details</summary><div className="form"><Field label="GST included ₹" hint="Copy the total tax on the invoice. Enter 0 for no tax."><input name="gst" inputMode="decimal"/></Field>
        <Field label="Tax type"><select name="taxMode"><option value="local">CGST and SGST</option><option value="inter">IGST</option></select></Field>
        <Field label="HSN or SAC"><input name="taxCode" inputMode="numeric" maxLength={8}/></Field></div></details>
      <div className="grid"><Field label="Bill date"><input type="date" name="date" defaultValue={today} max={today} required /></Field><Field label="Due date"><input type="date" name="due" /></Field></div><Field label="Bill number (optional)"><input name="billNo" maxLength={40} /></Field><Field label={pay ? "What was bought (optional)" : "Note (optional)"}><input name="note" maxLength={300} placeholder={pay ? "Cement 50 bags" : undefined} /></Field>{!scan && photo}</Form></>;
}
