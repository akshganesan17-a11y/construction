"use client";
import { useState, useTransition } from "react";
import { category } from "@/lib/categories";
import type { Cash } from "@/lib/cash";
import { inr } from "@/lib/money";
import { cancelCashAction, decideCashAction } from "../actions";
import { Form } from "../form";
const day = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const KIND = { given: "Cash given", returned: "Cash returned", request: "Asked for cash", spent: "" };
export function Entry({ c, decide, remove, who }: { c: Cash; decide?: boolean; remove?: boolean; who?: boolean }) {
  const [why, setWhy] = useState<string | null>(null), [error, setError] = useState(""), [busy, go] = useTransition();
  const run = (ok: boolean) => go(async () => { const r = await decideCashAction(c.id, ok, why ?? ""); if (r?.error) setError(r.error); });
  const status = { pending: c.kind === "request" ? "Waiting for the owner" : "To be checked", ok: c.kind === "request" ? "Done" : c.kind === "spent" ? "Accepted" : "", rejected: c.kind === "request" ? "Declined" : "Sent back", cancelled: "Removed" }[c.status];
  return <li className="entry"><div><b>{KIND[c.kind] || category(c.category!)!.label}{c.site && `, ${c.site}`}</b><small>{who && `${c.person} · `}{day(c.date)}{status && ` · ${status}`}{c.reason && `: ${c.reason}`}</small>{c.note && <small>{c.note}</small>}
      {c.photoId && <a href={`/photo/${c.photoId}`} target="_blank" rel="noreferrer"><img src={`/photo/${c.photoId}`} alt="Bill photo" loading="lazy" /></a>}
      {decide && <div className="row"><button className="primary" disabled={busy} onClick={() => run(true)}>{c.kind === "request" ? "Done" : "Accept"}</button>{why === null ? <button className="link" onClick={() => setWhy("")}>{c.kind === "request" ? "Decline" : "Send back"}</button> : <><input aria-label="Reason" placeholder="Reason" value={why} onChange={(e) => setWhy(e.target.value)} /><button disabled={busy} onClick={() => run(false)}>{c.kind === "request" ? "Decline" : "Send back"}</button></>}</div>}
      {remove && <Form quiet action={cancelCashAction} button="Remove" confirm="Remove this entry?"><input type="hidden" name="id" value={c.id} /></Form>}
      {error && <p className="msg bad" role="alert">{error}</p>}</div><strong className="num">{inr(c.amount)}</strong></li>;
}
