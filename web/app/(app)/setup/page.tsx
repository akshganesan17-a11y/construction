import { requireOffice } from "@/lib/session";
import { db } from "@/lib/db";
import { accounts, sites } from "@/lib/service";
import { Form } from "../../form";
import { addAccountAction, addPersonAction, resetForAction, addSiteAction, siteActiveAction, userActiveAction } from "../../actions";
export default async function Setup() {
  const u = await requireOffice(), d = await db();
  const [ss, acc, people] = await Promise.all([sites(d, u), accounts(d, u), d.q("select id::int, name, email, role, active from app_user where firm_id=$1 order by id", [u.firmId])]);
  return <><h1>Setup</h1><div className="cols three">
    <section className="card"><h2>Sites</h2><ul className="list">{ss.map((s) => <li key={s.id}><div>{s.name}{!s.active && <small>Closed</small>}</div><form action={siteActiveAction}><input type="hidden" name="id" value={s.id} /><input type="hidden" name="active" value={s.active ? "0" : "1"} /><button className="link">{s.active ? "Close" : "Reopen"}</button></form></li>)}</ul>
      <Form action={addSiteAction} button="Add site"><label>Site name<input name="name" placeholder="Velachery villa" required /></label></Form></section>
    <section className="card"><h2>Bank accounts</h2><ul className="list">{acc.map((a) => <li key={a.id}>{a.name}</li>)}</ul>
      <Form action={addAccountAction} button="Add account"><label>Account name<input name="name" placeholder="Indian Bank 4321" required /><small>Use only the last 4 digits.</small></label></Form></section>
    <section className="card"><h2>People</h2><ul className="list">{people.map((p) => <li key={p.id}><div>{p.name}<small>{p.email} · {{ owner: "Owner", accountant: "Accountant", supervisor: "Supervisor" }[p.role as string]}{!p.active && " · No access"}</small></div>{u.role === "owner" && p.role !== "owner" && <details className="more"><summary>Change</summary>
        <form action={userActiveAction}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="active" value={p.active ? "0" : "1"} /><button className="link">{p.active ? "Remove access" : "Restore access"}</button></form>
        <Form action={resetForAction} button="Set new password"><input type="hidden" name="id" value={p.id} /><label>New password<input name="password" minLength={10} autoComplete="off" required /></label></Form></details>}</li>)}</ul>
      {u.role === "owner" && <Form action={addPersonAction} button="Add person"><label>Role<select name="role"><option value="supervisor">Site supervisor</option><option value="accountant">Accountant</option></select></label><label>Name<input name="name" required /></label><label>Mobile number or email<input name="email" autoCapitalize="none" required /></label><label>Password for them<input name="password" minLength={10} autoComplete="off" required /><small>At least 10 characters. They can change it later.</small></label></Form>}</section></div></>;
}
