"use client";
import { useRef, useState, useTransition } from "react";
import { CATEGORIES, DETAILS, UNITS, USUAL_UNIT, category } from "@/lib/categories";
import { inr, parsePaise } from "@/lib/money";
import type { Known, Txn } from "@/lib/service";
import type { Bill } from "@/lib/cash";
import { explainAction, flagAction, removeStrayAction } from "../actions";
import { Button, Facts, Field, Notice, RowBody } from "../ui/basics";
import { Chips, Form, safely } from "../ui/form";
import { Icon } from "../ui/icons";
import { Sheet, SheetButton } from "../ui/sheet";
import { join, nice, shortDay } from "../ui/text";
import { useToast } from "../ui/toast";

type Site = { id: number; name: string; active: boolean };
type Person = { id: number; name: string; active: boolean };
type Part = { category: string; siteId: number | null; personId: number | null; billId: number | null; payee: string; item: string; qty: string; unit: string; amount: string };
type Shared = { sites: Site[]; owner: boolean; people: Person[]; bills: Bill[]; known: Known };
const blank = { category: "", siteId: null, personId: null, billId: null, payee: "", item: "", qty: "", unit: "" };
const rupees = (p: number) => (Math.abs(p) / 100).toFixed(2).replace(/\.00$/, "");
const who = (t: Txn) => (t.party === "Unknown" && t.description ? nice(t.description) : nice(t.party));
const label = (s: { category: string; site?: string | null; person?: string | null; payee?: string | null; item?: string; qty?: number | null; unit?: string }) => [category(s.category)!.label, s.payee, s.item && s.qty ? `${s.item} ${s.qty.toLocaleString("en-IN")} ${s.unit}` : s.item, s.site, s.person].filter(Boolean).join(", ");
/** Open bills this payment could be for. */
const fits = (bills: Bill[], p: Part) => bills.filter((b) => b.siteId === p.siteId && (b.id === p.billId || (b.left > 0 && (b.kind === "receivable" ? p.category === "client" : category(p.category)?.dir === "out" && category(p.category)?.effect === "spend"))));

/** `queue` is the to-explain list: saving moves straight on to the next payment. */
export function PaymentList({ list, queue, start = null, ...shared }: { list: Txn[]; queue?: boolean; start?: number | null } & Shared) {
  const [at, setAt] = useState<number | null>(start), [gone, setGone] = useState<number[]>([]), toast = useToast(), [, go] = useTransition();
  const i = list.findIndex((t) => t.id === at), shown = useRef<Txn | null>(null);
  if (i >= 0) shown.current = list[i];
  const t = shown.current, next = queue && list.length > 1 ? list[(i + 1) % list.length].id : null;
  const yes = (t: Txn) => {
    const s = t.suggestion!;
    setGone((g) => [...g, t.id]); // leaves at once; comes back if saving fails
    go(async () => {
      const r = await safely(() => explainAction(t.id, [{ category: s.category, siteId: s.siteId, personId: s.personId, payee: s.payee, item: s.item, unit: s.unit, amount: Math.abs(t.amount) }], ""));
      if (r?.error) { setGone((g) => g.filter((x) => x !== t.id)); toast(r.error, "error"); } else { if (!queue) setGone((g) => g.filter((x) => x !== t.id)); toast(`Saved as ${label(s)}`); }
    });
  };
  return <><ul className="rows">{list.map((t) => {
    const s = t.status === "open" ? t.suggestion : null;
    // With an open bill at that site, ask instead of offering one tap, so the bill is not counted again.
    const bill = !!s && fits(shared.bills, { ...blank, ...s, payee: "", amount: "" }).length > 0;
    const body = <RowBody more={!t.hidden} title={who(t)} meta={join(shortDay(t.date), t.status === "done" ? t.splits.map((x) => label(x)).join(" + ") : bill && "Has a bill open", t.emailed && !t.stray && "From email")} end={<span className={t.amount > 0 ? "in" : ""}>{t.amount > 0 && "+"}{inr(Math.abs(t.amount))}</span>}
      pill={t.flagged ? "Not yours" : t.stray ? "Not on statement" : t.status === "open" && t.twin ? "Paid twice?" : !queue && t.status === "open" && "To explain"} tone={t.flagged ? "error" : "warning"} />;
    return <li key={t.id} className={gone.includes(t.id) ? "gone" : ""}>{t.hidden ? <div className="row">{body}</div> : <button type="button" className="row" onClick={() => setAt(t.id)}>{body}</button>}
      {s && !bill && !t.flagged && <div className="ask"><p>Same as last time? <b>{label(s)}</b></p><Button onClick={() => yes(t)}>Yes, same</Button></div>}</li>;
  })}</ul>
    {t && <Sheet open={i >= 0} onClose={() => setAt(null)} step={t.id} kicker={join(shortDay(t.date), queue && i >= 0 && `${i + 1} of ${list.length}`)} title={inr(Math.abs(t.amount))} sub={`${t.amount < 0 ? "to" : "from"} ${who(t)}`}>
      <Explain t={t} {...shared} next={!!next} onSkip={next ? () => setAt(next) : undefined} onDone={() => setAt(next)} /></Sheet>}</>;
}

function Explain({ t, sites, owner, people, bills, known, next, onSkip, onDone }: { t: Txn; next: boolean; onSkip?: () => void; onDone: () => void } & Shared) {
  const [parts, setParts] = useState<Part[]>(() => (t.splits.length ? t.splits.map((s) => ({ ...s, payee: s.payee ?? "", qty: s.qty ? String(s.qty) : "", amount: rupees(s.amount) })) : [{ ...blank, ...(t.status === "open" && t.suggestion ? { ...t.suggestion, payee: t.suggestion.payee ?? "" } : null), amount: rupees(t.amount) }]));
  const [note, setNote] = useState(t.note), [noting, setNoting] = useState(!!t.note), [more, setMore] = useState(false), [error, setError] = useState(""), [busy, go] = useTransition(), toast = useToast();
  const out = t.amount < 0, split = parts.length > 1;
  const cats = CATEGORIES.filter((c) => c.dir === (out ? "out" : "in") && (owner || c.key !== "personal") && (!split || c.key !== "personal"));
  const set = (i: number, p: Partial<Part>) => setParts(parts.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const run = (fn: () => ReturnType<typeof flagAction>, said: string) => go(async () => { setError(""); const r = await safely(fn); if (r?.error) setError(r.error); else { toast(said); onDone(); } });
  const save = () => run(() => explainAction(t.id, split ? parts : [{ ...parts[0], amount: Math.abs(t.amount) }], note), split ? "Saved, split in parts" : `Saved as ${label({ category: parts[0].category, payee: parts[0].payee.trim(), item: parts[0].item.trim(), qty: Number(parts[0].qty.replace(/[,\s]/g, "")) || null, unit: parts[0].unit, site: sites.find((s) => s.id === parts[0].siteId)?.name, person: people.find((p) => p.id === parts[0].personId)?.name })}`);
  const need = parts.map((p) => { const c = category(p.category); return !c ? "Choose what it was for" : c.site && !p.siteId ? "Choose a site" : c.person && !p.personId ? "Choose a supervisor" : p.qty.trim() && DETAILS[p.category]?.qty && !p.unit ? "Choose a unit" : ""; }).find(Boolean);
  return <>
    {t.flagged && <Notice tone="error">You marked this as not yours. Check with your bank if nobody in the firm made it.</Notice>}
    {t.stray && <Notice tone="warning">This came from a bank email, but your newer statement does not show it. If it was cancelled, or is listed again on another date, remove it.</Notice>}
    {t.stray && <SheetButton variant="text" label="Remove this payment" title="Remove this payment?" sub={`${inr(Math.abs(t.amount))} and its explanation will be removed.`}><Form action={removeStrayAction} variant="danger" button="Remove payment" busy="Removing…"><input type="hidden" name="id" value={t.id} /></Form></SheetButton>}
    {t.status === "open" && t.twin && <Notice tone="warning">The same amount went to them on {shortDay(t.twin)}. Check it was not paid twice.</Notice>}
    {parts.map((p, i) => {
      const c = category(p.category), open = fits(bills, p);
      return <div key={i} className={split ? "part" : "form"}>
        {split && <div className="section-head"><h3>Part {i + 1}</h3><Button variant="text" onClick={() => setParts(parts.filter((_, j) => j !== i))}>Remove</Button></div>}
        {split && <Field label="Amount ₹"><input inputMode="decimal" value={p.amount} onChange={(e) => set(i, { amount: e.target.value })} /></Field>}
        <Chips label={out ? "What was it for?" : "What is this money?"} value={p.category} items={cats.filter((k) => more || !out || k.effect === "spend" || k.key === "advance" || k.key === "office" || k.key === p.category).map((k) => ({ id: k.key, text: k.label }))}
          onPick={(key) => { const k = category(key)!; set(i, { category: key, siteId: k.site ? p.siteId : null, personId: k.person ? p.personId : null, billId: null, ...(key === p.category ? {} : { payee: "", item: "", qty: "", unit: "" }) }); }} more={!more && out ? () => setMore(true) : undefined} />
        {c?.site && (sites.some((x) => x.active) ? <Chips label="Which site?" value={p.siteId} items={sites.filter((x) => x.active || x.id === p.siteId).map((x) => ({ id: x.id, text: x.name }))} onPick={(siteId) => set(i, { siteId, billId: null })} /> : <Notice tone="warning">Add a site in Setup first.</Notice>)}
        {open.length > 0 && <Field label="Is it for one of these bills?"><select value={p.billId ?? ""} onChange={(e) => set(i, { billId: Number(e.target.value) || null })}><option value="">No, a separate payment</option>{open.map((b) => <option key={b.id} value={b.id}>{b.party}{b.billNo && ` #${b.billNo}`}, {inr(b.left)} due</option>)}</select></Field>}
        {DETAILS[p.category] && <Details key={p.category} p={p} bank={t.party === "Unknown" ? "" : nice(t.party)} known={known} paise={split ? (parsePaise(p.amount) ?? 0) : Math.abs(t.amount)} onChange={(v) => set(i, v)} />}
        {c?.person && (people.some((x) => x.active) ? <Chips label="Which supervisor?" value={p.personId} items={people.filter((x) => x.active || x.id === p.personId).map((x) => ({ id: x.id, text: x.name }))} onPick={(personId) => set(i, { personId })} /> : <Notice tone="warning">Add a supervisor in Setup first.</Notice>)}
      </div>;
    })}
    {noting && <Field label="Note"><input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} /></Field>}
    <div className="extras">
      <Button variant="text" onClick={() => setParts([...parts.map((p) => (p.category === "personal" ? { ...p, category: "" } : p)), { ...blank, amount: "" }])}>Split</Button>
      {!noting && <Button variant="text" onClick={() => setNoting(true)}>Add note</Button>}
      {t.status === "open" && <Button variant="text" disabled={busy} onClick={() => run(() => flagAction(t.id, !t.flagged), t.flagged ? "Mark removed" : "Marked as not yours")}>{t.flagged ? "It is ours" : "Not ours"}</Button>}
    </div>
    <details><summary><Icon name="next" />Bank details</summary><Facts items={[["Account", t.account], ["Bank text", t.description], t.ref && ["Reference", t.ref]]} /></details>
    <div className="sheet-foot">{error && <Notice tone="error">{error}</Notice>}<Button variant="primary" busy={busy} disabled={!!need} onClick={save}>{busy ? "Saving…" : need || (next ? "Save and next" : "Save")}</Button>{onSkip && <Button variant="text" disabled={busy} onClick={onSkip}>Skip for now</Button>}</div>
  </>;
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const unique = (l: string[]) => l.filter((x, i) => x && l.findIndex((y) => same(x, y)) === i);
/** Who, what and how much. All optional, so a payment can always be saved. */
function Details({ p, bank, known, paise, onChange }: { p: Part; bank: string; known: Known; paise: number; onChange: (v: Partial<Part>) => void }) {
  const x = DETAILS[p.category], mine = known.items.filter((k) => k.category === p.category), n = Number(p.qty.replace(/[,\s]/g, ""));
  const pickItem = (item: string) => onChange({ item, ...(x.qty ? { unit: mine.find((k) => same(k.item, item) && k.unit)?.unit ?? USUAL_UNIT[item.trim().toLowerCase()] ?? p.unit } : {}) });
  return <>
    {x.payee && <Pick label={x.payee} fresh="Name of person or company" value={p.payee} options={unique([...known.payees.filter((k) => k.kind === p.category).map((k) => k.name), bank])} onChange={(payee) => onChange({ payee })} />}
    <Pick label={x.item} fresh="In your own words" value={p.item} options={unique([...mine.map((k) => k.item), ...x.items])} onChange={pickItem} />
    {x.qty && <div className="grid"><Field label="Quantity" hint={n > 0 && p.unit ? `${inr(Math.round(paise / n))} per ${p.unit === "boxes" ? "box" : p.unit.replace(/s$/, "")}` : undefined}><input inputMode="decimal" value={p.qty} onChange={(e) => onChange({ qty: e.target.value })} /></Field>
      <Field label="Unit"><select value={p.unit} onChange={(e) => onChange({ unit: e.target.value })}><option value="">Choose</option>{UNITS.map((u) => <option key={u}>{u}</option>)}</select></Field></div>}</>;
}
/** One tap for something used before, or a box for something new, which is offered next time. */
function Pick({ label, fresh, value, options, onChange }: { label: string; fresh: string; value: string; options: string[]; onChange: (v: string) => void }) {
  const [adding, setAdding] = useState(!options.length), input = useRef<HTMLInputElement>(null), chosen = options.find((o) => same(o, value)), open = adding || (!!value && !chosen);
  const add = () => { setAdding(true); onChange(""); setTimeout(() => input.current?.focus()); }, pick = (v: string) => { setAdding(false); onChange(v); };
  return <>{options.length > 8 ? <Field label={`${label} (optional)`}><select value={open ? "+" : chosen ?? ""} onChange={(e) => (e.target.value === "+" ? add() : pick(e.target.value))}><option value="">Not chosen</option>{options.map((o) => <option key={o}>{o}</option>)}<option value="+">Add new</option></select></Field>
    : options.length > 0 && <Chips label={`${label} (optional)`} value={open ? null : chosen ?? null} items={options.map((o) => ({ id: o, text: o }))} onPick={(o) => pick(o === chosen && !open ? "" : o)} more={open ? undefined : add} moreText="Add new" />}
    {open && <Field label={options.length ? fresh : `${label} (optional)`} hint="Saved for next time."><input ref={input} value={value} maxLength={60} onChange={(e) => onChange(e.target.value)} /></Field>}</>;
}
