"use client";
import { useState, useTransition } from "react";
import { DETAILS } from "@/lib/categories";
import type { Work } from "@/lib/wages";
import { markAction } from "../actions";
import { Button, Field, Notice } from "../ui/basics";
import { Chips, Pick, safely, same, unique } from "../ui/form";
import { useLocale } from "../ui/locale";
import { useCloseSheet } from "../ui/sheet";
import { count, shortDay } from "../ui/text";
import { useToast } from "../ui/toast";
type Site = { id: number; name: string };
type Who = { name: string; item: string };
const id = (x: Who) => `${x.name}|${x.item}`.toLowerCase();
const DAY = [{ id: "0", text: "Absent" }, { id: "0.5", text: "Half day" }, { id: "1", text: "Full day" }];
/** Who worked at one site on one day. `past` is latest first, so the people from last time are ready to tap. */
export function Mark({ sites, today, first, past, names, office }: { sites: Site[]; today: string; first: string; past: Work[]; names: string[]; office?: boolean }) {
  const { ta } = useLocale();
  const [date, setDate] = useState(today), [site, setSite] = useState(sites.length === 1 ? sites[0].id : past.find((w) => sites.some((s) => s.id === w.siteId))?.siteId ?? 0);
  const [put, setPut] = useState<Record<string, string>>({}), [rates, setRates] = useState<Record<string, string>>({}), [ots, setOts] = useState<Record<string, string>>({}), [late, setLate] = useState(false), [extra, setExtra] = useState<Who[]>([]), [many, setMany] = useState<string[]>([]);
  const [adding, setAdding] = useState<Who | null>(null), [error, setError] = useState(""), [busy, go] = useTransition(), close = useCloseSheet(), toast = useToast();
  const here = past.filter((w) => w.siteId === site), crew = [...here, ...extra].filter((x, i, l) => l.findIndex((y) => id(y) === id(x)) === i);
  const had = (k: string) => here.find((w) => w.date === date && id(w) === k)?.ot || 0;
  const marked = (k: string) => here.find((w) => w.date === date && id(w) === k)?.count, last = (k: string) => here.find((w) => w.date < date && id(w) === k)?.count;
  const val = (k: string) => put[k] ?? (marked(k) === undefined ? "" : String(marked(k)));
  const blank = crew.filter((x) => !val(id(x)) && last(id(x))), changed = crew.filter((x) => put[id(x)]?.trim() || (ots[id(x)]?.trim() && Number(val(id(x))) > 0)), clear = () => { setPut({}); setOts({}); setLate(false); setExtra([]); setMany([]); setError(""); };
  const add = () => { const w = { name: adding!.name.trim(), item: adding!.item.trim() }; setExtra([...extra, w]); setPut({ ...put, [id(w)]: "1" }); setAdding(null); };
  const save = () => go(async () => {
    setError("");
    const r = await safely(() => markAction(date, site, changed.map((x) => ({ name: x.name, item: x.item, count: val(id(x)), rate: rates[id(x)] ?? "", ot: ots[id(x)] ?? "" }))));
    if (r?.error) return setError(r.error);
    toast(`${count(changed.length, "worker")} marked for ${shortDay(date)}`); clear(); setRates({}); close();
  });
  const need = !site ? "Choose a site" : adding ? "Finish adding the worker" : !changed.length ? "Mark at least one worker" : "";
  return <>
    <Chips label={ta?"எந்த தளம்?":"Which site?"} value={site} items={sites.map((s) => ({ id: s.id, text: s.name }))} onPick={(s) => { setSite(s); clear(); }} />
    <Field label={ta?"தேதி":"Day"}><input type="date" value={date} min={first} max={today} onChange={(e) => { setDate(e.target.value); clear(); }} /></Field>
    {blank.length > 0 && <Button onClick={() => setPut({ ...put, ...Object.fromEntries(blank.map((x) => [id(x), String(last(id(x)))])) })}>{ta?"கடந்த முறை போல":"Same as last time"}</Button>}
    {crew.map((x) => { const k = id(x), v = val(k), label = [x.name, x.item].filter(Boolean).join(", "), gang = many.includes(k) || Number(v) > 1 || (!v && (last(k) ?? 0) > 1), rate = "rate" in x ? (x as Work).rate : null;
      return <div key={k} className="form">{gang ? <Field label={`${label}: how many?`} hint="0.5 for a half day, 3 for three people."><input inputMode="decimal" value={v} onChange={(e) => { setMany([...many, k]); setPut({ ...put, [k]: e.target.value }); }} /></Field>
        : <Chips label={label} value={v || null} items={ta?DAY.map((d,i)=>({...d,text:["வரவில்லை","அரை நாள்","முழு நாள்"][i]})):DAY} onPick={(c) => setPut({ ...put, [k]: c })} more={() => setMany([...many, k])} moreText="More people" />}
        {office && Number(v) > 0 && rate === null && <Field label="Daily rate for each person ₹" hint="Used every day from now on."><input inputMode="decimal" value={rates[k] ?? ""} onChange={(e) => setRates({ ...rates, [k]: e.target.value })} /></Field>}
        {Number(v) > 0 && (late || had(k) > 0) && <Field label={`Overtime for ${label}, hours`} hint={gang ? "All their extra hours added up." : undefined}><input inputMode="decimal" value={ots[k] ?? (had(k) ? String(had(k)) : "")} onChange={(e) => setOts({ ...ots, [k]: e.target.value })} /></Field>}</div>; })}
    {!late && !adding && crew.some((x) => Number(val(id(x))) > 0) && <Button variant="text" icon="history" onClick={() => setLate(true)}>{ta?"கூடுதல் நேரம்":"Add overtime"}</Button>}
    {adding ? <><Pick label={ta?"யார் வேலை செய்தார்கள்?":"Who worked?"} fresh="Name of worker or head mason" value={adding.name} options={names} onChange={(name) => setAdding({ ...adding, name })} />
      <Pick label={ta?"என்ன வேலை?":"What type of labour?"} fresh="In your own words" value={adding.item} options={unique([...past.map((w) => w.item), ...DETAILS.labour.items])} also={DETAILS.labour.also} onChange={(item) => setAdding({ ...adding, item })} />
      <div className="actions"><Button disabled={!adding.name.trim() || crew.some((x) => same(id(x), id(adding)))} onClick={add}>{!adding.name.trim() ? "Choose who worked" : crew.some((x) => same(id(x), id(adding))) ? "Already in the list" : "Add to the list"}</Button><Button variant="text" onClick={() => setAdding(null)}>Cancel</Button></div></>
      : site > 0 && <Button variant="text" icon="plus" onClick={() => setAdding({ name: "", item: "" })}>{ta?"தொழிலாளரைச் சேர்க்க":"Add worker"}</Button>}
    <div className="sheet-foot">{error && <Notice tone="error">{error}</Notice>}<Button variant="primary" busy={busy} disabled={!!need} onClick={save}>{busy ? "Saving…" : need || (ta?"சேமி":`Save ${count(changed.length, "worker")}`)}</Button></div>
  </>;
}
