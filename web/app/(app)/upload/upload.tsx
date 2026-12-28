"use client";
import { useState, useTransition } from "react";
import { uploadAction, type UploadState } from "../../actions";
import { Actions, Button, ButtonLink, Field, Notice } from "../../ui/basics";
import { FileField, safely } from "../../ui/form";
const FIELDS = [["date", "Date"], ["description", "Description"], ["debit", "Money out"], ["credit", "Money in"], ["amount", "Single amount column"], ["type", "Dr/Cr column"], ["balance", "Balance"], ["ref", "Reference"]];
export function Upload({ accounts }: { accounts: { id: number; name: string }[] }) {
  const [state, setState] = useState<UploadState>(null), [head, setHead] = useState(1), [file, setFile] = useState<File | null>(null), [round, setRound] = useState(0), [busy, go] = useTransition();
  const grid = state?.preview, cols = grid?.[head - 1] ?? [], width = Math.max(0, ...(grid ?? []).map((r) => r.length));
  if (state?.ok) return <><Notice tone="success">{state.ok}</Notice><Actions><ButtonLink variant="primary" href="/explain">Explain payments</ButtonLink><Button onClick={() => { setState(null); setFile(null); setRound(round + 1); }}>Upload another</Button></Actions></>;
  return <form key={round} className="form" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); go(async () => setState(await safely(() => uploadAction(f)))); }}>
    <Field label="Bank account"><select name="account">{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
    <FileField name="file" label="Choose statement file" accept=".csv,.xls,.xlsx,.txt,.pdf" required hint="Excel or CSV is best. PDF also works for many banks." onPick={(f) => { setState(null); setFile(f); }} />
    {file?.name.toLowerCase().endsWith(".pdf") && <Field label="PDF password, if it has one" hint="Used once to open the file. It is not saved."><input name="pdfPassword" type="password" autoComplete="off" /></Field>}
    {state?.error && <Notice tone="error">{state.error}</Notice>}
    {grid && <><h2>Match the columns</h2><p>Pick the column in your file for each item. Leave the rest as None.</p>
      <div className="scroll" tabIndex={0} role="region" aria-label="First rows of your file"><table><tbody>{grid.map((r, i) => <tr key={i} className={i === head - 1 ? "on" : ""}><th>{i + 1}</th>{Array.from({ length: width }, (_, j) => <td key={j}>{r[j]}</td>)}</tr>)}</tbody></table></div>
      <Field label="Row with the column names"><input type="number" name="headerRow" min={1} max={grid.length} value={head} onChange={(e) => setHead(Number(e.target.value))} /></Field>
      <div className="grid">{FIELDS.map(([k, l]) => <Field key={k} label={l}><select name={k} defaultValue=""><option value="">None</option>{Array.from({ length: width }, (_, j) => <option key={j} value={j}>{cols[j] || `Column ${j + 1}`}</option>)}</select></Field>)}</div></>}
    <Button type="submit" variant="primary" busy={busy} disabled={!file}>{busy ? "Reading your statement…" : !file ? "Choose a file first" : grid ? "Try again" : "Upload statement"}</Button></form>;
}
