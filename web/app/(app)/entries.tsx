"use client";
import { useRef, useState, useTransition } from "react";
import { category } from "@/lib/categories";
import type { Cash } from "@/lib/cash";
import { inr } from "@/lib/money";
import { cancelCashAction, cashPhotoAction, decideCashAction } from "../actions";
import { Button, Facts, Field, Notice, RowBody } from "../ui/basics";
import { FileField, Form, safely } from "../ui/form";
import { Sheet } from "../ui/sheet";
import { join, shortDay } from "../ui/text";
import { useToast } from "../ui/toast";
const KIND = { given: "Cash given", returned: "Cash returned", request: "Cash request", spent: "" };
const name = (c: Cash) => KIND[c.kind] || category(c.category!)!.label;
const status = (c: Cash) => ({ pending: "Waiting", ok: c.kind === "request" ? "Done" : "", rejected: c.kind === "request" ? "Declined" : "Sent back", cancelled: "Removed" })[c.status];
/** Cash records. `decide`: the owner checks them one after another. `own`: a supervisor's list. */
export function Entries({ list, decide, own }: { list: Cash[]; decide?: boolean; own?: boolean }) {
  const [at, setAt] = useState<number | null>(null), i = list.findIndex((c) => c.id === at), last = useRef<Cash | null>(null);
  if (i >= 0) last.current = list[i];
  const c = last.current, next = decide && list.length > 1 ? list[(i + 1) % list.length].id : null;
  return <>{decide && <div className="actions"><Button variant="primary" onClick={() => setAt(list[0].id)}>{list.length === 1 ? "Check it now" : `Check all ${list.length}, one by one`}</Button></div>}
    <ul className="rows">{list.map((c) => <li key={c.id}><button type="button" className="row" onClick={() => setAt(c.id)}><RowBody more title={c.note || name(c)} meta={join(!own && c.person, shortDay(c.date), c.note && name(c), c.payee, c.site, c.reason)} end={inr(c.amount)} pill={decide ? c.kind === "request" && "Asked for cash" : status(c)} tone={c.status === "rejected" ? "error" : c.status === "pending" && !decide ? "warning" : "info"} /></button></li>)}</ul>
    {c && <Sheet open={i >= 0} onClose={() => setAt(null)} step={c.id} kicker={join(name(c), decide && i >= 0 && `${i + 1} of ${list.length}`)} title={inr(c.amount)} sub={c.note}>
      {c.photoId && <a href={`/photo/${c.photoId}`} target="_blank" rel="noreferrer"><img className="photo" src={`/photo/${c.photoId}`} alt="Bill photo. Opens full size." /></a>}
      <Facts items={[!own && ["Supervisor", c.person], ["Date", shortDay(c.date)], c.payee && ["Paid to", c.payee], c.site && ["Site", c.site], !decide && c.status !== "ok" && ["Status", status(c)], c.reason && ["Reason", c.reason], c.kind === "spent" && !c.photoId && ["Bill photo", "None added"]]} />
      {!decide && c.kind === "spent" && !c.photoId && ["ok", "pending"].includes(c.status) && <Form action={cashPhotoAction} button="Save photo"><input type="hidden" name="id" value={c.id} /><FileField label="Add bill photo" accept="image/*" camera name="photo" /></Form>}
      {decide ? <Decide c={c} next={!!next} onDone={() => setAt(next)} /> : (own ? c.status === "pending" : c.status === "ok" && c.kind !== "request") && <Remove c={c} />}</Sheet>}</>;
}
function Decide({ c, next, onDone }: { c: Cash; next: boolean; onDone: () => void }) {
  const [why, setWhy] = useState<string | null>(null), [error, setError] = useState(""), [busy, go] = useTransition(), toast = useToast(), ask = c.kind === "request", no = ask ? "Decline" : "Send back";
  const run = (ok: boolean) => go(async () => { setError(""); const r = await safely(() => decideCashAction(c.id, ok, why ?? "")); if (r?.error) setError(r.error); else { toast(ok ? (ask ? "Request marked as done" : `${inr(c.amount)} accepted`) : ask ? "Request declined" : `Sent back to ${c.person}`); onDone(); } });
  return <>{ask && why === null && <Notice tone="info">Pay {c.person} from your bank app or in cash first. If you gave cash, record it under &ldquo;Give or take back cash&rdquo;.</Notice>}
    {why !== null && <Field label={`Tell ${c.person} why`}><input autoFocus value={why} onChange={(e) => setWhy(e.target.value)} placeholder={ask ? "Use the balance first" : "Please add the bill photo"} /></Field>}
    <div className="sheet-foot">{error && <Notice tone="error">{error}</Notice>}{why === null ? <><Button variant="primary" busy={busy} onClick={() => run(true)}>{busy ? "Saving…" : (ask ? "Mark as done" : "Accept") + (next ? " and next" : "")}</Button><Button variant="text" disabled={busy} onClick={() => setWhy("")}>{no}</Button></>
      : <><Button variant="danger" busy={busy} onClick={() => run(false)}>{busy ? "Saving…" : no}</Button><Button variant="text" disabled={busy} onClick={() => setWhy(null)}>Cancel</Button></>}</div></>;
}
function Remove({ c }: { c: Cash }) {
  const [sure, setSure] = useState(false);
  return sure ? <Form action={cancelCashAction} button="Yes, remove it" busy="Removing…" done="Entry removed" variant="danger"><p>Remove this entry? Balances will change to match.</p><input type="hidden" name="id" value={c.id} /></Form> : <div className="sheet-foot"><Button variant="danger" onClick={() => setSure(true)}>Remove entry</Button></div>;
}
