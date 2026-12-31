"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { SheetButton } from "../ui/sheet";
import { cashAction, syncAttendance } from "../actions";
import { Button, Notice } from "../ui/basics";
import { OFFLINE, safely } from "../ui/form";
import { useToast } from "../ui/toast";

type Pending = { key: string; owner: string; fields: [string, FormDataEntryValue][] };
async function store<T>(operation: (table: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("site-money-expenses", 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore("pending", { keyPath: "key" }).createIndex("owner", "owner");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction("pending", "readwrite"),
        request = operation(tx.objectStore("pending"));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
export async function enqueue(owner: string, form: FormData) {
  form.set("sender", owner);
  await store((table) => table.put({ key: form.get("key"), owner, fields: Array.from(form.entries()) }));
  window.dispatchEvent(new Event("expenses-queued"));
}
/** Keep the same idempotency key and check the current account again on the server. */
export function Outbox({ owner }: { owner: string }) {
  const [failed, setFailed] = useState<Pending | null>(null);
  const [count, setCount] = useState(0),
    [error, setError] = useState(""),
    busy = useRef(false),
    again = useRef(false),
    toast = useToast();
  const sync = useCallback(async () => {
    if (busy.current) {
      again.current = true;
      return;
    }
    busy.current = true;
    try {
      const rows: Pending[] = await store((t) => t.index("owner").getAll(owner));
      setCount(rows.length);
      setError("");
      setFailed(null);
      if (!navigator.onLine) return;
      for (const row of rows) {
        const f = new FormData();
        row.fields.forEach(([key, value]) => f.set(key, value));
        const r = await safely(() => (f.get("kind") === "attendance" ? syncAttendance(f) : cashAction(f)));
        if (!r || !("ok" in r) || !r.ok) {
          setError(r?.error ?? "Could not send. Try again.");
          if (!r?.error || r.error === OFFLINE) break;
          setFailed((f) => f ?? row);
          continue;
        }
        await store((t) => t.delete(row.key));
        setCount((n) => n - 1);
        toast("Entry synced");
      }
    } catch {
      setError("Check storage access and try again.");
    } finally {
      busy.current = false;
      if (again.current) {
        again.current = false;
        window.dispatchEvent(new Event("expenses-queued"));
      }
    }
  }, [owner, toast]);
  useEffect(() => {
    const cleanup = () => localStorage.removeItem("site-money-field");
    const signOut = (e: Event) => {
      if ((e.target as HTMLFormElement)?.getAttribute("data-logout") === "yes") cleanup();
    };
    try {
      const saved = JSON.parse(localStorage.getItem("site-money-field") || "null");
      if (saved && saved.owner !== owner) cleanup();
    } catch {}
    document.addEventListener("submit", signOut, true);
    void sync();
    window.addEventListener("online", sync);
    window.addEventListener("expenses-queued", sync);
    return () => {
      document.removeEventListener("submit", signOut, true);
      window.removeEventListener("online", sync);
      window.removeEventListener("expenses-queued", sync);
    };
  }, [sync]);
  if (!count) return null;
  return (
    <Notice tone="warning">
      {count} unsent on this device. Reopen this page when connected. {error}
      <Button variant="text" onClick={sync}>
        Retry
      </Button>
      {failed && (
        <SheetButton title="Discard unsent entry?" label="Review failed entry" variant="text">
          <p>
            {failed.fields
              .filter(
                ([k, v]) =>
                  ["date", "kind", "person", "trade", "amount", "count", "note"].includes(k) && typeof v === "string",
              )
              .map(([, v]) => String(v))
              .join(" · ")}
          </p>
          <p>This removes the unsent copy from this device. Check your online records first.</p>
          <Button
            variant="danger"
            onClick={async () => {
              await store((t) => t.delete(failed.key));
              await sync();
            }}
          >
            Discard this entry
          </Button>
        </SheetButton>
      )}
    </Notice>
  );
}
