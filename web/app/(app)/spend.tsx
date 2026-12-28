"use client";
import { useRef, useState, useTransition } from "react";
import { CASH_CATEGORIES } from "@/lib/categories";
import type { Bill } from "@/lib/cash";
import { inr } from "@/lib/money";
import { cashAction, draftAction, type State } from "../actions";
import { newKey, shrink } from "../client";
import { Icon } from "../icons";

type Site = { id: number; name: string };
export function Spend({ sites, today, voice, office, bills = [] }: { sites: Site[]; today: string; voice: boolean; office?: boolean; bills?: Bill[] }) {
  const start = () => ({ amount: "", category: "", site: sites.length === 1 ? sites[0].id : 0, note: "", date: today, bill: 0 });
  const [v, setV] = useState(start), [words, setWords] = useState(""), [photo, setPhoto] = useState<File | null>(null);
  const [state, setState] = useState<State>(null), [key, setKey] = useState(newKey), [round, setRound] = useState(0);
  const [recording, setRecording] = useState(false), [filled, setFilled] = useState(false), [busy, go] = useTransition();
  const rec = useRef<MediaRecorder | null>(null);
  const cats = CASH_CATEGORIES.filter((c) => office || c.effect === "spend"), cat = cats.find((c) => c.key === v.category);
  const fits = office ? bills.filter((b) => b.kind === "payable" && b.siteId === v.site && cat?.site) : [];

  const draft = (f: FormData) => go(async () => {
    setState(null);
    const r = await draftAction(f);
    if ("error" in r) return setState({ error: r.error });
    setWords(r.text); setFilled(true);
    setV((x) => ({ ...x, amount: r.draft.amount ? String(r.draft.amount / 100) : x.amount, category: r.draft.category ?? x.category, site: r.draft.siteId ?? x.site, note: r.draft.note, bill: 0 }));
  });
  const record = async () => {
    if (recording) return rec.current?.stop();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true }), parts: Blob[] = [];
      const m = (rec.current = new MediaRecorder(stream, { audioBitsPerSecond: 32000 }));
      m.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
      m.onstop = () => {
        stream.getTracks().forEach((t) => t.stop()); setRecording(false);
        const f = new FormData(); f.set("audio", new File(parts, "voice", { type: m.mimeType.split(";")[0] || "audio/webm" })); draft(f);
      };
      m.start(); setRecording(true); setState(null);
      setTimeout(() => m.state === "recording" && m.stop(), 30000);
    } catch { setState({ error: "The microphone is not available. Allow it in your browser, or type instead." }); }
  };
  const save = () => go(async () => {
    const f = new FormData();
    f.set("kind", "spent"); f.set("key", key); f.set("amount", v.amount); f.set("category", v.category); f.set("site", v.site ? String(v.site) : ""); f.set("note", v.note); f.set("date", v.date); f.set("bill", v.bill ? String(v.bill) : "");
    try { if (photo) f.set("photo", await shrink(photo), "bill.jpg"); } catch (e) { return setState({ error: (e as Error).message }); }
    let r: State;
    try { r = await cashAction(f); } catch { return setState({ error: "No connection. Your entry is still here. Try again." }); }
    setState(r);
    if (r?.ok) { setV(start()); setWords(""); setPhoto(null); setFilled(false); setKey(newKey()); setRound(round + 1); }
  });

  return (
    <div className="pay">
      <h2>Add cash spent</h2>
      <label>Say it in your own words<textarea rows={2} value={words} onChange={(e) => setWords(e.target.value)} placeholder="Velachery ku cement 4,200" /></label>
      <div className="row">
        {voice && <button type="button" className={recording ? "rec" : "speak"} disabled={busy} onClick={record}><Icon name="mic" />{recording ? "Stop recording" : "Speak"}</button>}
        <button type="button" disabled={busy || recording || !words.trim()} onClick={() => { const f = new FormData(); f.set("text", words); draft(f); }}>{busy ? "Please wait…" : "Fill the form"}</button>
      </div>
      {filled && <p className="msg warn">Check the amount and site before saving.</p>}
      <label className="big">Amount ₹<input inputMode="decimal" value={v.amount} onChange={(e) => setV({ ...v, amount: e.target.value })} /></label>
      <p className="q">What was it for?</p><div className="chips">{cats.map((c) => <button type="button" key={c.key} aria-pressed={v.category === c.key} onClick={() => setV({ ...v, category: c.key, bill: 0 })}>{c.label}</button>)}</div>
      {(!cat || cat.site) && <><p className="q">Which site?</p>{sites.length ? <div className="chips">{sites.map((s) => <button type="button" key={s.id} aria-pressed={v.site === s.id} onClick={() => setV({ ...v, site: s.id, bill: 0 })}>{s.name}</button>)}</div> : <p className="msg bad">No sites yet. The owner adds them in Setup.</p>}</>}
      {fits.length > 0 && <label>Is this for one of these bills?<select value={v.bill} onChange={(e) => setV({ ...v, bill: Number(e.target.value) })}><option value={0}>No, a separate payment</option>{fits.map((b) => <option key={b.id} value={b.id}>{b.party}, {inr(b.left)} due</option>)}</select></label>}
      <div className="grid"><label>Bill photo<input key={round} type="file" accept="image/*" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} /></label>
        <label>Date<input type="date" max={today} value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} /></label></div>
      <label>Note<input value={v.note} maxLength={300} onChange={(e) => setV({ ...v, note: e.target.value })} /></label>
      <div className="row"><button className="primary" disabled={busy || recording || !v.amount || !cat || (cat.site && !v.site)} onClick={save}>{busy ? "Please wait…" : "Save expense"}</button></div>
      {state?.error && <p className="msg bad" role="alert">{state.error}</p>}{state?.ok && <p className="msg good" role="status">{state.ok}</p>}
    </div>);
}

/** Small forms that move cash or add a bill: same sending rules as above. */
export function Send({ action, button, children }: { action: (f: FormData) => Promise<State>; button: string; children: React.ReactNode }) {
  const [state, setState] = useState<State>(null), [key, setKey] = useState(newKey), [round, setRound] = useState(0), [busy, go] = useTransition();
  return <form key={round} className="stack" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); f.set("key", key); go(async () => {
    const p = f.get("photo");
    try { if (p instanceof File && p.size) f.set("photo", await shrink(p), "bill.jpg"); else f.delete("photo"); } catch (x) { return setState({ error: (x as Error).message }); }
    let r: State;
    try { r = await action(f); } catch { return setState({ error: "No connection. Your entry is still here. Try again." }); }
    setState(r); if (r?.ok) { setKey(newKey()); setRound((n) => n + 1); }
  }); }}>{children}<button className="primary" disabled={busy}>{busy ? "Please wait…" : button}</button>
    {state?.error && <p className="msg bad" role="alert">{state.error}</p>}{state?.ok && <p className="msg good" role="status">{state.ok}</p>}</form>;
}
