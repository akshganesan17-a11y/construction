import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { readPdf } from "../lib/pdf";
import { parseStatement } from "../lib/statement";
const file = (n: string) => new Uint8Array(readFileSync(new URL(`./fixtures/${n}.pdf`, import.meta.url)));
const amount = (n: number) => (150000 + n * 1375) * (n % 7 === 0 ? 10 : -1);

it.each(["plain", "wrap"])("reads every row of the %s layout", async (n) => {
  const p = parseStatement(await readPdf(file(n)));
  expect(p.rows.map((r) => r.amount)).toEqual(Array.from({ length: 36 }, (_, i) => amount(i + 1)));
  expect(p.balanceChecked).toBe(true);
  expect(p.opening).toBe(20000000);
  expect(p.rows[0]).toMatchObject({ date: "2026-11-01", ref: "500000000001", party: "VENDOR B TRADERS" });
  expect(p.rows.map((r) => r.description).join()).not.toMatch(/computer|Page|Narration|Description/);
});
it("says so when the PDF is one payment email", async () => { await expect(readPdf(file("email"))).rejects.toThrow(/about one payment.*Paste an email/); });
it("asks for a password, then opens", async () => {
  await expect(readPdf(file("locked"))).rejects.toThrow(/has a password/);
  await expect(readPdf(file("locked"), "nope")).rejects.toThrow(/not right/);
  expect(parseStatement(await readPdf(file("locked"), "ABCD1234")).rows).toHaveLength(36);
});
it("refuses a PDF whose balance does not add up, and junk", async () => {
  const g = await readPdf(file("broken"));
  expect(() => parseStatement(g)).toThrow(/does not add up/);
  await expect(readPdf(new TextEncoder().encode("%PDF-1.7 junk"))).rejects.toThrow(/could not be read/);
});
