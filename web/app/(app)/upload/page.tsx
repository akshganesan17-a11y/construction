import { requireOffice } from "@/lib/session";
import { db } from "@/lib/db";
import { accounts, imports } from "@/lib/service";
import { day } from "@/lib/output";
import { addAccountAction, undoImportAction } from "../../actions";
import { Empty, Field, PageHead, Row, Rows, Section } from "../../ui/basics";
import { Form } from "../../ui/form";
import { SheetButton, SheetRow } from "../../ui/sheet";
import { count, join } from "../../ui/text";
import { Upload } from "./upload";
export default async function UploadPage() {
  const u = await requireOffice(), d = await db(), [acc, list] = await Promise.all([accounts(d, u), imports(d, u)]);
  return <div className="narrow"><PageHead title="Upload statement">Download it from your bank&rsquo;s website, then choose the file here. Payments already here, or already in from bank emails, are not counted twice.</PageHead>
    {acc.length ? <Upload accounts={acc} /> : <Empty icon="file" title="First, add your bank account" action={<SheetButton variant="primary" label="Add bank account" title="Add bank account"><Form action={addAccountAction} button="Add account"><Field label="Account name" hint="Use only the last 4 digits."><input name="name" placeholder="Indian Bank 4321" required /></Field></Form></SheetButton>}>Just a name and the last 4 digits.</Empty>}
    {list.length > 0 && <Section title="Past uploads"><Rows>{list.map((i) => { const row = { title: i.file_name, meta: join(day(i.day), i.account), end: `${i.new_count} new` }; return u.role === "owner" && !i.used ? <SheetRow key={i.id} row={row} title="Remove this upload?" sub={`${i.file_name} and its ${count(i.new_count, "payment")} will be removed.`}><Form action={undoImportAction} variant="danger" button="Remove upload" busy="Removing…"><input type="hidden" name="id" value={i.id} /></Form></SheetRow> : <Row key={i.id} {...row} />; })}</Rows></Section>}</div>;
}
