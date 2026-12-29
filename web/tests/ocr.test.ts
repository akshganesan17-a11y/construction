import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { billFrom } from "../lib/billtext";
import { readPhoto, type Piece } from "../lib/ocr";

const read = async (n: string) => billFrom(await readPhoto(readFileSync(`tests/fixtures/bills/${n}.jpg`)));
// All made up. photo, receipt2, book2 and gst2 are tilted, blurred and badly lit.
it.each([
  ["print", { party: "SRI BALAJI STEELS", billNo: "SB-118", date: "2026-12-08", amount: 3953000, items: "UltraTech Cement 50 bags, TMT Steel 12mm 200 kg" }],
  ["photo", { party: "SRI BALAJI STEELS", billNo: "SB-118", date: "2026-12-08", amount: 3953000, items: expect.stringMatching(/50 bags, TMT Steel 12mm 200 kg$/) }],
  ["hand", { party: "KAVERI HARDWARE", billNo: "247", date: "2026-12-08", amount: 902500, items: "Cement 20 bags, Binding wire 5 kg" }],
  ["tamil", { party: expect.stringMatching(/^முருகன்/), billNo: "552", date: "2026-12-08", amount: 1760000, items: "சிமெண்ட் 20 மூட்டை, மணல் 2 லோடு" }],
  ["receipt2", { party: "ANBU PAINTS & HARDWARE", billNo: "10234", date: "2026-12-05", amount: 1027800, items: "Asian Primer 20L 2, Brush 4 inch 6, Putty 40kg 5" }],
  ["book2", { party: "Murugan Building Materials", billNo: "345", date: "2026-12-03", amount: 4000000, items: "M Sand 2 units, Bricks 3000 nos" }],
  ["gst2", { party: "Chola Cement Agencies Pvt Ltd", billNo: "CCA/26-27/0912", date: "2026-12-01", amount: 4200000, items: "PPC Cement 43 Grade 100 Bags" }],
])("reads the %s bill", async (n, want) => { expect(await read(n)).toEqual(want); }, 40000);

const page = (...lines: string[]) => lines.flatMap((l, y) => l.split("|").map((t, i): Piece => ({ text: t.trim(), sure: 1, x: 100 + i * 200, y: y * 40, w: t.trim().length * 8, h: 20, angle: 0 })));
it("leaves out what is not clear", () => {
  expect(billFrom([])).toEqual({ party: "", billNo: "", date: "", amount: null, items: "" });
  expect(billFrom(page("Shop", "Item | Rate | Amount", "Pipe | 85 | 510", "Sub Total: 510", "Total Qty: 6"))).toMatchObject({ amount: null, items: "Pipe" });
  expect(billFrom(page("Shop", "Item | Qty | Amount", "Pipe | 6 | 500", "Tap | 2 | 300", "800")).amount).toBe(80000); expect(billFrom(page("Shop", "Item | Qty | Amount", "Pipe | 6 | 500", "Tap | 2 | 300", "900")).amount).toBeNull();
  expect(["Total 9,000.0", "Total 21.000.00", "Total Rs. 1,20,500", "Total 450.5"].map((t) => billFrom(page(t)).amount)).toEqual([900000, 2100000, 12050000, 45050]); // as faded print is read
  expect(billFrom(page("Shop", "GSTIN 33ABCDE1234F1Z5", "Ph 9000000001", "Total: ₹1,20,500/-"))).toMatchObject({ billNo: "", date: "", amount: 12050000 });
});
