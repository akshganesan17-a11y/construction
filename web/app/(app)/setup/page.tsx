import { requireOffice } from "@/lib/session";
import { db } from "@/lib/db";
import { accounts, sites } from "@/lib/service";
import { addAccountAction, addPersonAction, resetForAction, addSiteAction, siteActiveAction, userActiveAction } from "../../actions";
import { Field, PageHead, Row, Rows, Section } from "../../ui/basics";
import { Form } from "../../ui/form";
import { SheetButton, SheetRow } from "../../ui/sheet";
import { join } from "../../ui/text";
const ROLE = { owner: "Owner", accountant: "Accountant", supervisor: "Supervisor" };
export default async function Setup() {
  const u = await requireOffice(), d = await db(), owner = u.role === "owner";
  const [ss, acc, people] = await Promise.all([sites(d, u), accounts(d, u), d.q("select id::int, name, email, role, active from app_user where firm_id=$1 order by id", [u.firmId])]);
  return <div className="narrow"><PageHead title="Setup">Your sites, bank accounts and people.</PageHead>
    <Section title="Sites" more={<SheetButton variant="text" icon="plus" label="Add site" title="Add site"><Form action={addSiteAction} button="Add site"><Field label="Site name"><input name="name" placeholder="Velachery villa" required /></Field></Form></SheetButton>}>
      {ss.length ? <Rows>{ss.map((s) => <SheetRow key={s.id} row={{ title: s.name, pill: !s.active && "Closed" }} title={s.name} sub={s.active ? "Close it when the work is finished. Its records stay." : "Reopen it to add payments again."}><Form send={siteActiveAction} variant={s.active ? "danger" : "primary"} button={s.active ? "Close site" : "Reopen site"} done={s.active ? "Site closed" : "Site reopened"}><input type="hidden" name="id" value={s.id} /><input type="hidden" name="active" value={s.active ? "0" : "1"} /></Form></SheetRow>)}</Rows> : <p className="quiet">Add the jobs you are working on now.</p>}</Section>
    <Section title="Bank accounts" more={<SheetButton variant="text" icon="plus" label="Add account" title="Add bank account"><Form action={addAccountAction} button="Add account"><Field label="Account name" hint="Use only the last 4 digits."><input name="name" placeholder="Indian Bank 4321" required /></Field></Form></SheetButton>}>
      {acc.length ? <Rows>{acc.map((a) => <Row key={a.id} title={a.name} />)}</Rows> : <p className="quiet">Add the accounts you pay from.</p>}</Section>
    <Section title="People" more={owner && <SheetButton variant="text" icon="plus" label="Add person" title="Add person" sub="Supervisors see only their own cash."><Form action={addPersonAction} button="Add person"><Field label="Role"><select name="role"><option value="supervisor">Site supervisor</option><option value="accountant">Accountant</option></select></Field><Field label="Name"><input name="name" required /></Field><Field label="Mobile number or email"><input name="email" autoCapitalize="none" required /></Field><Field label="Password for them" hint="At least 10 characters. They can change it later."><input name="password" minLength={10} autoComplete="off" required /></Field></Form></SheetButton>}>
      <Rows>{people.map((p) => { const row = { title: p.name, meta: join(p.email, ROLE[p.role as keyof typeof ROLE]), pill: !p.active && "No access", tone: "warning" as const }; return owner && p.role !== "owner" ? <SheetRow key={p.id} row={row} title={p.name} sub={row.meta}>
        <Form action={resetForAction} button="Set new password" done="New password set. Give it to them."><input type="hidden" name="id" value={p.id} /><Field label="New password" hint="At least 10 characters"><input name="password" minLength={10} autoComplete="off" required /></Field></Form>
        <SheetButton variant="text" label={p.active ? "Remove access" : "Give access back"} title={p.active ? `Remove access for ${p.name}?` : `Give ${p.name} access again?`} sub={p.active ? "They are signed out and cannot sign in. Their records stay." : "They can sign in with their old password."}><Form send={userActiveAction} variant={p.active ? "danger" : "primary"} button={p.active ? "Remove access" : "Give access back"} done={p.active ? "Access removed" : "Access restored"}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="active" value={p.active ? "0" : "1"} /></Form></SheetButton></SheetRow> : <Row key={p.id} {...row} />; })}</Rows></Section></div>;
}
