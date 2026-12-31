import { createHash } from "node:crypto";
import type { Db } from "./db";
import type { Actor } from "./service";

/** Short, opaque change marker. Avoid sending audit records to the browser. */
export async function revision(d: Db, u: Actor) {
  const [row] = await d.q(
    `select
    (select max(id) from audit_log where firm_id=$1) as activity,
    (select max(received_at)::text from mail_in where firm_id=$1) as mail,
    (select max(id) from bank_txn where firm_id=$1) as bank,
    (select paid_until::text from firm where id=$1) as paid`,
    [u.firmId],
  );
  return createHash("sha256")
    .update(JSON.stringify([u.firmId, u.id, row]))
    .digest("base64url")
    .slice(0, 24);
}
