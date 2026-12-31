"use client";
import { enqueue } from "./outbox";
import { useRef, useState, useTransition } from "react";
import { CASH_CATEGORIES, DETAILS } from "@/lib/categories";
import type { Bill } from "@/lib/cash";
import type { Payee } from "@/lib/service";
import { inr, parsePaise } from "@/lib/money";
import { cashAction, draftAction } from "../actions";
import { newKey, shrink, toWav } from "../client";
import { Button, Field, Notice } from "../ui/basics";
import { Chips, FileField, Pick, safely } from "../ui/form";
import { Icon } from "../ui/icons";
import { useLocale } from "../ui/locale";
import { useCloseSheet } from "../ui/sheet";
import { useToast } from "../ui/toast";
type Site = { id: number; name: string };
export function Spend({ sender, sites, today, voice, office, bills = [], names }: { sender?:string; names: Payee[]; sites: Site[]; today: string; voice: boolean; office?: boolean; bills?: Bill[] }) {
  const { ta } = useLocale();
  const start = () => ({ amount: "", category: "", site: sites.length === 1 ? sites[0].id : 0, note: "", date: today, bill: 0, payee: "" });
  const [v, setV] = useState(start), [words, setWords] = useState(""), [photo, setPhoto] = useState<File | null>(null);
  const [error, setError] = useState(""), [key, setKey] = useState(newKey), [round, setRound] = useState(0);
  const [recording, setRecording] = useState(false), [filled, setFilled] = useState(false), [reading, read] = useTransition(), [busy, go] = useTransition();
  const rec = useRef<MediaRecorder | null>(null), close = useCloseSheet(), toast = useToast();
  const cats = CASH_CATEGORIES.filter((c) => office || c.effect === "spend"), cat = cats.find((c) => c.key === v.category);
  const fits = office ? bills.filter((b) => b.kind === "payable" && b.siteId === v.site && cat?.site) : [];

  const draft = (words: string | Blob) => read(async () => {
    setError("");
    const f = new FormData();
    if (typeof words === "string") f.set("text", words); else try { f.set("audio", await toWav(words)); } catch { return setError("That recording could not be used. Try again, or type it."); }
    const r = await safely(() => draftAction(f));
    if ("error" in r) return setError(r.error);
    setWords(r.text); setFilled(true);
    setV((x) => ({ ...x, amount: r.draft.amount ? String(r.draft.amount / 100) : x.amount, category: r.draft.category ?? x.category, site: r.draft.siteId ?? x.site, note: r.draft.note, bill: 0, payee: !r.draft.category || r.draft.category === x.category ? x.payee : "" }));
  });
  const typed = () => draft(words);
  const record = async () => {
    if (recording) return rec.current?.stop();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true }), parts: Blob[] = [];
      const m = (rec.current = new MediaRecorder(stream, { audioBitsPerSecond: 32000 }));
      m.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
      m.onstop = () => {
        stream.getTracks().forEach((t) => t.stop()); setRecording(false);
        draft(new Blob(parts, { type: m.mimeType }));
      };
      m.start(); setRecording(true); setError("");
      setTimeout(() => m.state === "recording" && m.stop(), 30000);
    } catch { setError("The microphone is not available. Allow it in your browser, or type instead."); }
  };
  const save = () => go(async () => {
    setError("");
    const f = new FormData();
    f.set("kind", "spent"); f.set("key", key); f.set("amount", v.amount); f.set("category", v.category); f.set("site", v.site ? String(v.site) : ""); f.set("note", v.note); f.set("date", v.date); f.set("bill", v.bill ? String(v.bill) : ""); f.set("payee", v.payee);
    try { if (photo) f.set("photo", await shrink(photo), "bill.jpg"); } catch (e) { return setError((e as Error).message); }
    if(sender) f.set("sender",sender);
    if(sender && !navigator.onLine){
      try{await enqueue(sender,f);toast(ta?"இணையம் வந்ததும் அனுப்பப்படும்":"Saved on device until connected");}
      catch{return setError("Cannot save on this device. Keep this page open and retry online.");}
    } else {
    const r = await safely(() => cashAction(f));
    if (r?.error) return setError(r.error);
    toast(`${inr(parsePaise(v.amount) ?? 0)} saved for ${cat!.label.toLowerCase()}`);
    }
    setV(start()); setWords(""); setPhoto(null); setFilled(false); setKey(newKey()); setRound(round + 1); close();
  });
  const need = !v.amount ? (ta?"தொகை உள்ளிடவும்":"Enter the amount") : !cat ? (ta?"செலவின் வகையை தேர்வு செய்க":"Choose what it was for") : cat.site && !v.site ? (ta?"தளம் தேர்வு செய்க":"Choose a site") : "";
  return <>
    {sender && <small>{ta?"இணையம் இல்லையெனில் செலவும் படமும் அனுப்பும் வரை இந்தச் சாதனத்தில் இருக்கும்.":"Offline expenses and photos stay on this device until sent. Use a private device."}</small>}
    <div className="say">{voice && <div className="mic"><button type="button" className={"btn" + (recording ? " recording" : "")} disabled={reading || busy} onClick={record}><Icon name={recording ? "stop" : "mic"} />{recording ? "Stop recording" : (ta?"பேசவும்":"Speak")}</button></div>}
      <Field label={ta?"உங்கள் சொற்களில் சொல்லுங்கள்":"Say it in your own words"}><input value={words} onChange={(e) => setWords(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && words.trim()) { e.preventDefault(); typed(); } }} placeholder="Velachery ku cement 4,200" /></Field>
      <Button busy={reading} disabled={recording || !words.trim()} onClick={typed}>{reading ? "Reading…" : (ta?"நிரப்பு":"Fill")}</Button></div>
    {filled && <Notice tone="warning">Check the amount and site before saving.</Notice>}
    <label className="field money"><span>{ta?"தொகை":"Amount"} ₹</span><input inputMode="decimal" value={v.amount} placeholder="0" onChange={(e) => setV({ ...v, amount: e.target.value })} /></label>
    <Chips label={ta?"எதற்காக?":"What was it for?"} value={v.category} items={cats.map((c) => ({ id: c.key, text: ta?({labour:"கூலி",material:"பொருள்",subcontractor:"துணை ஒப்பந்தம்",site_other:"இதர செலவு"} as Record<string,string>)[c.key]??c.label:c.label }))} onPick={(category) => setV({ ...v, category, bill: 0, payee: category === v.category ? v.payee : "" })} />
    {(!cat || cat.site) && (sites.length ? <Chips label={ta?"எந்த தளம்?":"Which site?"} value={v.site} items={sites.map((s) => ({ id: s.id, text: s.name }))} onPick={(site) => setV({ ...v, site, bill: 0 })} /> : <Notice tone="warning">No sites yet. The owner adds them in Setup.</Notice>)}
    {fits.length > 0 && <Field label="Is it for one of these bills?"><select value={v.bill} onChange={(e) => setV({ ...v, bill: Number(e.target.value) })}><option value={0}>No, a separate payment</option>{fits.map((b) => <option key={b.id} value={b.id}>{b.party}, {inr(b.left)} due</option>)}</select></Field>}
    {cat && !v.bill && DETAILS[cat.key]?.payee && <Pick key={cat.key + round} label={DETAILS[cat.key].payee!} fresh="Name of person or company" value={v.payee} options={names.filter((n) => n.kind === cat.key).map((n) => n.name)} onChange={(payee) => setV({ ...v, payee })} />}
    <FileField key={round} label={ta?"ரசீது படம் சேர்க்க":"Add bill photo"} accept="image/*" camera onPick={setPhoto} />
    <details><summary><Icon name="next" />{ta?"தேதி மற்றும் குறிப்பு":"Date and note"}</summary><div className="form"><Field label={ta?"தேதி":"Date"}><input type="date" max={today} value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} /></Field><Field label={ta?"குறிப்பு":"Note"}><input value={v.note} maxLength={300} onChange={(e) => setV({ ...v, note: e.target.value })} /></Field></div></details>
    <div className="sheet-foot">{error && <Notice tone="error">{error}</Notice>}<Button variant="primary" busy={busy} disabled={reading || recording || !!need} onClick={save}>{busy ? "Saving…" : need || (ta?"செலவை சேமி":"Save expense")}</Button></div>
  </>;
}
