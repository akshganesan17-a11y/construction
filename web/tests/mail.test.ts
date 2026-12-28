import { beforeAll, describe, expect, it } from "vitest";
import { readAlert, readMail } from "../lib/alert";
import { db, type Db } from "../lib/db";
import { addPerson, createFirm } from "../lib/auth";
import * as m from "../lib/mail";
import * as s from "../lib/service";
import { parseStatement, readGrid } from "../lib/statement";
const at = new Date("2026-12-08T10:00:00Z");
// Invented payments. The wording follows what is publicly described for these banks; real emails may differ.
describe("reading alerts", () => {
  it.each([
    ["Dear Customer, Rs.31750.50 has been debited from account 4321 to VPA anbupaints@okaxis ANBU PAINTS on 08-12-26. Your UPI transaction reference number is 700000000004.", -3175050, "4321", "ANBU PAINTS", "700000000004", "2026-12-08"],
    ["Rs. 2,50,000.00 is successfully credited to your account **4321 by VPA client@okicici LAKSHMI HOMES on 07-12-26. Your UPI transaction reference number is 612345678901.", 25000000, "4321", "LAKSHMI HOMES", "612345678901", "2026-12-07"],
    ["Your account XX234 is debited for Rs 500.00 on 08-Dec-26; MURUGAN credited. UPI:612345678902. Available balance is Rs 9,000.00", -50000, "234", "MURUGAN", "612345678902", "2026-12-08"],
    ["Dear Customer, Your A/C XXXXX105560 has a debit by NACH of Rs 10,000.00 on 05/12/26. Avl Bal Rs 45,000.00.", -1000000, "5560", "Unknown", "", "2026-12-05"],
    ["INR 1,50,000.00 has been credited to your A/c No. XX4321 on 06/12/2026 by NEFT from LAKSHMI HOMES. UTR ICICN12345678901.", 15000000, "4321", "LAKSHMI HOMES", "ICICN12345678901", "2026-12-06"],
    ["Available balance: Rs. 99,999.00. Your a/c no. XX4321 has been debited with Rs.20,000 towards RAMESH SITE on 04-12-2026.", -2000000, "4321", "RAMESH SITE", "", "2026-12-04"],
    ["Rs.500.00 is debited from your account ending 4321 towards VPA shop@okaxis (ANBU STORES) on 08-12-26. UPI transaction reference no.: 612345678901.", -50000, "4321", "ANBU STORES", "612345678901", "2026-12-08"],
    ["Rs.500.00 has been successfully credited to your HDFC Bank account ending in 4321. Transaction Details: Date: 08-12-26 Sender: LAKSHMI HOMES (VPA: client@okicici) UPI Reference No.: 612345678902", 50000, "4321", "LAKSHMI HOMES", "612345678902", "2026-12-08"],
    ["The amount credited/received is INR 2,50,000.00 in your account xxxx4321 on 08-DEC-2026 on account of NEFT Cr-ICIC0000001-LAKSHMI HOMES-STAGE 2-N700001. Balance in your account is INR 5,00,000.00", 25000000, "4321", "LAKSHMI HOMES", "", "2026-12-08"],
    // ICICI style, from memory
    ["Dear Customer, Your ICICI Bank Account XX321 has been debited with INR 500.00 on 08-Dec-26. Info: UPI-612345678901-ANBU STORES. The Available Balance is INR 9,000.00.", -50000, "321", "ANBU STORES", "612345678901", "2026-12-08"],
    ["Dear Customer, You have made an online IMPS payment of Rs. 5,000.00 towards MURUGAN on Dec 07, 2026 at 04:15 p.m. from your ICICI Bank Savings Account XXXX4321. The Transaction ID is 634212345678.", -500000, "4321", "MURUGAN", "634212345678", "2026-12-07"],
    ["Dear Customer, You have made an online NEFT payment of Rs 5,000.00 to ANBU PAINTS from your Account XXXXXXXX4321 on 08-Dec-26. Reference No. 0123456789.", -500000, "4321", "ANBU PAINTS", "0123456789", "2026-12-08"],
  ])("%s", (t, amount, account, party, ref, date) => expect(readAlert(t, at)).toMatchObject({ kind: "payment", payment: { amount, account, party, ref, date } }));
  it.each([
    "123456 is your OTP for a payment of Rs 500. Do not share it.",
    "Rs 5,000 will be debited from your account XX4321 on 10-12-26 for your SIP.",
    "Your December statement for account XX4321 is ready.",
    "Get a loan of Rs 5,00,000 credited quickly!",
    "You have made a payment of Rs 5,000.00 towards your ICICI Bank Credit Card XX8888 on 08-Dec-26.",
    "You have made an online payment of Rs 500.00 to ANBU from your Account XX4321. It has failed.",
    "If you have made a payment of Rs 500.00 from your Account XX4321 by mistake, call us.",
    "Your payment of Rs 500 from account XX4321 could not be debited.",
  ])("leaves out: %s", (t) => expect(readAlert(t, at).kind).not.toBe("payment"));
  // Many banks, from memory. Amount, account, name and reference must all be right.
  it.each([
    ["Your credit card bill payment: Rs 24,560.00 has been debited from your account XX4321 on 08-12-26 towards SBI CARD. Ref No 612345678901.", -2456000, "4321", "SBI CARD", "612345678901"],
    ["Dear Customer, Your A/C XXXXX105560 has been credited by Rs 50,000.00 on 08/12/26 by transfer from LAKSHMI HOMES. Avl Bal Rs 95,000.00 -SBI", 5000000, "5560", "LAKSHMI HOMES", ""],
    ["Dear Customer, your A/c X5560-debited by Rs.500.0 on 08Dec26 transfer to ANBU STORES Ref No 612345678901. If not done by you call 1800111109 -SBI", -50000, "5560", "ANBU STORES", "612345678901"],
    ["INR 500.00 was debited from your A/c no. XX4321 on 08-12-26 at 16:15:00 IST. Transaction Info: UPI/P2M/612345678901/ANBU STORES. Axis Bank", -50000, "4321", "ANBU STORES", "612345678901"],
    ["A/c *4321 debited Rs. 500.00 on 08-12-26 to ANBU STORES. UPI:612345678901. Not you? SMS BLOCK to 9289592895, Indian Bank", -50000, "4321", "ANBU STORES", "612345678901"],
    ["Rs.500.00 paid thru A/C XX4321 on 08-12-26 16:15:00 to ANBU STORES, UPI Ref 612345678901. If not done, call Canara Bank", -50000, "4321", "ANBU STORES", "612345678901"],
    ["Your A/c XX4321 has been Dr. with Rs 500.00 on 08-12-26 by UPI to ANBU STORES. - Union Bank", -50000, "4321", "ANBU STORES", ""],
    ["Sent Rs.500.00 from Kotak Bank AC X4321 to anbu@ybl on 08-12-26.UPI Ref 612345678901. Not you, kotak.com", -50000, "4321", "anbu", "612345678901"],
    ["You have received Rs 5,000.00 in your account XX4321 from LAKSHMI HOMES on 08-12-26 via NEFT. UTR SBIN12345678901.", 500000, "4321", "LAKSHMI HOMES", "SBIN12345678901"],
    ["Your IDFC FIRST Bank account ending 4321 is debited by INR 500.00 on 08/12/26. Paid to ANBU STORES. New balance is INR 9,000.00", -50000, "4321", "ANBU STORES", ""],
    ["Cheque no. 000123 for Rs 75,000.00 has been cleared from your account XX4321 on 08-12-26.", -7500000, "4321", "Unknown", ""],
    ["Your EMI of Rs 18,500.00 for Loan XX5555 has been debited from your account XX4321 on 08-12-26.", -1850000, "4321", "Unknown", ""],
  ])("any bank: %s", (t, amount, account, party, ref) => expect(readAlert(t, at)).toMatchObject({ kind: "payment", payment: { amount, account, party, ref, date: "2026-12-08" } }));
  it.each([
    "Your HDFC Bank Credit Card ending 8888 statement for December 2026 is ready. Total Amount Due Rs 24,560.00. Minimum Amount Due Rs 1,228.00. Payment Due Date 28-12-2026.",
    "Dear Customer, your ICICI Bank Credit Card XX8888 bill of INR 24,560.00 is due on 28-Dec-26. Pay now to avoid charges. Ignore if already paid.",
    "Payment of Rs 24,560.00 has been credited to your SBI Credit Card ending 8888 on 08-12-26. Thank you.",
    "We have received payment of INR 24,560.00 towards your Axis Bank Credit Card no. XX8888 on 08-12-2026. It has been credited to your card account.",
    "Dear Cardmember, Rs 24,560.00 was credited to your card account ending 8888 on 08-12-26.",
    "Your AutoPay for Credit Card bill of Rs 24,560.00 will be debited from your account XX4321 on 28-12-26.",
    "Refund of Rs 750.00 from AMAZON has been credited to your Credit Card ending 8888 on 08-12-26.",
    "Your purchase of Rs 30,000 on Credit Card XX8888 can be converted to EMI. Processing fee Rs 199 debited to card account XX8888.",
    "Your EMI of Rs 18,500.00 for Loan Account XX5555 is due on 10-12-26. Please keep enough balance in your account.",
    "Rs 18,500.00 has been credited to your Loan Account XX5555 on 08-12-26.",
    "Cashback of Rs 100 can be credited to your account XX4321 when you spend Rs 1,000.",
    "Your e-statement for Account XX4321 for November 2026 is attached. Total debited Rs 3,45,000.00. Total credited Rs 4,00,000.00.",
    "Your account XX4321 balance is Rs 9,000.00 as on 08-12-26.",
    "A collect request of Rs 500.00 from ANBU@ybl is waiting. Your account XX4321 will be debited once you approve.",
    "UPI mandate created for Rs 199.00 to NETFLIX from account XX4321. It will be debited every month.",
  ])("not a bank payment: %s", (t) => expect(readAlert(t, at).kind).toBe("ignore"));
  it("lists wording it has not seen, so nothing goes missing silently", () => expect(readAlert("Transfer of Rs 500.00 done. Account XX4321 used. Paid: ANBU STORES.", at)).toMatchObject({ kind: "unread", why: expect.stringMatching(/new to the app/) }));
  it("leaves out credit cards, and lists debit card payments as not read", () => {
    expect(readAlert("Rs.500.00 is debited from your HDFC Bank RuPay Credit Card ending 8888 towards VPA shop@okaxis on 08-12-26.", at).kind).toBe("ignore");
    expect(readAlert("Thank you for using HDFC Bank Debit Card ending 9999 for Rs 1200.00 at KAVERI HARDWARE on 08-12-2026.", at).kind).toBe("unread");
  });
  it("does not guess when the direction is unclear", () => expect(readAlert("Rs 500.00 credited to beneficiary ANBU a/c no. XX99 from your a/c XX4321 via IMPS on 08-12-26", at).kind).toBe("unread"));
  it("does not count a failed payment", () => expect(readAlert("Rs 500.00 debited from your account XX4321 has failed and will be returned.", at).kind).not.toBe("payment"));
  it("is not put off by standard advice about failed payments", () => expect(readAlert("Rs.500.00 has been debited from account 4321 to VPA a.shop@ybl A SHOP on 08-12-26. If the transaction has failed, the money comes back in 3 days.", at).kind).toBe("payment"));
  it("uses the day it arrived when the date is missing or odd", () => {
    for (const x of ["", " on 01-01-20"]) expect(readAlert(`Rs.900 has been debited from account 4321 to VPA a.b@ybl${x}.`, new Date("2026-12-07T20:00:00Z"))).toMatchObject({ payment: { date: "2026-12-08", amount: -90000 } });
  });
});
const raw = (o: { from?: string; auth?: string[]; id?: string; body?: string; html?: boolean; day?: string } = {}) => [...(o.auth ?? ["mx.google.com; dkim=pass header.i=@hdfcbank.net header.s=x; spf=pass"]).map((a) => `Authentication-Results: ${a}`), `From: Bank <${o.from ?? "alerts@hdfcbank.net"}>`, "To: me@example.com", "Subject: Alert", `Date: ${o.day ?? "08"} Dec 2026 23:00:00 +0530`, `Message-ID: <${o.id ?? "1"}@x>`, `Content-Type: text/${o.html ? "html" : "plain"}; charset=utf-8`, "", o.body ?? "Rs.10 has been debited from account 4321"].join("\r\n");
describe("who sent it", () => {
  it("accepts a bank's signed email", async () => { expect((await readMail(raw())).genuine).toBe(true); expect((await readMail(raw({ from: "a@alerts.hdfc.bank.in", auth: ["mx.google.com; dmarc=pass (p=REJECT) header.from=alerts.hdfc.bank.in"] }))).genuine).toBe(true); });
  it.each([
    ["no check", { auth: [] }],
    ["failed check", { auth: ["mx.google.com; dkim=fail header.i=@hdfcbank.net; dmarc=fail header.from=hdfcbank.net"] }],
    ["signed by someone else", { auth: ["mx.google.com; dkim=pass header.i=@evil.com"] }],
    ["a pass the sender wrote, below the real one", { auth: ["mx.google.com; dkim=none", "mx.google.com; dkim=pass header.i=@hdfcbank.net"] }],
    ["another server's word", { auth: ["evil.com; dkim=pass header.i=@hdfcbank.net"] }],
    ["a look-alike address", { from: "alerts@hdfcbank.net.evil.com", auth: ["mx.google.com; dkim=pass header.i=@hdfcbank.net.evil.com"] }],
    ["a look-alike .bank.in", { from: "a@fakebank.in", auth: ["mx.google.com; dkim=pass header.i=@fakebank.in"] }],
  ])("refuses: %s", async (_, o) => expect((await readMail(raw(o))).genuine).toBe(false));
  it("reads HTML emails", async () => { const x = await readMail(raw({ html: true, body: "<style>p{}</style><p>Dear&nbsp;Customer,</p><p>Rs.<b>42.50</b> has been debited from account <b>4321</b> to VPA a.shop@ybl A SHOP on 08-12-26.</p>" })); expect(readAlert(x.text, x.at)).toMatchObject({ payment: { amount: -4250, party: "A SHOP" } }); });
});
describe("in the books", () => {
  let d: Db, A: s.Actor, B: s.Actor, acc: number, site: number;
  let n = 0;
  const send = async (body: string, a = A) => m.receive(d, a, { ...(await readMail(raw({ id: `t${++n}`, body, day: body.match(/ on (\d\d)-/)?.[1] }))) });
  const upi = (rs: string, vpa: string, ref: string, day = "08-12-26", ac = "4321") => `Rs.${rs} has been debited from account ${ac} to VPA ${vpa} X SHOP on ${day}. Your UPI transaction reference number is ${ref}.`;
  const load = (rows: string) => s.importStatement(d, A, acc, "s.csv", parseStatement(readGrid(new TextEncoder().encode("Date,Description,Debit,Credit\n" + rows))));
  const all = () => s.transactions(d, A), of = async (amount: number) => (await all()).filter((t) => t.amount === amount);
  beforeAll(async () => {
    if (!process.env.DATABASE_URL) process.env.PGLITE_DIR = "memory://";
    d = await db(); const u = Date.now();
    A = await createFirm(d, { firm: "MA", name: "A", email: `ma${u}@x.in`, password: "long-password" }); B = await createFirm(d, { firm: "MB", name: "B", email: `mb${u}@x.in`, password: "long-password" });
    acc = await s.addAccount(d, A, "HDFC 4321"); site = await s.addSite(d, A, "Site");
  }, 30000);
  it("adds a payment once, then the statement confirms it and keeps the explanation", async () => {
    const t = upi("1000.00", "shop@ybl", "611111111111"), mail = await readMail(raw({ id: "same", body: t }));
    expect(await m.receive(d, A, mail)).toBe("added"); expect(await m.receive(d, A, mail)).toBe("known");
    expect(await send(t)).toBe("known"); // a second email about the same payment
    const [p] = await of(-100000); expect(p.emailed).toBe(true);
    await s.explain(d, A, p.id, [{ category: "material", siteId: site, amount: 100000 }]);
    const file = "09/12/2026,UPI-X SHOP-shop@ybl-HDFC0001-611111111111-UPI,1000,\n10/12/2026,UPI-Y-other@ybl-HDFC0001-622222222222-UPI,70,";
    expect(await load(file)).toEqual({ added: 1, duplicates: 1 });
    expect(await of(-100000)).toMatchObject([{ id: p.id, emailed: false, date: "2026-12-09", status: "done", splits: [{ category: "material" }] }]);
    expect(await load(file)).toEqual({ added: 0, duplicates: 2 });
    // Removing that upload puts the emailed payment back to waiting, still explained.
    const up = (await s.imports(d, A)).find((i) => i.new_count === 1)!; expect(up.used).toBe(false);
    await s.undoImport(d, A, up.id);
    expect(await of(-100000)).toMatchObject([{ id: p.id, emailed: true, status: "done" }]); expect(await of(-7000)).toEqual([]);
    expect(await load(file)).toEqual({ added: 1, duplicates: 1 });
  });
  it("knows a late email whose payment is already on the statement", async () => {
    await load("11/12/2026,UPI-Z-z.shop@ybl-HDFC0001-633333333333-UPI,250,");
    expect(await send(upi("250.00", "z.shop@ybl", "633333333333", "11-12-26"))).toBe("known"); expect(await of(-25000)).toHaveLength(1);
  });
  it("keeps two equal payments apart and matches each to its own", async () => {
    await send(upi("300.00", "one@ybl", "644444444441", "12-12-26")); await send(upi("300.00", "two@ybl", "644444444442", "12-12-26"));
    const ids = Object.fromEntries((await of(-30000)).map((t) => [t.ref, t.id])); expect(Object.keys(ids)).toHaveLength(2);
    expect(await load("12/12/2026,UPI-B-two@ybl-H-644444444442-UPI,300,\n12/12/2026,UPI-A-one@ybl-H-644444444441-UPI,300,")).toEqual({ added: 0, duplicates: 2 });
    for (const t of await of(-30000)) expect(t.description).toContain(t.id === ids["644444444441"] ? "one@ybl" : "two@ybl");
  });
  it("adds a genuine second payment of the same amount", async () => {
    await send(upi("80.00", "tea@ybl", "655555555551", "13-12-26"));
    expect(await load("13/12/2026,UPI-T-tea@ybl-H-655555555551-UPI,80,\n13/12/2026,UPI-T-tea@ybl-H-655555555552-UPI,80,")).toEqual({ added: 1, duplicates: 1 });
  });
  it("points out an emailed payment that a newer statement does not show", async () => {
    await send(upi("640.00", "gone@ybl", "666666666661", "14-12-26")); expect((await of(-64000))[0].stray).toBe(false);
    await load("18/12/2026,UPI-Q-q@ybl-H-677777777777-UPI,55,");
    const [t] = await of(-64000); expect(t.stray).toBe(true);
    await expect(m.removeStray(d, A, (await of(-5500))[0].id)).rejects.toThrow(/on a bank statement/);
    await expect(m.removeStray(d, B, t.id)).rejects.toThrow();
    await m.removeStray(d, A, t.id); expect(await of(-64000)).toEqual([]);
  });
  it("keeps the date of an older email that is pasted", async () => {
    const day = new Date(Date.now() - 100 * 864e5).toISOString().slice(0, 10), [y, mo, dd] = day.split("-");
    // The layout of a real HDFC email, with invented details.
    const text = `Dear Customer,\n\nGreetings from HDFC Bank!\n\nRs.313.50 is debited from your account ending 4321 towards VPA Cafe.payu@mairtel (Cafe) on ${dd}-${mo}-${y.slice(2)}.\n\nUPI transaction reference no.: 395500000017.\n\nIf you did not authorize this transaction, please report it immediately at:\na. When in India (Toll free): 1800 258 6161\nc. Or SMS 'BLOCK UPI' to 7308080808.\n\nWarm regards,\nHDFC Bank`;
    expect(await m.pasteMail(d, A, text)).toBe("added"); expect(await m.pasteMail(d, A, text)).toBe("known");
    expect(await of(-31350)).toMatchObject([{ date: day, party: "Cafe", ref: "395500000017" }]);
  });
  it("adds the digits to an account that has none, and brings in what was waiting", async () => {
    const id = await s.addAccount(d, A, "Second bank");
    expect(await m.pasteMail(d, A, "Rs.40.00 is debited from your account ending 7654 towards VPA q700000001@ybl (Corner tea house) on 08-12-26. UPI transaction reference no.: 700000000099.")).toBe("no_account");
    await expect(s.renameAccount(d, B, id, "Stolen 7654")).rejects.toThrow(/Choose a bank account/);
    await expect(s.renameAccount(d, A, id, "Second 1234567890")).rejects.toThrow(/last 4 digits/);
    await s.renameAccount(d, A, id, "Second bank 7654");
    expect(await m.placeWaiting(d, A)).toBe(1);
    expect(await of(-4000)).toMatchObject([{ party: "Corner tea house" }]);
    await d.q("delete from mail_in where firm_id=$1", [A.firmId]);
  });
  it("holds emails for an unknown account until it is added", async () => {
    expect(await send(upi("77.00", "w@ybl", "688888888888", "15-12-26", "9876"))).toBe("no_account"); expect(await of(-7700)).toEqual([]);
    await s.addAccount(d, A, "SBI 9876"); expect(await m.placeWaiting(d, A)).toBe(1); expect(await of(-7700)).toMatchObject([{ account: "SBI 9876" }]);
  });
  it("remembers the vendor across email and statement", async () => {
    await send(upi("91.00", "shop@ybl", "699999999999", "16-12-26")); expect((await of(-9100))[0].suggestion).toMatchObject({ category: "material", siteId: site });
  });
  it("keeps the code safe and firms apart", async () => {
    const code = await m.newMailCode(d, A); expect(await m.mailOwner(d, code)).toMatchObject({ firmId: A.firmId }); expect(await m.mailOwner(d, code.slice(0, -1) + (code.endsWith("A") ? "B" : "A"))).toBeNull();
    const next = await m.newMailCode(d, A); expect(await m.mailOwner(d, code)).toBeNull(); expect(await m.mailOwner(d, next)).not.toBeNull();
    const sup: s.Actor = { id: await addPerson(d, A, "supervisor", "S", `ms${Date.now()}@x.in`, "long-password"), firmId: A.firmId, role: "supervisor" };
    await expect(m.newMailCode(d, sup)).rejects.toThrow(); await expect(m.mails(d, sup)).rejects.toThrow(); await expect(m.pasteMail(d, sup, upi("5", "a@ybl", "612121212121"))).rejects.toThrow();
    expect(await m.mails(d, B)).toEqual([]);
    expect(await m.receive(d, A, { ...(await readMail(raw({ auth: [] }))) })).toBe("refused");
    await m.stopMail(d, A); expect(await m.mailOwner(d, next)).toBeNull();
  });
});
