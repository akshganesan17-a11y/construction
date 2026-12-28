"use client";
import { useEffect, useState, useTransition } from "react";
import { addDeviceAction, removeDeviceAction, type State } from "../actions";
import { Button, Notice, Row, Rows } from "./basics";
import { safely } from "./form";
import { useToast } from "./toast";
type Status = "checking" | "install" | "none" | "blocked" | "off" | "on";
const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
/** Turns phone notifications on for this device. On an iPhone they exist only once the app is on the Home Screen. */
export function Notifications({ publicKey }: { publicKey: string }) {
  const [at, setAt] = useState<Status>("checking"), [error, setError] = useState(""), [busy, go] = useTransition(), toast = useToast();
  useEffect(() => { (async () => {
    const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (apple && !matchMedia("(display-mode: standalone)").matches) return setAt("install");
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return setAt("none");
    const reg = await navigator.serviceWorker.register("/sw.js"), sub = await reg.pushManager.getSubscription();
    if (Notification.permission === "denied") return setAt("blocked");
    // A new sign-in on this phone takes over the old subscription.
    if (sub && Notification.permission === "granted" && !(await addDeviceAction(JSON.stringify(sub), false))?.error) return setAt("on");
    setAt("off");
  })().catch(() => setAt("none")); }, []);
  const on = () => {
    setError("");
    const asked = Notification.requestPermission(); // must start inside the tap
    go(async () => {
      if ((await asked) !== "granted") return setAt(Notification.permission === "denied" ? "blocked" : "off");
      const sub = await navigator.serviceWorker.ready.then(async (r) => { await (await r.pushManager.getSubscription())?.unsubscribe(); return r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(publicKey) }); }).catch(() => null);
      if (!sub) return setError("This phone could not turn on notifications. Check your connection and try again.");
      const r: State = await safely(() => addDeviceAction(JSON.stringify(sub), true));
      if (r?.error) { await sub.unsubscribe().catch(() => {}); return setError(r.error); }
      setAt("on"); toast(r?.ok ?? "Notifications are on");
    });
  };
  const off = () => go(async () => {
    const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
    if (sub) { const r = await safely(() => removeDeviceAction(sub.endpoint)); if (r?.error) return setError(r.error); await sub.unsubscribe().catch(() => {}); }
    setAt("off"); toast("Notifications are off on this phone");
  });
  return <div className="form" role="status">
    {at === "checking" && <p className="quiet">Checking this phone…</p>}
    {at === "install" && <><p>First, put Site Money on your Home Screen:</p><Rows><Row title="1. Open this page in Safari" /><Row title="2. Tap Share, then Add to Home Screen" /><Row title="3. Open Site Money from its new icon" meta="Sign in again there" /><Row title="4. Come back to My account" meta="Turn on notifications here" /></Rows></>}
    {at === "none" && <p>This browser cannot show notifications. On an Android phone, use Chrome.</p>}
    {at === "blocked" && <Notice tone="warning">Notifications are blocked for Site Money. Allow them in your phone’s settings, then open this page again.</Notice>}
    {at === "off" && <><p>Get asked “What was it for?” soon after a payment, while you still remember. Amounts and names can show on your lock screen.</p><Button variant="primary" busy={busy} onClick={on}>{busy ? "Turning on…" : "Turn on notifications"}</Button></>}
    {at === "on" && <><Notice tone="success">On for this phone. Quiet from 10 at night to 7 in the morning.</Notice><Button variant="text" busy={busy} onClick={off}>{busy ? "Turning off…" : "Turn off on this phone"}</Button></>}
    {error && <Notice tone="error">{error}</Notice>}</div>;
}
