"use client";
import {Label} from "./locale";
import { unstable_rethrow } from "next/navigation";
import { startTransition, useActionState, useRef, useState, type ReactNode } from "react";
import type { State } from "../actions";
import { newKey, shrink } from "../client";
import { Button, Field, Notice, type Variant } from "./basics";
import { Icon } from "./icons";
import { useCloseSheet } from "./sheet";
import { useToast } from "./toast";

export const OFFLINE = "That did not go through. Your details are still here. Check your connection and try again.";
/** Runs a server action. A lost connection becomes a message instead of a crash. */
export async function safely<T>(fn: () => Promise<T>): Promise<T | { error: string }> {
  try { return await fn(); } catch (e) { unstable_rethrow(e); return { error: OFFLINE }; }
}
type Props = { button: string; busy?: string; done?: string; keep?: boolean; variant?: Variant; children?: ReactNode }
  & ({ action: (s: State, f: FormData) => Promise<State>; send?: never } | { send: (f: FormData) => Promise<State | void>; action?: never });
/**
 * Every form that saves something. After an error the entered data stays; after success the form clears,
 * its sheet closes and a toast confirms. `keep` leaves the message on the page, for things to write down.
 */
export function Form({ action, send, button, busy: wait = "Saving…", done, keep, variant = "primary", children }: Props) {
  const box = useRef<HTMLFormElement>(null), key = useRef(""), close = useCloseSheet(), toast = useToast();
  const [state, run, busy] = useActionState(async (s: State, f: FormData): Promise<State> => {
    f.set("key", (key.current ||= newKey())); // one key until it saves, so a retry cannot save twice
    const p = f.get("photo");
    if (p instanceof File) { if (!p.size) f.delete("photo"); else try { f.set("photo", await shrink(p), "bill.jpg"); } catch (e) { return { error: (e as Error).message }; } }
    const r: NonNullable<State> = (await safely(async () => (send ? await send(f) : await action(s, f)))) ?? { ok: done };
    if (r.error) return r;
    key.current = ""; box.current?.reset();
    if (keep) return r;
    toast(done ?? r.ok ?? "Saved"); close();
    return null;
  }, null);
  return <form ref={box} className="form" action={run} onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); startTransition(() => run(f)); }}>
    {children}{state?.error && <Notice tone="error">{state.error}</Notice>}{state?.ok && <Notice tone="success">{state.ok}</Notice>}
    <div className="sheet-foot"><Button type="submit" variant={variant} busy={busy}>{busy ? wait : button}</Button></div></form>;
}
export function Chips<T extends string | number>({ label, items, value, onPick, more, moreText = "More" }: { label: string; items: { id: T; text: string }[]; value: T | null; onPick: (id: T) => void; more?: () => void; moreText?: string }) {
  return <fieldset className="chips"><legend><Label>{label}</Label></legend><div>{items.map((c) => <button type="button" key={c.id} aria-pressed={value === c.id} onClick={() => onPick(c.id)}>{["Which site?","எந்த தளம்?","Which supervisor?"].includes(label)?c.text:<Label>{c.text}</Label>}</button>)}{more && <button type="button" className="chip-more" onClick={more}>{moreText}</button>}</div></fieldset>;
}
/** A file button that shows what was chosen. */
export function FileField({ name, label, accept, hint, camera, required, onPick }: { name?: string; label: string; accept: string; hint?: ReactNode; camera?: boolean; required?: boolean; onPick?: (f: File | null) => void }) {
  const [file, setFile] = useState(""), input = useRef<HTMLInputElement>(null);
  const take = () => { const f = input.current?.files?.[0] ?? null; setFile(f?.name ?? ""); onPick?.(f); };
  return <div className="file"><label className={file ? "picked" : ""}><input ref={(el) => { input.current = el; const reset = () => setFile(""); el?.form?.addEventListener("reset", reset); return () => el?.form?.removeEventListener("reset", reset); }} type="file" name={name} accept={accept} required={required} onChange={take} /><Icon name={file ? "check" : camera ? "camera" : "file"} /><span><b>{file || <Label>{label}</Label>}</b>{file && <small>Tap to change</small>}</span></label>{hint && <small>{hint}</small>}</div>;
}
export const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
export const unique = (l: string[]) => l.filter((x, i) => x && l.findIndex((y) => same(x, y)) === i);
/** One tap for something used before, or a box for something new, which is offered next time. */
export function Pick({ label, fresh, value, options, also, onChange }: { label: string; fresh: string; value: string; options: string[]; also?: string[]; onChange: (v: string) => void }) {
  const [adding, setAdding] = useState(!options.length), input = useRef<HTMLInputElement>(null), chosen = options.find((o) => same(o, value)), open = adding || (!!value && !chosen);
  const add = () => { setAdding(true); onChange(""); setTimeout(() => input.current?.focus()); }, pick = (v: string) => { setAdding(false); onChange(v); };
  return <>{options.length > 8 ? <Field label={`${label} (optional)`}><select value={open ? "+" : chosen ?? ""} onChange={(e) => (e.target.value === "+" ? add() : pick(e.target.value))}><option value="">Not chosen</option>{options.map((o) => <option key={o}>{o}</option>)}<option value="+">Add new</option></select></Field>
    : options.length > 0 && <Chips label={`${label} (optional)`} value={open ? null : chosen ?? null} items={options.map((o) => ({ id: o, text: o }))} onPick={(o) => pick(o === chosen && !open ? "" : o)} more={open ? undefined : add} moreText="Add new" />}
    {open && <Field label={options.length ? fresh : `${label} (optional)`} hint="Saved for next time."><input ref={input} value={value} maxLength={60} list={also && "also"} onChange={(e) => onChange(e.target.value)} /></Field>}{open && also && <datalist id="also">{also.map((x) => <option key={x}>{x}</option>)}</datalist>}</>;
}
