export type Direction = "out" | "in";
/**
 * effect: how the category counts in reports.
 *  spend    - site cost paid (a supplier refund is "in" + spend, so it reduces cost)
 *  received - client money
 *  advance  - cash handed to a supervisor; not a cost until they say what it bought
 *  neutral  - real money movement, but not site cost or client income
 */
export type Category = { key: string; label: string; dir: Direction; effect: "spend" | "received" | "advance" | "neutral"; site: boolean; person?: boolean };

export const CATEGORIES: Category[] = [
  { key: "labour", label: "Labour", dir: "out", effect: "spend", site: true },
  { key: "material", label: "Material", dir: "out", effect: "spend", site: true },
  { key: "subcontractor", label: "Subcontractor", dir: "out", effect: "spend", site: true },
  { key: "site_other", label: "Other site expense", dir: "out", effect: "spend", site: true },
  { key: "advance", label: "Cash to supervisor", dir: "out", effect: "advance", site: false, person: true },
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
  { key: "advance_return", label: "Returned by supervisor", dir: "in", effect: "advance", site: false, person: true },
  { key: "transfer_in", label: "Own account transfer", dir: "in", effect: "neutral", site: false },
  { key: "owner_in", label: "Owner money added", dir: "in", effect: "neutral", site: false },
  { key: "loan_in", label: "Loan received", dir: "in", effect: "neutral", site: false },
  { key: "other_in", label: "Other money in", dir: "in", effect: "neutral", site: false },
];
export const category = (key: string) => CATEGORIES.find((c) => c.key === key);
/** What cash can be spent on. */
export const CASH_CATEGORIES = CATEGORIES.filter((c) => c.dir === "out" && (c.effect === "spend" || c.key === "office"));
export const COSTS = CATEGORIES.filter((c) => c.dir === "out" && c.effect === "spend");

/** What else is worth knowing about a payment. All of it is optional. `items` are offered until the firm has its own. */
export type Detail = { payee?: string; who?: string; item: string; items: string[]; /** Suggested while typing a new one, so the buttons stay few. */ also?: string[]; qty?: boolean; /** Work is often done for a price agreed at the start. */ agreed?: boolean };
export const DETAILS: Record<string, Detail> = {
  labour: { payee: "Who did the work?", who: "Workers", item: "What type of labour?", items: ["Mason", "Helper", "Carpenter", "Bar bender", "Electrician", "Plumber", "Painter"], also: ["Welder", "Tile layer", "Site engineer", "Foreman", "Scaffolder", "Concrete finisher", "Roofer", "Steel fixer", "Shuttering carpenter", "Machine operator", "Driver", "Fitter", "Fabricator", "Glazier", "Waterproofer", "Plasterer", "Surveyor", "Watchman", "Cleaner", "Gardener", "Stone cutter", "Grinder", "Polisher", "Ceiling installer", "HVAC technician", "Duct fitter", "Rigger", "Paver"], agreed: true },
  material: { payee: "Which vendor?", who: "Vendors", item: "Which material?", items: ["Cement", "Steel", "M-sand", "Bricks", "Jelly", "Tiles", "Paint"], qty: true },
  subcontractor: { payee: "Which subcontractor?", who: "Subcontractors", item: "What type of work?", items: ["Civil", "Electrical", "Plumbing", "Painting", "Tiling", "Carpentry"], agreed: true },
  site_other: { item: "What was it?", items: ["Transport", "Machine rent", "Diesel", "Food", "Permit"] },
  office: { item: "What was it?", items: ["Rent", "Salary", "Phone", "Travel", "Electricity bill"] },
};
export const UNITS = ["bags", "kg", "tonnes", "loads", "units", "cft", "sq ft", "pieces", "boxes", "litres", "metres"];
/** The unit these are usually bought in. */
export const USUAL_UNIT: Record<string, string> = { cement: "bags", steel: "kg", "m-sand": "units", jelly: "units", bricks: "pieces", tiles: "sq ft", paint: "litres" };
