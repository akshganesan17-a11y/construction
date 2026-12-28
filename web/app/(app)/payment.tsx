"use client";
import { useState, useTransition } from "react";
import { CATEGORIES, category } from "@/lib/categories";
import { inr } from "@/lib/money";
import type { Txn } from "@/lib/service";
import type { Bill } from "@/lib/cash";
import { explainAction, flagAction } from "../actions";

type Site = { id: number; name: string; active: boolean };
type Person = { id: number; name: string; active: boolean };
type Part = { category: string; siteId: number | null; personId: number | null; billId: number | null; amount: string };
const blank = { category: "", siteId: null, personId: null, billId: null };
const day = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const KEEP = /^(GST|TDS|EMI|ATM|UPI|NEFT|IMPS|RTGS|LLP|PVT)$/;
/** Banks print names in capitals; ordinary case is easier to read. */
const nice = (s: string) => (s === s.toUpperCase() ? s.replace(/[A-Z]+/g, (w) => (KEEP.test(w) || w.length < 2 ? w : w[0] + w.slice(1).toLowerCase())) : s);
const rupees = (p: number) => (Math.abs(p) / 100).toFixed(2).replace(/\.00$/, "");

export function Payment({ t, sites, owner, people, bills, start }: { start?: boolean; t: Txn; sites: Site[]; owner: boolean; people: Person[]; bills: Bill[] }) {
  const saved = (): Part[] => t.splits.length ? t.splits.map((s) => ({ ...s, amount: rupees(s.amount) })) : [{ ...blank, amount: rupees(t.amount) }];
  const [editing, setEditing] = useState(!!start && t.status === "open" && !t.suggestion);
  const [parts, setParts] = useState<Part[]>(() => (t.status === "open" && t.suggestion ? [{ ...blank, ...t.suggestion, amount: rupees(t.amount) }] : saved()));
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
  const fits = (p: Part) => bills.filter((b) => b.siteId === p.siteId && (b.id === p.billId || (b.left > 0 && (b.kind === "receivable" ? p.category === "client" : category(p.category)?.dir === "out" && category(p.category)?.effect === "spend"))));
  // With an open bill at that site, ask instead of offering one tap, so the bill is not counted again.
  const oneTap = s && !fits({ ...blank, ...s, amount: "" }).length;

  return (
    <article className={"pay" + (t.flagged ? " flagged" : "") + (editing ? " open" : "")}>
      <div className="top"><i className={"dot" + (out ? "" : " plus")} aria-hidden="true">{out ? "↑" : "↓"}</i>
        <div><h3>{t.party === "Unknown" && t.description ? nice(t.description) : nice(t.party)}</h3><p className="meta">{day(t.date)} · {t.account}{t.description && <> · <span className="desc">{t.description}</span></>}</p></div>
        <p className={"amt " + (out ? "" : "in")}>{out ? "" : "+"}{inr(total)}</p>
      </div>
      {t.flagged && <p className="msg bad">Marked as not recognised. Check with your bank if nobody in the firm made this payment.</p>}
      {t.status === "open" && t.twin && <p className="msg warn">Another payment of the same amount went to this party on {day(t.twin)}. Check it was not paid twice.</p>}
      {t.status === "done" && !editing && (
        <div className="done">
          <ul>{t.splits.map((x, i) => <li key={i}>{category(x.category)!.label}{x.site && <> · {x.site}</>}{x.person && <> · {x.person}</>}{x.billId && <> · against a bill</>}{t.splits.length > 1 && <> · {inr(x.amount)}</>}</li>)}{t.note && <li className="meta">{t.note}</li>}</ul>
          {!t.hidden && <button className="link" onClick={() => { setParts(saved()); setNote(t.note); setEditing(true); }}>Change</button>}
        </div>)}
      {t.status === "open" && s && !editing && (
        <div className="ask"><p>Same as last time: <b>{category(s.category)!.label}{s.site && `, ${s.site}`}{s.person && `, ${s.person}`}</b>?{!oneTap && " This site has a bill open."}</p>
          {oneTap && <button className="primary" disabled={busy} onClick={() => run(() => explainAction(t.id, [{ category: s.category, siteId: s.siteId, personId: s.personId, amount: total }], ""))}>Yes</button>}
          <button disabled={busy} onClick={() => setEditing(true)}>{oneTap ? "Change" : "Choose bill"}</button></div>)}
      {t.status === "open" && !s && !editing && <button className="wide" onClick={() => setEditing(true)}>Explain</button>}
      {editing && (
        <div className="edit">
          {parts.map((p, i) => {
            const c = category(p.category);
            return <fieldset key={i}>
              <legend>{split ? `Part ${i + 1}` : out ? "What was this for?" : "What is this money?"}</legend>
              <div className="chips">{cats.filter((k) => more || !out || k.effect === "spend" || k.key === "advance" || k.key === "office" || k.key === p.category).map((k) => <button type="button" key={k.key} aria-pressed={p.category === k.key} onClick={() => set(i, { category: k.key, siteId: k.site ? p.siteId : null, personId: k.person ? p.personId : null, billId: null })}>{k.label}</button>)}{!more && out && <button type="button" className="link" onClick={() => setMore(true)}>More</button>}</div>
              {c?.site && <><p className="q">Which site?</p>{sites.some((x) => x.active) ? <div className="chips">{sites.filter((x) => x.active || x.id === p.siteId).map((x) => <button type="button" key={x.id} aria-pressed={p.siteId === x.id} onClick={() => set(i, { siteId: x.id, billId: null })}>{x.name}</button>)}</div> : <p className="msg bad">Add a site in Setup first.</p>}</>}
              {c?.person && <><p className="q">Which supervisor?</p>{people.some((x) => x.active) ? <div className="chips">{people.filter((x) => x.active || x.id === p.personId).map((x) => <button type="button" key={x.id} aria-pressed={p.personId === x.id} onClick={() => set(i, { personId: x.id })}>{x.name}</button>)}</div> : <p className="msg bad">Add a supervisor in Setup first.</p>}</>}
              {fits(p).length > 0 && <label>Is this for one of these bills?<select value={p.billId ?? ""} onChange={(e) => set(i, { billId: Number(e.target.value) || null })}><option value="">No, a separate payment</option>{fits(p).map((b) => <option key={b.id} value={b.id}>{b.party}{b.billNo && ` #${b.billNo}`}, {inr(b.left)} due</option>)}</select></label>}
              {split && <div className="row"><label>Amount ₹<input inputMode="decimal" value={p.amount} onChange={(e) => set(i, { amount: e.target.value })} /></label><button type="button" className="link" onClick={() => setParts(parts.filter((_, j) => j !== i))}>Remove</button></div>}
            </fieldset>;
          })}
          <label>Note (optional)<input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} /></label>
          <div className="row">
            <button className="primary" disabled={busy || parts.some((p) => !p.category || (category(p.category)!.site && !p.siteId) || (category(p.category)!.person && !p.personId))} onClick={save}>{busy ? "Saving…" : "Save"}</button>
            <button type="button" className="link" onClick={() => setParts([...parts.map((p) => (p.category === "personal" ? { ...p, category: "" } : p)), { ...blank, amount: "" }])}>Split payment</button>
            <button type="button" className="link" onClick={() => setEditing(false)}>Cancel</button>
            {t.status === "open" && <button type="button" className="link danger" disabled={busy} onClick={() => go(async () => { await flagAction(t.id, !t.flagged); })}>{t.flagged ? "Remove mark" : "I don't recognise this"}</button>}
          </div>
        </div>)}
      {error && <p className="msg bad" role="alert">{error}</p>}
    </article>
  );
}
