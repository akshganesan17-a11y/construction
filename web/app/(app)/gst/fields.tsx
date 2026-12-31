"use client";
import { useState } from "react";
import { Field } from "../../ui/basics";
import { Icon } from "../../ui/icons";
const RATES = ["5", "18", "40", "12", "28"];
/** Closed until needed, so a bill without GST stays short. `paid`: offer to keep a bill that is already paid, only for its GST. */
export function GstFields({ paid, start }: { paid?: boolean; start?: { rate: string; hsn: string } }) {
  const [rate, setRate] = useState(start?.rate ?? "");
  return <details open={!!start?.rate}><summary><Icon name="next" />GST on this bill</summary><div className="form">
    <Field label="GST rate"><select name="gstRate" value={rate} onChange={(e) => setRate(e.target.value)}><option value="">No GST</option>{RATES.map((r) => <option key={r} value={r}>{r}%{(r === "12" || r === "28") && " (older bills)"}</option>)}<option value="mixed">More than one rate</option></select></Field>
    {rate === "mixed" && <Field label="GST printed on the bill ₹" hint="CGST and SGST, or IGST, added together."><input name="gst" inputMode="decimal" required /></Field>}
    {rate && <><Field label="Type of GST"><select name="taxType" defaultValue=""><option value="">CGST and SGST, same state</option><option value="igst">IGST, another state</option></select></Field><Field label="Their GSTIN (optional)" hint={paid ? "Your auditor needs it to claim this GST." : undefined}><input name="gstin" maxLength={20} autoCapitalize="characters" placeholder="33ABCDE1234F1Z5" /></Field><Field label="HSN or SAC code (optional)"><input name="hsn" defaultValue={start?.hsn} inputMode="numeric" maxLength={10} /></Field>
      {paid && <Field label="Is it paid already?" hint="A paid bill is kept only for its GST, and is not added to what you owe."><select name="paidAlready" defaultValue=""><option value="">No, still to pay</option><option value="1">Yes, paid</option></select></Field>}</>}</div></details>;
}
