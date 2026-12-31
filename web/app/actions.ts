"use server";
import {invite,revokeInvite,joinTeam} from "@/lib/invites";
import { checkout,canWrite } from "@/lib/billing";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import * as auth from "@/lib/auth";
import * as svc from "@/lib/service";
import { markWork, setAdvance, setOvertime, setRate } from "@/lib/wages";
import * as stage from "@/lib/stages";
import { setAgreement } from "@/lib/owed";
import { payWages, setBalance, setPayday } from "@/lib/payday";
import * as cash from "@/lib/cash";
import { hear, readBill, understand, type BillDraft } from "@/lib/ai";
import * as mail from "@/lib/mail";
import * as push from "@/lib/push";
import { readPdf } from "@/lib/pdf";
import type { Draft } from "@/lib/entry";
import { COOKIE, requireUser, requireWriter } from "@/lib/session";
import { inr, parsePaise } from "@/lib/money";
import { parseStatement, readGrid, StatementError, type Mapping } from "@/lib/statement";

export type State = { error?: string; ok?: string } | null;
const text = (f: FormData, k: string) => { const v = f.get(k); return typeof v === "string" ? v : ""; };

async function attempt(fn: () => Promise<string | void>): Promise<State> {
  try { const ok = await fn(); revalidatePath("/", "layout"); return { ok: ok ?? "Saved" }; }
  catch (e) { if (e instanceof svc.UserError || e instanceof StatementError) return { error: e.message }; throw e; }
}
/** For things no page shows, so nothing needs to be loaded again. */
async function attemptQuiet(fn: () => Promise<string | void>): Promise<State> {
  try { return { ok: (await fn()) ?? "Saved" }; } catch (e) { if (e instanceof svc.UserError) return { error: e.message }; throw e; }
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
  if (process.env.PUBLIC_SIGNUP!=="true") {
  if (!code.length) return { error: "Sign-up is closed." };
  if (code.length !== given.length || !timingSafeEqual(code, given)) return { error: "That invite code is not right." };
  }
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
export async function forgotAction(_: State, f: FormData): Promise<State> {
  return attempt(async () => { await auth.recover(await db(), text(f, "email"), text(f, "code"), text(f, "password")); return "Password changed. You can sign in now. Create a new recovery code after signing in."; });
}
export async function changePasswordAction(_: State, f: FormData): Promise<State> {
  const u = await requireUser(), t = (await cookies()).get(COOKIE)?.value ?? "";
  return attempt(async () => { await auth.changePassword(await db(), u, text(f, "old"), text(f, "password"), t); return "Password changed. Other devices are signed out."; });
}
export async function recoveryCodeAction(): Promise<State> {
  const u = await requireUser();
  return attempt(async () => `Your code is ${await auth.newRecoveryCode(await db(), u)}. Write it down now. It is shown only once and works only once.`);
}

const id = (f: FormData, k: string) => (/^\d{1,15}$/.test(text(f, k)) ? Number(text(f, k)) : null);
const amountOf = (f: FormData, k: string) => parsePaise(text(f, k)) ?? 0;
async function photoOf(u: svc.Actor, f: FormData) {
  const p = f.get("photo");
  return p instanceof File && p.size ? cash.addPhoto(await db(), u, new Uint8Array(await p.arrayBuffer())) : null;
}
export async function cashAction(f: FormData): Promise<State> {
  const u = await writer(), kind = text(f, "kind") as cash.CashInput["kind"];
  return attempt(async () => {
    if(text(f,"sender") && text(f,"sender")!==u.firmId+":"+u.id) throw new svc.UserError("Sign in to the account that saved this expense.");
    await cash.addCash(await db(), u, { kind, personId: id(f, "person") ?? undefined, date: text(f, "date"), amount: amountOf(f, "amount"), category: text(f, "category"), siteId: id(f, "site"), billId: id(f, "bill"), payee: text(f, "payee").slice(0, 200),
      note: text(f, "note"), key: text(f, "key"), photoId: await photoOf(u, f) });
    return kind === "request" ? "Request sent" : "Saved";
  });
}
export async function decideCashAction(entry: number, ok: boolean, reason: string): Promise<State> { const u = await writer(); return attempt(async () => cash.decideCash(await db(), u, Number(entry), !!ok, String(reason ?? ""))); }
export async function acceptAllAction(_: State, f: FormData): Promise<State> { const u = await writer(); return attempt(async () => cash.acceptAll(await db(), u, id(f, "person") ?? 0, text(f, "ids").split(",").filter((x) => /^\d{1,15}$/.test(x)).map(Number))); }
export async function cancelCashAction(_: State, f: FormData): Promise<State> { const u = await writer(); return attempt(async () => { await cash.cancelCash(await db(), u, id(f, "id") ?? 0); return "Removed"; }); }
const gstOf = (f: FormData): cash.GstInput => ({ gstRate: text(f, "gstRate"), gst: parsePaise(text(f, "gst")), gstin: text(f, "gstin"), hsn: text(f, "hsn"), interstate: text(f, "taxType") === "igst" });
export async function billAction(f: FormData): Promise<State> {
  const u = await writer();
  return attempt(async () => {
    svc.office(u);
    await cash.addBill(await db(), u, { key: text(f, "key"), item: text(f, "item"), qty: Number(text(f, "qty")), unit: text(f, "unit"), kind: text(f, "kind"), party: text(f, "party"), siteId: id(f, "site") ?? 0, category: text(f, "category"), billNo: text(f, "billNo"), date: text(f, "date"), due: text(f, "due"), amount: amountOf(f, "amount"), note: text(f, "note"), photoId: await photoOf(u, f), paidAlready: text(f, "paidAlready") === "1", ...gstOf(f) });
    return "Bill added";
  });
}
export async function closeBillAction(_: State, f: FormData): Promise<State> { const u = await writer(); return attempt(async () => { await cash.closeBill(await db(), u, id(f, "id") ?? 0); return "Bill closed"; }); }
export async function siteMoneyAction(_: State, f: FormData): Promise<State> {
  const u = await writer();
  const get = (k: string) => (text(f, k).trim() ? parsePaise(text(f, k)) ?? NaN : null);
  return attempt(async () => cash.setSiteMoney(await db(), u, id(f, "id") ?? 0, { contract: get("contract"), budget: get("budget"), toFinish: get("toFinish") }));
}

export async function stageAction(_: State, f: FormData): Promise<State> { const u = await writer(), extra = text(f, "kind") === "extra"; return attempt(async () => { await stage.addStage(await db(), u, id(f, "site") ?? 0, text(f, "kind"), text(f, "name"), amountOf(f, "amount"), text(f, "agreed") !== "0"); return extra ? "Extra work added" : "Stage added"; }); }
export async function usualStagesAction(_: State, f: FormData): Promise<State> { const u = await writer(); return attempt(async () => { await stage.usualStages(await db(), u, id(f, "site") ?? 0); return "Stages added"; }); }
export async function removeStageAction(_: State, f: FormData): Promise<State> { const u = await writer(); return attempt(async () => { await stage.removeStage(await db(), u, id(f, "id") ?? 0); return "Removed"; }); }
export async function askStageAction(_: State, f: FormData): Promise<State> { const u = await writer(); return attempt(async () => { await stage.askStage(await db(), u, id(f, "id") ?? 0, text(f, "client"), text(f, "due"), gstOf(f)); return "Added to what the client owes"; }); }
export async function overtimeAction(_: State, f: FormData): Promise<State> { const u = await writer(); return attempt(async () => { await setOvertime(await db(), u, Number(text(f, "times"))); return "Overtime pay saved"; }); }

export async function agreeStageAction(_: State, f: FormData): Promise<State> { const u = await writer(); return attempt(async () => { await stage.agreeStage(await db(), u, id(f, "id") ?? 0); return "Added to the contract"; }); }
export async function balanceAction(_: State, f: FormData): Promise<State> { const u = await writer(); return attempt(async () => { await setBalance(await db(), u, id(f, "id") ?? 0, parsePaise(text(f, "balance")) ?? NaN, text(f, "at")); return "Balance saved"; }); }
export async function paydayAction(_: State, f: FormData): Promise<State> { const u = await writer(); return attempt(async () => { await setPayday(await db(), u, Number(text(f, "day"))); return "Payday saved"; }); }
/** Every filled amount is one person's envelope. */
export async function payWagesAction(f: FormData): Promise<State> {
  const u = await writer(), list = [...f.keys()].filter((k) => /^pay-\d{1,15}$/.test(k) && text(f, k).trim()).map((k) => ({ id: Number(k.slice(4)), amount: parsePaise(text(f, k)) ?? NaN })).filter((x) => x.amount !== 0);
  return attempt(async () => { await payWages(await db(), u, list, text(f, "key")); return list.length === 1 ? "Marked as paid" : `${list.length} people marked as paid`; });
}
export async function personSitesAction(_: State, f: FormData): Promise<State> { const u = await writer(); return attempt(async () => { await svc.setPersonSites(await db(), u, id(f, "id") ?? 0, f.getAll("sites").map(String).filter((x) => /^\d{1,15}$/.test(x)).map(Number)); return "Sites saved"; }); }
export async function cashPhotoAction(_: State, f: FormData): Promise<State> { const u = await writer(); return attempt(async () => { const p = await photoOf(u, f); if (!p) throw new svc.UserError("Take or choose a photo."); await cash.attachPhoto(await db(), u, id(f, "id") ?? 0, p); return "Photo added"; }); }

/** Voice or typed words become a draft. Nothing is saved here. */
export async function draftAction(f: FormData): Promise<{ error: string } | { text: string; draft: Draft }> {
  const u = await writer(), d = await db();
  try {
    const sites = (await svc.sites(d, u)).filter((s) => s.active), audio = f.get("audio");
    const said = audio instanceof File ? await hear(d, u, audio, sites) : text(f, "text").trim();
    if (!said) return { error: "Say or type what you spent." };
    return { text: said, draft: await understand(d, u, said, sites, audio instanceof File) };
  } catch (e) { if (e instanceof svc.UserError) return { error: e.message }; throw e; }
}

export async function addSiteAction(_: State, f: FormData) { const u = await writer(); return attempt(async () => { await svc.addSite(await db(), u, text(f, "name")); return "Site added"; }); }
export async function addPayeeAction(_: State, f: FormData) { const u = await writer(); return attempt(async () => { await svc.addPayee(await db(), u, text(f, "kind"), text(f, "name")); return "Name added"; }); }
export async function renamePayeeAction(_: State, f: FormData) { const u = await writer(); return attempt(async () => svc.renamePayee(await db(), u, Number(f.get("id")), text(f, "name"))); }
export async function agreementAction(_: State, f: FormData): Promise<State> {
  const u = await writer(), get = (k: string) => (text(f, k).trim() ? parsePaise(text(f, k)) ?? NaN : null);
  return attempt(async () => { const amount = get("amount"); await setAgreement(await db(), u, id(f, "id") ?? 0, id(f, "site") ?? 0, amount, get("before") ?? 0, Number(text(f, "hold"))); return amount === null ? "Agreed amount removed" : "Agreed amount saved"; });
}
export async function markAction(date: string, site: number, lines: { name: string; item: string; count: string; rate: string; ot: string }[]): Promise<State> {
  const u = await writer();
  return attempt(async () => markWork(await db(), u, String(date), Number(site), (Array.isArray(lines) ? lines : []).map((l) => ({ name: String(l.name).slice(0, 200), item: String(l.item), count: Number(l.count), rate: String(l.rate ?? "").trim() ? parsePaise(String(l.rate)) ?? NaN : null, ot: String(l.ot ?? "").trim() ? Number(l.ot) : null }))));
}
export async function rateAction(_: State, f: FormData): Promise<State> { const u = await writer(); return attempt(async () => { await setRate(await db(), u, id(f, "id") ?? 0, text(f, "item"), parsePaise(text(f, "rate")) ?? NaN, text(f, "from")); return "Rate saved"; }); }
export async function advanceAction(_: State, f: FormData): Promise<State> { const u = await writer(); return attempt(async () => { await setAdvance(await db(), u, id(f, "id") ?? 0, text(f, "amount").trim() ? parsePaise(text(f, "amount")) ?? NaN : 0); return "Advance saved"; }); }
/** Emails that were waiting for these digits come in at once. */
const placed = async (u: svc.Actor, said: string) => { const n = await mail.placeWaiting(await db(), u); return n ? `${said}, with ${n} ${n === 1 ? "payment" : "payments"} from email` : said; };
export async function addAccountAction(_: State, f: FormData) { const u = await writer(); return attempt(async () => { await svc.addAccount(await db(), u, text(f, "name")); return placed(u, "Account added"); }); }
export async function renameAccountAction(_: State, f: FormData) { const u = await writer(); return attempt(async () => { await svc.renameAccount(await db(), u, Number(f.get("id")), text(f, "name")); return placed(u, "Account saved"); }); }

/** `hello`: send a first notification, so the person sees that it works. */
export async function addDeviceAction(device: string, hello: boolean): Promise<State> {
  const u = await requireWriter(), token = (await cookies()).get(COOKIE)?.value ?? "";
  return attemptQuiet(async () => {
    let x: push.Device;
    try { const j = JSON.parse(String(device).slice(0, 3000)); x = { endpoint: String(j.endpoint), keys: { p256dh: String(j.keys.p256dh), auth: String(j.keys.auth) } }; } catch { throw new svc.UserError("Notifications are not supported in this browser."); }
    const d = await db();
    await push.addDevice(d, u, auth.sessionHash(token), x);
    if (hello && !(await push.notify(d, u.firmId, { title: "Notifications are on", body: "You will be asked about new payments here.", url: "/", tag: "hello" }, x.endpoint))) return "Turned on, but the first notification did not go out. Check again after your next payment";
    return "Notifications are on";
  });
}
export async function removeDeviceAction(endpoint: string): Promise<State> { const u = await requireWriter(); return attemptQuiet(async () => { await push.removeDevice(await db(), u, String(endpoint)); }); }

/** Reads a bill photo into a draft. Nothing is saved here. */
export async function scanAction(f: FormData): Promise<{ error: string } | BillDraft> {
  const u = await writer(), p = f.get("photo");
  try {
    if (!(p instanceof File) || !p.size || p.size > 1_500_000) return { error: "That photo could not be read. Try another one." };
    return await readBill(await db(), u, new Uint8Array(await p.arrayBuffer()), cash.today());
  } catch (e) { if (e instanceof svc.UserError) return { error: e.message }; throw e; }
}
export async function mailCodeAction(): Promise<State> { const u = await writer(); return attempt(async () => `Your code is ${await mail.newMailCode(await db(), u)}`); }
export async function stopMailAction(): Promise<State> { const u = await requireWriter(); return attempt(async () => { await mail.stopMail(await db(), u); return "Bank emails disconnected"; }); }
export async function pasteMailAction(_: State, f: FormData): Promise<State> {
  const u = await writer();
  return attempt(async () => ({ added: "Payment added", known: "That payment is already here", no_account: "Read. Now add that bank account", unread: "Saved, but not all of it could be read", ignored: "", refused: "", check: "" })[await mail.pasteMail(await db(), u, text(f, "text"))]);
}
export async function heldAction(f: FormData): Promise<State> { const u = await writer(), real = text(f, "real") === "1"; return attempt(async () => { await mail.answerHeld(await db(), u, id(f, "id") ?? 0, real); return real ? "Payment added" : "Removed"; }); }
export async function removeStrayAction(_: State, f: FormData): Promise<State> { const u = await writer(); return attempt(async () => { await mail.removeStray(await db(), u, id(f, "id") ?? 0); return "Payment removed"; }); }
export async function addPersonAction(_: State, f: FormData) { const u = await writer(); return attempt(async () => { await auth.addPerson(await db(), u, text(f, "role"), text(f, "name"), text(f, "email"), text(f, "password")); return "Added. Give them their sign-in and password."; }); }
export async function resetForAction(_: State, f: FormData) { const u = await requireWriter(); return attempt(async () => { await auth.resetFor(await db(), u, id(f, "id") ?? 0, text(f, "password")); return "New password set. Give it to them."; }); }
export async function siteActiveAction(f: FormData) { const u = await writer(); await svc.setSiteActive(await db(), u, Number(f.get("id")), f.get("active") === "1"); revalidatePath("/", "layout"); }
export async function userActiveAction(f: FormData) { const u = await requireWriter(); await auth.setUserActive(await db(), u, Number(f.get("id")), f.get("active") === "1"); revalidatePath("/setup"); }
export async function undoImportAction(_: State, f: FormData) { const u = await writer(); return attempt(async () => { await svc.undoImport(await db(), u, Number(f.get("id"))); return "Upload removed"; }); }

export type UploadState = { error?: string; ok?: string; preview?: string[][] } | null;
export async function uploadAction(f: FormData): Promise<UploadState> {
  const u = await writer(), file = f.get("file");
  if (!(file instanceof File) || !file.size) return { error: "Choose a statement file." };
  svc.office(u);
  if (file.size > 4e6) return { error: "That file is too large. Upload a shorter period." };
  let grid: string[][] = [];
  try {
    const bytes = new Uint8Array(await file.arrayBuffer()), pdf = Buffer.from(bytes.slice(0, 5)).toString() === "%PDF-";
    grid = pdf ? await readPdf(bytes, text(f, "pdfPassword")) : readGrid(bytes);
    let map: Mapping | undefined;
    if (text(f, "headerRow")) {
      const n = (k: string) => { const v = text(f, k); return /^\d+$/.test(v) ? Number(v) : undefined; };
      const date = n("date"), description = n("description");
      map = { headerRow: n("headerRow")! - 1, date: date!, description: description!, ref: n("ref"), debit: n("debit"), credit: n("credit"), amount: n("amount"), type: n("type"), balance: n("balance") };
      if (date === undefined || description === undefined || (map.amount === undefined && (map.debit === undefined || map.credit === undefined)))
        throw new StatementError("Choose the date, description, and either both money columns or one amount column.", true);
    }
    const p = parseStatement(grid, map);
    if (pdf && !p.balanceChecked) throw new StatementError("Some balances in this PDF could not be read. Download the Excel or CSV version from your bank.");
    const r = await svc.importStatement(await db(), u, Number(f.get("account")), file.name, p);
    revalidatePath("/", "layout");
    return { ok: `${r.added} new payments added${r.duplicates ? `, ${r.duplicates} already there` : ""}. This file: ${inr(p.moneyIn)} in, ${inr(p.moneyOut)} out. ${p.balanceChecked ? "The running balance adds up." : "No balance column was found, so check these totals against your bank."}` };
  } catch (e) {
    if (e instanceof StatementError) return { error: e.message, preview: e.needsMapping ? grid.slice(0, 30).map((r) => r.slice(0, 15)) : undefined };
    if (e instanceof svc.UserError) return { error: e.message };
    throw e;
  }
}

export async function explainAction(id: number, parts: { category: string; siteId: number | null; personId?: number | null; billId?: number | null; payee?: string | null; item?: string; qty?: string | number | null; unit?: string; amount: string | number }[], note: string): Promise<State> {
  const u = await writer();
  return attempt(async () => {
    if (!Array.isArray(parts)) throw new svc.UserError("Choose what this payment was for.");
    // Strings are rupees typed by the user; numbers are exact paise.
    const splits = parts.map((p) => ({ category: String(p.category), siteId: p.siteId ? Number(p.siteId) : null, personId: p.personId ? Number(p.personId) : null, billId: p.billId ? Number(p.billId) : null, payee: String(p.payee ?? "").slice(0, 200), item: String(p.item ?? "").slice(0, 200), qty: String(p.qty ?? "").trim() ? Number(String(p.qty).replace(/[,\s]/g, "")) : null, unit: String(p.unit ?? ""), amount: typeof p.amount === "number" ? p.amount : parsePaise(p.amount) ?? 0 }));
    await svc.explain(await db(), u, Number(id), splits, String(note ?? ""));
  });
}
export async function flagAction(id: number, flagged: boolean): Promise<State> { const u = await writer(); return attempt(async () => svc.setFlag(await db(), u, Number(id), !!flagged)); }

export async function linkAction(_:State,f:FormData) {
  const u=await writer();
  return attempt(async()=>cash.linkPayment(await db(),u,text(f,"source"),Number(f.get("payment")),Number(f.get("bill"))));
}
export async function budgetAction(_:State,f:FormData){
  const u=await writer();
  return attempt(async()=> (await import("@/lib/register")).budget(await db(),u,Number(f.get("site")),text(f,"item"),Number(f.get("qty")),text(f,"unit"),amountOf(f,"amount")));
}
/** For anything that adds or changes records. When a firm has a plan, it must be running. */
async function writer(){
  const u=await requireWriter();
  if(!await canWrite(await db(),u.firmId)) redirect("/plan");
  return u;
}
export async function checkoutAction(_:State,f:FormData):Promise<State>{
  const u=await requireUser();
  let url:string;
  try { url=await checkout(await db(),u,Number(f.get("months"))); }
  catch(e){if(e instanceof svc.UserError) return {error:e.message}; throw e;}
  redirect(url);
}
export async function importBillsAction(_:State,f:FormData){
  const u=await writer();
  return attempt(async()=>{
    svc.office(u);
    const file=f.get("file");
    if(!(file instanceof File)||!file.size||file.size>4000000) throw new svc.UserError("Choose a CSV or Excel file up to 4 MB.");
    const {importBills}=await import("@/lib/bill-import");
    const n=await importBills(await db(),u,new Uint8Array(await file.arrayBuffer()));
    return n + (n === 1 ? " bill imported" : " bills imported");
  });
}

export async function syncAttendance(f:FormData):Promise<State>{
  const u=await writer();
  return attempt(async()=>{
    if(text(f,"sender")!==u.firmId+":"+u.id || !text(f,"key")) throw new svc.UserError("Sign in with the original account.");
    await markWork(await db(),u,text(f,"date"),Number(f.get("site")),[{name:text(f,"person"),item:text(f,"trade"),count:Number(f.get("count"))}],text(f,"key"));
  });
}

export async function inviteAction(f:FormData){
  const user=await writer();
  return attempt(async()=>JSON.stringify(await invite(await db(),user,text(f,"name"),text(f,"mobile"),Number(f.get("site")))));
}
export async function revokeInviteAction(_:State,f:FormData){
  const u=await requireWriter();
  return attempt(async()=>revokeInvite(await db(),u,text(f,"phone")));
}
export async function joinAction(_:State,f:FormData){
  const result=await attemptQuiet(async()=>{await joinTeam(await db(),text(f,"token"),text(f,"mobile"),text(f,"password"));});
  if(result?.error)return result;
  redirect("/login");
}
