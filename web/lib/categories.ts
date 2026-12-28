export type Direction = "out" | "in";
/**
 * effect: how the category counts in reports.
 *  spend    - site cost paid (a supplier refund is "in" + spend, so it reduces cost)
 *  received - client money
 *  advance  - site cash handed over; not a cost until explained
 *  neutral  - real money movement, but not site cost or client income
 */
export type Category = { key: string; label: string; dir: Direction; effect: "spend" | "received" | "advance" | "neutral"; site: boolean };

export const CATEGORIES: Category[] = [
  { key: "labour", label: "Labour", dir: "out", effect: "spend", site: true },
  { key: "material", label: "Material", dir: "out", effect: "spend", site: true },
  { key: "subcontractor", label: "Subcontractor", dir: "out", effect: "spend", site: true },
  { key: "site_other", label: "Other site expense", dir: "out", effect: "spend", site: true },
  { key: "advance", label: "Site advance", dir: "out", effect: "advance", site: true },
  { key: "office", label: "Office / overhead", dir: "out", effect: "neutral", site: false },
  { key: "personal", label: "Personal", dir: "out", effect: "neutral", site: false },
  { key: "transfer_out", label: "Own account transfer", dir: "out", effect: "neutral", site: false },
  { key: "cash", label: "Cash withdrawal", dir: "out", effect: "neutral", site: false },
  { key: "loan_out", label: "Loan / EMI", dir: "out", effect: "neutral", site: false },
  { key: "tax", label: "GST / TDS / tax", dir: "out", effect: "neutral", site: false },
  { key: "bank", label: "Bank charges", dir: "out", effect: "neutral", site: false },
  { key: "client_refund", label: "Refund to client", dir: "out", effect: "received", site: true },
  { key: "client", label: "Client payment", dir: "in", effect: "received", site: true },
  { key: "supplier_refund", label: "Refund from supplier", dir: "in", effect: "spend", site: true },
  { key: "advance_return", label: "Site advance returned", dir: "in", effect: "advance", site: true },
  { key: "transfer_in", label: "Own account transfer", dir: "in", effect: "neutral", site: false },
  { key: "owner_in", label: "Owner money added", dir: "in", effect: "neutral", site: false },
  { key: "loan_in", label: "Loan received", dir: "in", effect: "neutral", site: false },
  { key: "other_in", label: "Other money in", dir: "in", effect: "neutral", site: false },
];
export const category = (key: string) => CATEGORIES.find((c) => c.key === key);
