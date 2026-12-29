import { beforeAll, describe, expect, it } from "vitest";
import { readAlert } from "../lib/alert";
import { createFirm } from "../lib/auth";
import { db, type Db } from "../lib/db";
import * as m from "../lib/mail";
import * as s from "../lib/service";
import { parseStatement, readGrid } from "../lib/statement";
const at = new Date("2026-12-08T10:00:00Z");
// Wording as commonly seen, with invented details.
describe("reading texts", () => {
  it.each([
    ["Sent Rs.1250.00\nFrom HDFC Bank A/C *4321\nTo KUMAR STORES\nOn 08/12/26\nRef 612345678901\nNot You?\nCall 18002586161/SMS BLOCK UPI to 7308080808", -125000, "4321", "KUMAR STORES", "612345678901"],
    ["Credit Alert!\nRs.5000.00 credited to HDFC Bank A/c XX4321 on 08-12-26 from VPA lakshmi@okicici (UPI 612345678901)", 500000, "4321", "lakshmi", "612345678901"],
    ["Update! INR 50,000.00 deposited in HDFC Bank A/c XX4321 on 08-DEC-26 for NEFT Cr-ICIC0000001-LAKSHMI HOMES-STAGE 2-N700001.Avl bal INR 90,000.00.", 5000000, "4321", "LAKSHMI HOMES", ""],
    ["IMPS INR 5,000.00\nsent from HDFC Bank A/c XX4321 on 08-12-26\nTo A/c xxxxxxxx9999\nRef-612345678901\nNot you?Call 18002586161", -500000, "4321", "Unknown", "612345678901"],
    ["ICICI Bank Acct XX321 debited for Rs 500.00 on 08-Dec-26; MURUGAN credited. UPI:612345678901. Call 18002662 for dispute.", -50000, "321", "MURUGAN", "612345678901"],
    ["Dear UPI user A/C X4321 debited by 500.0 on date 08Dec26 trf to ANBU STORES Refno 612345678901 -SBI", -50000, "4321", "ANBU STORES", "612345678901"],
  ])("%s", (t, amount, account, party, ref) => expect(readAlert(t, at)).toMatchObject({ kind: "payment", payment: { amount, account, party, ref, date: "2026-12-08" } }));
  it.each(["Bro can you send Rs 500 tomorrow?", "123456 is OTP for txn of Rs.500 at AMAZON on HDFC Bank card", "Alert! Rs.900 spent on HDFC Bank Credit Card x8888 at AMAZON on 08-12-26"])("leaves out: %s", (t) => expect(readAlert(t, at).kind).toBe("ignore"));
});
describe("in the books", () => {
  let d: Db, A: s.Actor, B: s.Actor, acc: number, n = 0;
  const text = (t: string, a = A) => m.receiveSms(d, a, t, at), mail = (t: string) => m.receive(d, A, { id: `x${++n}`, from: "a@hdfcbank.net", subject: "", at, text: t, genuine: true });
  const out = (rs: string, ref = "") => `Sent Rs.${rs} From HDFC Bank A/C *4321 To ANBU STORES On 08/12/26${ref && ` Ref ${ref}`} Not You?`, outMail = (rs: string, ref: string) => `Rs.${rs} is debited from your account ending 4321 towards VPA anbu@ybl (ANBU STORES) on 08-12-26. UPI transaction reference no.: ${ref}.`;
  const inn = (rs: string, ref = "") => `Rs.${rs} credited to HDFC Bank A/c XX4321 on 08-12-26 from VPA c@ybl${ref && ` (UPI ${ref})`}`, innMail = (rs: string, ref: string) => `Rs.${rs} is successfully credited to your account **4321 by VPA c@ybl LAKSHMI on 08-12-26. Your UPI transaction reference number is ${ref}.`;
  const of = async (x: number) => (await s.transactions(d, A)).filter((t) => t.amount === x).length;
  beforeAll(async () => { d = await db(); const u = Date.now(); A = await createFirm(d, { firm: "SA", name: "A", email: `sa${u}@x.in`, password: "long-password" }); B = await createFirm(d, { firm: "SB", name: "B", email: `sb${u}@x.in`, password: "long-password" }); acc = await s.addAccount(d, A, "HDFC 4321"); }, 30000);
  it("adds money out at once, and a repeat does nothing", async () => { expect(await text(out("101.00", "611111111111"))).toBe("added"); expect(await text(out("101.00", "611111111111"))).toBe("known"); expect(await of(-10100)).toBe(1); });
  it("counts a text and an email about one payment once, in any order, with or without a number", async () => {
    expect(await mail(outMail("101.00", "611111111111"))).toBe("known");
    expect(await mail(outMail("102.00", "611111111112"))).toBe("added"); expect(await text(out("102.00"))).toBe("known"); expect(await of(-10200)).toBe(1);
    expect(await text(out("103.00"))).toBe("added"); expect(await mail(outMail("103.00", "611111111113"))).toBe("known"); expect(await of(-10300)).toBe(1);
  });
  it("keeps two real payments of the same amount", async () => {
    await text(out("50.00", "622222222221")); await text(out("50.00", "622222222222")); expect(await mail(outMail("50.00", "622222222222"))).toBe("known"); expect(await mail(outMail("50.00", "622222222221"))).toBe("known"); expect(await mail(outMail("50.00", "622222222223"))).toBe("added"); expect(await of(-5000)).toBe(3);
  });
  it("money in by text waits for a person", async () => {
    expect(await text(inn("50000.00", "633333333331"))).toBe("check"); expect(await of(5000000)).toBe(0);
    const [h] = await m.held(d, A); expect(h.amount).toBe(5000000); await expect(m.answerHeld(d, B, h.id, true)).rejects.toThrow(/already/); expect(await m.held(d, B)).toEqual([]);
    await m.answerHeld(d, A, h.id, true); expect(await of(5000000)).toBe(1); expect(await m.held(d, A)).toEqual([]);
    await text(inn("99999.00", "633333333332")); await m.answerHeld(d, A, (await m.held(d, A))[0].id, false); expect(await of(9999900)).toBe(0); expect(await m.held(d, A)).toEqual([]);
  });
  it("the bank's email or statement confirms it without asking", async () => {
    await text(inn("700.00", "644444444441")); expect(await mail(innMail("700.00", "644444444441"))).toBe("added"); expect(await m.held(d, A)).toEqual([]); expect(await of(70000)).toBe(1);
    expect(await mail(innMail("710.00", "644444444442"))).toBe("added"); expect(await text(inn("710.00", "644444444442"))).toBe("known");
    await text(inn("720.00", "644444444443")); await s.importStatement(d, A, acc, "s.csv", parseStatement(readGrid(new TextEncoder().encode("Date,Description,Debit,Credit\n08/12/2026,UPI-C-c@ybl-H-644444444443-UPI,,720")))); expect(await m.held(d, A)).toEqual([]); expect(await of(72000)).toBe(1);
  });
  it("holds money in for an account added later too", async () => {
    expect(await text(inn("800.00", "655555555551").replace("4321", "9876"))).toBe("no_account"); await s.addAccount(d, A, "SBI 9876"); await m.placeWaiting(d, A); expect(await of(80000)).toBe(0); expect(await m.held(d, A)).toHaveLength(1);
  });
  it("keeps nothing of private messages", async () => { expect(await text("Bro can you send Rs 500 tomorrow?")).toBe("ignored"); expect(await text("You won Rs 50,000! Click here to have it credited")).toBe("ignored"); expect(JSON.stringify(await m.mails(d, A))).not.toMatch(/Bro|won/); });
});
