import { addBill } from "./cash";
import type { Db } from "./db";
import { parsePaise } from "./money";
import { type Actor, sites, office, UserError } from "./service";
import { parseDate, readGrid } from "./statement";

/** Import only outstanding invoices. All rows commit together or none do. */
export async function importBills(d: Db, a: Actor, bytes: Uint8Array) {
  office(a);
  const [head, ...data] = readGrid(bytes);
  if (!data.length || data.length > 1000) throw new UserError("Choose a sheet with 1 to 1,000 unpaid bills.");
  const clean = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  const columns = head.map(clean);
  const index = (...keys: string[]) => columns.findIndex((x) => keys.includes(x));
  const required = {
    site: index("site", "project", "sitename"),
    party: index("party", "vendor", "supplier", "client", "partyname"),
    date: index("billdate", "date", "invoicedate"),
    bill: index("billno", "billnumber", "invoiceno", "invoicenumber"),
    amount: index("amount", "total", "amountinr", "totalamount"),
    kind: index("kind", "type"),
  };
  const missing = Object.entries(required)
    .filter(([, v]) => v < 0)
    .map(([k]) => k);
  if (missing.length) throw new UserError("Missing columns: " + missing.join(", ") + ". Check the template.");
  const projects = (await sites(d, a)).filter((x) => x.active);
  return d.tx(async (q) => {
    const tx: Db = { q, tx: (fn) => fn(q) };
    for (const [i, row] of data.entries()) {
      const cell = (...names: string[]) => row[index(...names)] || "";
      try {
        const site = projects.find((s) => s.name === row[required.site]);
        if (!site) throw new UserError("Use the exact name of an active site.");
        const due = cell("due", "duedate"),
          gst = cell("gst", "gstamount"),
          kind = row[required.kind]?.toLowerCase(),
          billNo = row[required.bill];
        if (!billNo || billNo.length > 40) throw new UserError("Enter a bill number up to 40 characters.");
        if (!["payable", "receivable"].includes(kind)) throw new UserError("Type must be payable or receivable.");
        const tax = cell("taxtype").toLowerCase();
        if (gst && !["local", "igst"].includes(tax)) throw new UserError("Use local or IGST as the tax type.");
        await addBill(tx, a, {
          kind,
          siteId: site.id,
          billNo,
          party: row[required.party] || "",
          amount: parsePaise(row[required.amount]) ?? 0,
          date: parseDate(row[required.date] || "") || "",
          due: due ? parseDate(due) || "invalid" : "",
          category: cell("category").toLowerCase(),
          note: [cell("stage"), cell("note")].filter(Boolean).join(", "),
          item: cell("material", "item"),
          qty: Number(cell("qty", "quantity")),
          unit: cell("unit"),
          gstRate: gst && parsePaise(gst) !== 0 ? "mixed" : "",
          gst: gst ? (parsePaise(gst) ?? NaN) : null,
          gstin: cell("gstin"),
          interstate: tax === "igst",
          hsn: cell("hsn", "sac", "hsnsac"),
        });
      } catch (e) {
        if (e instanceof UserError) throw new UserError("Row " + (i + 2) + ": " + e.message + " No rows imported.");
        throw e;
      }
    }
    return data.length;
  });
}
