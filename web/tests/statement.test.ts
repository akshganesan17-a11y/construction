import { describe, expect, it } from "vitest";
import * as XLSX from "@e965/xlsx";
import { findParty, parseDate, parseStatement, readGrid } from "../lib/statement";
import { inr, parsePaise } from "../lib/money";

const csv = (s: string) => readGrid(new TextEncoder().encode(s));
// Layouts modelled on common Indian bank exports; all data is invented.
const HDFC = `HDFC BANK Statement of account,,,,,,
Account No :,50100012345678,,,,,
Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance
********,********,****,****,****,****,****
01/12/26,UPI-SRI BALAJI STEELS-balajisteels@okhdfc-HDFC0001234-412345678901-UPI,0000412345678901,01/12/26,"42,000.00",,"1,58,000.00"
02/12/26,NEFT CR-ICIC0000001-LAKSHMI HOMES-SITE ADV-N1234567,N1234567,02/12/26,,"3,00,000.50","4,58,000.50"
,CONTINUED LINE,,,,,
STATEMENT SUMMARY :-,,,,,,
Opening Balance,,Debits,Credits,,,
"2,00,000.00",,1,1,,,`;

describe("money", () => {
  it("parses Indian amounts to paise", () => {
    expect(parsePaise("1,23,456.78")).toBe(12345678);
    expect(parsePaise("₹ 42,000")).toBe(4200000);
    expect(parsePaise("500.00 Dr")).toBe(-50000);
    expect(parsePaise("(500.5)")).toBe(-50050);
    expect(parsePaise("1.005")).toBeNull();
    expect(parsePaise("abc")).toBeNull();
    expect(parsePaise("")).toBeNull();
  });
  it("formats in lakhs", () => { expect(inr(12345600)).toBe("₹1,23,456"); expect(inr(-50)).toBe("−₹0.50"); });
});

describe("dates are day-first", () => {
  it.each([["05/12/2026", "2026-12-05"], ["05-12-26", "2026-12-05"], ["5 Dec 2026", "2026-12-05"], ["05-Dec-26", "2026-12-05"], ["2026-12-05", "2026-12-05"], ["05/12/2026 14:22", "2026-12-05"]])("%s", (a, b) => expect(parseDate(a)).toBe(b));
  it("rejects impossible dates", () => { expect(parseDate("31/02/2026")).toBeNull(); expect(parseDate("12/25/2026")).toBeNull(); });
});

describe("statement", () => {
  it("reads an HDFC-style file, skipping headers and footers", () => {
    const p = parseStatement(csv(HDFC));
    expect(p.rows).toHaveLength(2);
    expect([p.moneyOut, p.moneyIn, p.opening, p.closing]).toEqual([4200000, 30000050, 20000000, 45800050]);
    expect(p.balanceChecked).toBe(true);
    expect(p.rows[0].party).toBe("SRI BALAJI STEELS");
    expect(p.rows[1].party).toBe("LAKSHMI HOMES");
    expect(p.rows[1].description).toContain("CONTINUED LINE");
    expect(p.rows[0].description).not.toContain("412345678901");
  });
  it("reads an ICICI-style newest-first file", () => {
    const p = parseStatement(csv(`S No.,Value Date,Transaction Date,Cheque Number,Transaction Remarks,Withdrawal Amount (INR ),Deposit Amount (INR ),Balance (INR )
1,03/12/2026,03/12/2026,-,UPI/412345678902/cement/ramesh@ybl/Axis Bank,100.00,0,900.00
2,02/12/2026,02/12/2026,-,INT CREDIT,0,1000.00,1000.00`));
    expect(p.rows.map((r) => r.amount)).toEqual([100000, -10000]);
  });
  it("reads single amount with Dr/Cr column", () => {
    const p = parseStatement(csv(`Tran Date,Particulars,Amount,Dr/Cr,Balance\n01-12-2026,CASH WDL,500.00,DR,500.00\n02-12-2026,Client,700.00,CR,1200.00`));
    expect(p.rows.map((r) => r.amount)).toEqual([-50000, 70000]);
  });
  it("reads a real xlsx with date and number cells", () => {
    const ws = XLSX.utils.aoa_to_sheet([["Txn Date", "Description", "Ref No", "Debit", "Credit", "Balance"], [new Date(Date.UTC(2026, 11, 5)), "UPI/DR/412345678901/KUMAR/SBIN/kumar@ok/Pay", 412345678901, 1234.1, "", 98765.9]], { UTC: true } as any);
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "S");
    const p = parseStatement(readGrid(new Uint8Array(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }))));
    expect(p.rows[0]).toMatchObject({ date: "2026-12-05", amount: -123410, balance: 9876590, ref: "412345678901", party: "KUMAR" });
  });
  it("stops on a balance break, bad amount, bad date, PDF and unknown columns", () => {
    expect(() => parseStatement(csv(HDFC.replace("4,58,000.50", "4,58,001.50")))).toThrow(/does not add up/);
    expect(() => parseStatement(csv(HDFC.replace("42,000.00", "42,0x0.00")))).toThrow(/not a valid amount/);
    expect(() => parseStatement(csv(HDFC.replace("\n02/12/26", "\n12/25/26")))).toThrow(/not valid/);
    expect(() => readGrid(new TextEncoder().encode("%PDF-1.7"))).toThrow(/PDF/);
    expect(() => parseStatement(csv("a,b\n1,2"))).toThrow(/columns/);
  });
  it("accepts a manual mapping", () => {
    const g = csv(`Foo,Bar,Baz,Qux\n01/12/2026,Rent,100,\n02/12/2026,Client,,250`);
    expect(parseStatement(g, { headerRow: 0, date: 0, description: 1, debit: 2, credit: 3 }).rows.map((r) => r.amount)).toEqual([-10000, 25000]);
  });
  it("keeps identical payments in one file as separate payments", () => {
    const p = parseStatement(csv(`Date,Description,Debit,Credit\n01/12/2026,TEA,50,\n01/12/2026,TEA,50,`));
    expect(new Set(p.rows.map((r) => r.fingerprint)).size).toBe(2);
  });
});

describe("party", () => {
  it("gives the same key for the same UPI handle across formats", () => {
    const a = findParty("UPI-RAMESH K-ramesh@ybl-HDFC0001-412345678901-UPI"), b = findParty("UPI/499999999999/cement/ramesh@ybl/Axis Bank");
    expect(a.partyKey).toBe(b.partyKey);
    expect(a.party).toBe("RAMESH K");
  });
  it("never shows a full phone number", () => expect(findParty("UPI/412345678901/9876543210@ybl").party).not.toContain("9876543210"));
  it("does not learn from an unidentifiable line", () => expect(findParty("ATM WDL 12345").partyKey === "" || findParty("UPI/1234").partyKey === "").toBe(true));
});

it("reads an old .xls file", () => {
  const ws = XLSX.utils.aoa_to_sheet([["Date", "Narration", "Withdrawal Amt.", "Deposit Amt."], ["01/12/26", "RENT", 100.5, null]]);
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "S");
  expect(parseStatement(readGrid(new Uint8Array(XLSX.write(wb, { type: "buffer", bookType: "biff8" })))).rows[0].amount).toBe(-10050);
});
