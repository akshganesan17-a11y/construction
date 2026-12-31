"use client";
import { useLocale } from "../../ui/locale";
import { useEffect, useState } from "react";
import { Button, ButtonLink, Actions, Notice, Section } from "../../ui/basics";
export type FieldProfile = { owner: string; sites: { id: number; name: string }[]; supervisor: boolean; ta: boolean };
export function Offline({ profile }: { profile: FieldProfile }) {
  const { ta } = useLocale();
  const [enabled, setEnabled] = useState(false),
    [err, setErr] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    try {
      setEnabled(JSON.parse(localStorage.getItem("site-money-field") || "null")?.owner === profile.owner);
    } catch {}
  }, [profile.owner]);
  async function enable() {
    setBusy(true);
    setErr("");
    try {
      await navigator.serviceWorker.register("/sw.js");
      const reg = await navigator.serviceWorker.ready;
      await new Promise<void>((resolve, reject) => {
        const channel = new MessageChannel();
        const timer = setTimeout(() => reject(Error()), 30000);
        channel.port1.onmessage = (e) => {
          clearTimeout(timer);
          e.data ? resolve() : reject(Error());
        };
        reg.active!.postMessage("prepare-field", [channel.port2]);
      });
      localStorage.setItem("site-money-field", JSON.stringify({ ...profile, ta }));
      setEnabled(true);
    } catch {
      setErr("Could not prepare this device. Check HTTPS, free storage and the connection.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Section title="Offline entries">
      <p>
        Use a private device. Site names and unsent records including photos stay on this phone. Refresh the list after
        site changes.
      </p>
      {err && <Notice tone="error">{err}</Notice>}
      <Actions>
        <Button busy={busy} disabled={!profile.sites.length} onClick={enable}>
          {busy
            ? "Preparing…"
            : !profile.sites.length
              ? "Assign a site first"
              : enabled
                ? "Refresh offline sites"
                : "Enable offline entries"}
        </Button>
        {enabled && (
          <ButtonLink href="/field" away>
            Open offline form
          </ButtonLink>
        )}
      </Actions>
    </Section>
  );
}
