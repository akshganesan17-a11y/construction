import Link from "next/link";
import { requireOffice } from "@/lib/session";
import { db } from "@/lib/db";
import { accounts, imports } from "@/lib/service";
import { day } from "@/lib/output";
import { Form } from "../../form";
import { undoImportAction } from "../../actions";
import { Upload } from "./upload";
export default async function UploadPage() {
  const u = await requireOffice(), d = await db(), [acc, list] = await Promise.all([accounts(d, u), imports(d, u)]);
  return <><h1>Upload a statement</h1>{acc.length ? <Upload accounts={acc} /> : <p>First <Link href="/setup">add your bank account</Link>.</p>}
    <p className="meta">Uploading the same dates again is safe. Payments already here are skipped.</p>
    {list.length > 0 && <><h2>Past uploads</h2><ul className="list">{list.map((i) => <li key={i.id}><div>{i.file_name}<small>{day(i.day)} · {i.account} · {i.new_count} new of {i.row_count}</small></div>
      {u.role === "owner" && !i.used && <Form quiet action={undoImportAction} button="Remove" confirm={`Remove this upload and its ${i.new_count} payments?`}><input type="hidden" name="id" value={i.id} /></Form>}</li>)}</ul></>}</>;
}
