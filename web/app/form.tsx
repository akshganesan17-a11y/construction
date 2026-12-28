"use client";
import { useActionState, type ReactNode } from "react";
import type { State } from "./actions";
export function Form({ action, button, children, confirm: ask, quiet }: { action: (s: State, f: FormData) => Promise<State>; button: string; children?: ReactNode; confirm?: string; quiet?: boolean }) {
  const [state, run, busy] = useActionState(action, null);
  return (
    <form action={run} className={quiet ? "" : "stack"} onSubmit={(e) => { if (ask && !window.confirm(ask)) e.preventDefault(); }}>
      {children}
      <button className={quiet ? "link" : "primary"} disabled={busy}>{busy ? "Please wait…" : button}</button>
      {state?.error && <p className="msg bad" role="alert">{state.error}</p>}
      {state?.ok && <p className="msg good" role="status">{state.ok}</p>}
    </form>
  );
}
