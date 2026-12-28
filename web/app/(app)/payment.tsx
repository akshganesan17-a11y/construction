"use client";
import { useState, useTransition } from "react";
import { CATEGORIES, category } from "@/lib/categories";
import { inr } from "@/lib/money";
import type { Txn } from "@/lib/service";
import { explainAction, flagAction } from "../actions";

type Site = { id: number; name: string; active: boolean };
type Part = { category: string; siteId: number | null; amount: string };
const day = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const rupees = (p: number) => (Math.abs(p) / 100).toFixed(2).replace(/\.00$/, "");

export function Payment({ t, sites, owner }: { t: Txn; sites: Site[]; owner: boolean }) {
  const saved = (): Part[] => t.splits.length ? t.splits.map((s) => ({ ...s, amount: rupees(s.amount) })) : [{ category: "", siteId: null, amount: rupees(t.amount) }];
  const [editing, setEditing] = useState(t.status === "open" && !t.suggestion);
  const [parts, setParts] = useState(saved);
  const [note, setNote] = useState(t.note);
  const [more, setMore] = useState(false);
  const [error, setError] = useState("");
  const [busy, go] = useTransition();
  const out = t.amount < 0, total = Math.abs(t.amount), split = parts.length > 1;
  const cats = CATEGORIES.filter((c) => c.dir === (out ? "out" : "in") && (owner || c.key !== "personal") && (!split || c.key !== "personal"));
  const run = (fn: () => ReturnType<typeof flagAction>) => go(async () => {
    setError("");
    const r = await fn();
    if (r?.error) setError(r.error); else setEditing(false);
  });
  const save = () => run(() => explainAction(t.id, split ? parts : [{ ...parts[0], amount: total }], note));
  const set = (i: number, p: Partial<Part>) => setParts(parts.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const s = t.suggestion;

  return (
    <article className={"pay" + (t.flagged ? " flagged" : "")}>
      <div className="top">
        <div><h3>{t.party}</h3><p className="meta">{day(t.date)} · {t.account}{t.description && <> · <span className="desc">{t.description}</span></>}</p></div>
        <p className={"amt " + (out ? "" : "in")}>{out ? "" : "+"}{inr(total)}</p>
      </div>
      {t.flagged && <p className="msg bad">Marked as not recognised. Check with your bank if nobody in the firm made this payment.</p>}
      {t.status === "done" && !editing && (
        <div className="done">
          <ul>{t.splits.map((x, i) => <li key={i}>{category(x.category)!.label}{x.site && <> · {x.site}</>}{t.splits.length > 1 && <> · {inr(x.amount)}</>}</li>)}{t.note && <li className="meta">{t.note}</li>}</ul>
          {!t.hidden && <button className="link" onClick={() => { setParts(saved()); setNote(t.note); setEditing(true); }}>Change</button>}
        </div>)}
      {t.status === "open" && s && !editing && (
        <div className="ask"><p>Same as last time: <b>{category(s.category)!.label}{s.site && `, ${s.site}`}</b>?</p>
          <button className="primary" disabled={busy} onClick={() => run(() => explainAction(t.id, [{ category: s.category, siteId: s.siteId, amount: total }], ""))}>Yes</button>
          <button disabled={busy} onClick={() => setEditing(true)}>Change</button></div>)}
      {editing && (
        <div className="edit">
          {parts.map((p, i) => {
            const c = category(p.category);
            return <fieldset key={i}>
              <legend>{split ? `Part ${i + 1}` : out ? "What was this for?" : "What is this money?"}</legend>
              <div className="chips">{cats.filter((k) => more || k.site && k.key !== "client_refund" && k.key !== "advance_return" || k.key === "office" || k.key === p.category).map((k) => <button type="button" key={k.key} aria-pressed={p.category === k.key} onClick={() => set(i, { category: k.key, siteId: k.site ? p.siteId : null })}>{k.label}</button>)}{!more && <button type="button" className="link" onClick={() => setMore(true)}>More</button>}</div>
              {c?.site && <><p className="q">Which site?</p>{sites.some((x) => x.active) ? <div className="chips">{sites.filter((x) => x.active || x.id === p.siteId).map((x) => <button type="button" key={x.id} aria-pressed={p.siteId === x.id} onClick={() => set(i, { siteId: x.id })}>{x.name}</button>)}</div> : <p className="msg bad">Add a site in Setup first.</p>}</>}
              {split && <div className="row"><label>Amount ₹<input inputMode="decimal" value={p.amount} onChange={(e) => set(i, { amount: e.target.value })} /></label><button type="button" className="link" onClick={() => setParts(parts.filter((_, j) => j !== i))}>Remove</button></div>}
            </fieldset>;
          })}
          <label>Note (optional)<input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} /></label>
          <div className="row">
            <button className="primary" disabled={busy || parts.some((p) => !p.category || (category(p.category)!.site && !p.siteId))} onClick={save}>{busy ? "Saving…" : "Save"}</button>
            <button type="button" className="link" onClick={() => setParts([...parts.map((p) => (p.category === "personal" ? { ...p, category: "" } : p)), { category: "", siteId: null, amount: "" }])}>Split payment</button>
            {(t.status === "done" || s) && <button type="button" className="link" onClick={() => setEditing(false)}>Cancel</button>}
            {t.status === "open" && <button type="button" className="link danger" disabled={busy} onClick={() => go(async () => { await flagAction(t.id, !t.flagged); })}>{t.flagged ? "Remove mark" : "I don't recognise this"}</button>}
          </div>
        </div>)}
      {error && <p className="msg bad" role="alert">{error}</p>}
    </article>
  );
}
