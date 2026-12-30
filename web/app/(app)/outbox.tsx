"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { cashAction } from "../actions";
import { Button, Notice } from "../ui/basics";
import { safely } from "../ui/form";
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
  const [count, setCount] = useState(0),
    [error, setError] = useState(""),
    busy = useRef(false),
    toast = useToast();
  const sync = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const rows: Pending[] = await store((t) => t.index("owner").getAll(owner));
      setCount(rows.length);
      setError("");
      if (!navigator.onLine) return;
      for (const row of rows) {
        const f = new FormData();
        row.fields.forEach(([key, value]) => f.set(key, value));
        const r = await safely(() => cashAction(f));
        if (!r || !("ok" in r) || !r.ok) {
          setError(r?.error ?? "Could not send. Try again.");
          continue;
        }
        await store((t) => t.delete(row.key));
        setCount((n) => n - 1);
        toast("Queued expense sent for approval");
      }
    } catch {
      setError("Check storage access and try again.");
    } finally {
      busy.current = false;
    }
  }, [owner, toast]);
  useEffect(() => {
    void sync();
    window.addEventListener("online", sync);
    window.addEventListener("expenses-queued", sync);
    return () => {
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
    </Notice>
  );
}
