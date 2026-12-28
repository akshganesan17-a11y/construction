"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import * as auth from "@/lib/auth";
import * as svc from "@/lib/service";
import { COOKIE, requireUser } from "@/lib/session";
import { inr, parsePaise } from "@/lib/money";
import { parseStatement, readGrid, StatementError, type Mapping } from "@/lib/statement";

export type State = { error?: string; ok?: string } | null;
const text = (f: FormData, k: string) => { const v = f.get(k); return typeof v === "string" ? v : ""; };

async function attempt(fn: () => Promise<string | void>): Promise<State> {
  try { const ok = await fn(); revalidatePath("/", "layout"); return { ok: ok ?? "Saved" }; }
  catch (e) { if (e instanceof svc.UserError || e instanceof StatementError) return { error: e.message }; throw e; }
}
async function start(token: string) {
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: auth.SESSION_DAYS * 86400 });
}

export async function loginAction(_: State, f: FormData): Promise<State> {
  const r = await attempt(async () => start(await auth.login(await db(), text(f, "email"), text(f, "password"))));
  if (r?.error) return r;
  redirect("/");
}
export async function signupAction(_: State, f: FormData): Promise<State> {
  const code = Buffer.from(process.env.SIGNUP_CODE ?? ""), given = Buffer.from(text(f, "code"));
  if (!code.length) return { error: "Sign-up is closed." };
  if (code.length !== given.length || !timingSafeEqual(code, given)) return { error: "That invite code is not right." };
  const r = await attempt(async () => {
    const d = await db(), password = text(f, "password");
    await auth.createFirm(d, { firm: text(f, "firm"), name: text(f, "name"), email: text(f, "email"), password });
    await start(await auth.login(d, text(f, "email"), password));
  });
  if (r?.error) return r;
  redirect("/setup");
}
export async function logoutAction() {
  const jar = await cookies(), t = jar.get(COOKIE)?.value;
  if (t) await auth.logout(await db(), t);
  jar.delete(COOKIE);
  redirect("/login");
}

export async function addSiteAction(_: State, f: FormData) { const u = await requireUser(); return attempt(async () => { await svc.addSite(await db(), u, text(f, "name")); return "Site added"; }); }
export async function addAccountAction(_: State, f: FormData) { const u = await requireUser(); return attempt(async () => { await svc.addAccount(await db(), u, text(f, "name")); return "Account added"; }); }
export async function addAccountantAction(_: State, f: FormData) { const u = await requireUser(); return attempt(async () => { await auth.addAccountant(await db(), u, text(f, "name"), text(f, "email"), text(f, "password")); return "Accountant added. Share the email and password with them."; }); }
export async function siteActiveAction(f: FormData) { const u = await requireUser(); await svc.setSiteActive(await db(), u, Number(f.get("id")), f.get("active") === "1"); revalidatePath("/", "layout"); }
export async function userActiveAction(f: FormData) { const u = await requireUser(); await auth.setUserActive(await db(), u, Number(f.get("id")), f.get("active") === "1"); revalidatePath("/setup"); }
export async function undoImportAction(_: State, f: FormData) { const u = await requireUser(); return attempt(async () => { await svc.undoImport(await db(), u, Number(f.get("id"))); return "Upload removed"; }); }

export type UploadState = { error?: string; ok?: string; preview?: string[][] } | null;
export async function uploadAction(f: FormData): Promise<UploadState> {
  const u = await requireUser(), file = f.get("file");
  if (!(file instanceof File) || !file.size) return { error: "Choose a statement file." };
  if (file.size > 4.5e6) return { error: "That file is too large. Upload a shorter period." };
  let grid: string[][] = [];
  try {
    grid = readGrid(new Uint8Array(await file.arrayBuffer()));
    let map: Mapping | undefined;
    if (text(f, "headerRow")) {
      const n = (k: string) => { const v = text(f, k); return /^\d+$/.test(v) ? Number(v) : undefined; };
      const date = n("date"), description = n("description");
      map = { headerRow: n("headerRow")! - 1, date: date!, description: description!, ref: n("ref"), debit: n("debit"), credit: n("credit"), amount: n("amount"), type: n("type"), balance: n("balance") };
      if (date === undefined || description === undefined || (map.amount === undefined && (map.debit === undefined || map.credit === undefined)))
        throw new StatementError("Choose the date, description, and either both money columns or one amount column.", true);
    }
    const p = parseStatement(grid, map);
    const r = await svc.importStatement(await db(), u, Number(f.get("account")), file.name, p);
    revalidatePath("/", "layout");
    return { ok: `${r.added} new payments added${r.duplicates ? `, ${r.duplicates} already there` : ""}. This file: ${inr(p.moneyIn)} in, ${inr(p.moneyOut)} out. ${p.balanceChecked ? "The running balance adds up." : "No balance column was found, so check these totals against your bank."}` };
  } catch (e) {
    if (e instanceof StatementError) return { error: e.message, preview: e.needsMapping ? grid.slice(0, 30).map((r) => r.slice(0, 15)) : undefined };
    if (e instanceof svc.UserError) return { error: e.message };
    throw e;
  }
}

export async function explainAction(id: number, parts: { category: string; siteId: number | null; amount: string | number }[], note: string): Promise<State> {
  const u = await requireUser();
  return attempt(async () => {
    if (!Array.isArray(parts)) throw new svc.UserError("Choose what this payment was for.");
    // Strings are rupees typed by the user; numbers are exact paise.
    const splits = parts.map((p) => ({ category: String(p.category), siteId: p.siteId ? Number(p.siteId) : null, amount: typeof p.amount === "number" ? p.amount : parsePaise(p.amount) ?? 0 }));
    await svc.explain(await db(), u, Number(id), splits, String(note ?? ""));
  });
}
export async function flagAction(id: number, flagged: boolean): Promise<State> { const u = await requireUser(); return attempt(async () => svc.setFlag(await db(), u, Number(id), !!flagged)); }
