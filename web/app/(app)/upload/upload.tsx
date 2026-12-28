"use client";
import { useState, useTransition } from "react";
import { uploadAction, type UploadState } from "../../actions";
const FIELDS = [["date", "Date"], ["description", "Description"], ["debit", "Money out"], ["credit", "Money in"], ["amount", "Single amount column"], ["type", "Dr/Cr column"], ["balance", "Balance"], ["ref", "Reference"]];
export function Upload({ accounts }: { accounts: { id: number; name: string }[] }) {
  const [state, setState] = useState<UploadState>(null), [head, setHead] = useState(1), [pdf, setPdf] = useState(false), [busy, go] = useTransition();
  const grid = state?.preview, cols = grid?.[head - 1] ?? [], width = Math.max(0, ...(grid ?? []).map((r) => r.length));
  return (
    <form className="stack card" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); go(async () => setState(await uploadAction(f))); }}>
      <label>Bank account<select name="account">{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
      <label>Statement file<input type="file" name="file" accept=".csv,.xls,.xlsx,.txt,.pdf" required onChange={(e) => { setState(null); setPdf(!!e.target.files?.[0]?.name.toLowerCase().endsWith(".pdf")); }} /><small>Excel or CSV is best. PDF also works for many banks.</small></label>
      {pdf && <label>PDF password, if it has one<input name="pdfPassword" type="password" autoComplete="off" /><small>Used once to open the file. It is not saved.</small></label>}
      {state?.error && <p className="msg bad" role="alert">{state.error}</p>}
      {state?.ok && <p className="msg good" role="status">{state.ok} <a href="/explain">Explain payments</a></p>}
      {grid && <fieldset className="map"><legend>Match the columns</legend>
        <div className="scroll"><table className="preview"><tbody>{grid.map((r, i) => <tr key={i} className={i === head - 1 ? "on" : ""}><th>{i + 1}</th>{Array.from({ length: width }, (_, j) => <td key={j}>{r[j]}</td>)}</tr>)}</tbody></table></div>
        <label>Row with the column names<input type="number" name="headerRow" min={1} max={grid.length} value={head} onChange={(e) => setHead(Number(e.target.value))} /></label>
        <div className="grid">{FIELDS.map(([k, l]) => <label key={k}>{l}<select name={k} defaultValue=""><option value="">None</option>{Array.from({ length: width }, (_, j) => <option key={j} value={j}>{cols[j] || `Column ${j + 1}`}</option>)}</select></label>)}</div></fieldset>}
      <button className="primary" disabled={busy}>{busy ? "Checking…" : grid ? "Try again" : "Upload"}</button>
    </form>);
}
