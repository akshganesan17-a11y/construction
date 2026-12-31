import type { Db } from "./db";
import { csv } from "./register";
import { type Actor, UserError } from "./service";

// Explicit projections exclude passwords, session tokens, mailbox contents and device secrets.
export const datasets = {
  sites: ["site", "id,name,active,client,contract_value,budget,cost_to_finish,estimate_at::text as estimate_date"],
  accounts: ["bank_account", "id,name,balance,balance_at::text as balance_date"],
  payments: [
    "bank_txn",
    "id,account_id,txn_date::text as date,description,ref,party,amount,balance,status,flagged,note",
  ],
  splits: ["allocation", "id,txn_id,site_id,category,amount,person_id,bill_id,payee_id,item,qty,unit"],
  cash: [
    "cash_entry",
    "id,person_id,kind,entry_date::text as date,site_id,category,amount,note,status,reason,bill_id,photo_id,payee_id",
  ],
  bills: [
    "bill",
    "id,kind,party,site_id,category,bill_no,bill_date::text as date,due_date::text as due,amount,note,closed,paid_already,photo_id,payee_id,item,qty,unit,gst_rate,gst,interstate,gstin,hsn",
  ],
  attendance: ["work_day", "id,payee_id,site_id,work_date::text as date,item,count,rate,ot_hours,ot_times,created_by"],
  payees: ["payee", "id,name,kind,old_advance"],
  team: ["app_user", "id,name,role,active"],
  history: ["audit_log", "id,user_id,action,txn_id,detail,at::text as logged_at"],
  stages: ["stage", "id,site_id,kind,name,amount,agreed,bill_id"],
  access: ["site_person", "user_id,site_id", "user_id,site_id"],
  budgets: ["material_budget", "site_id,item,unit,qty,amount", "site_id,item,unit"],
  agreements: ["agreement", "payee_id,site_id,amount,paid_before,hold_pct", "payee_id,site_id"],
  rates: ["day_rate", "payee_id,item,rate", "payee_id,item"],
} as const;
const money = new Set([
  "amount",
  "balance",
  "rate",
  "gst",
  "paid_before",
  "old_advance",
  "contract_value",
  "budget",
  "cost_to_finish",
]);
export function records(d: Db, a: Actor, key: string) {
  if (a.role !== "owner" || !Object.hasOwn(datasets, key)) throw new UserError("Choose an available export.");
  const [table, columns, order = "id"] = datasets[key as keyof typeof datasets];
  const fields = columns.split(",").map((x) => x.split(" as ").at(-1)!);
  const keys = order.split(",");
  const encode = new TextEncoder();
  let last: unknown[] = [];
  return new ReadableStream<Uint8Array>({
    start(c) {
      c.enqueue(encode.encode(csv([fields.map((k) => (money.has(k) ? k + "_inr" : k))]) + "\r\n"));
    },
    async pull(c) {
      const filter = last.length ? "and (" + order + ")>(" + keys.map((_, i) => "$" + (i + 2)).join(",") + ")" : "";
      const rows = await d.q(`select ${columns} from ${table} where firm_id=$1 ${filter} order by ${order} limit 500`, [
        a.firmId,
        ...last,
      ]);
      if (rows.length) {
        const lines = rows.map((r) =>
          fields.map((k) => (r[k] == null ? null : money.has(k) ? Number(r[k]) / 100 : String(r[k]))),
        );
        c.enqueue(encode.encode(csv(lines).slice(1) + "\r\n"));
        last = keys.map((k) => rows[rows.length - 1][k]);
      }
      if (rows.length < 500) c.close();
    },
  });
}
