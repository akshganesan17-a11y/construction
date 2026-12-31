import {datasets} from "@/lib/download";
import {Offline} from "./offline";
import { sites } from "@/lib/service";
import { db } from "@/lib/db";
import { publicKey } from "@/lib/push";
import { requireUser } from "@/lib/session";
import { changePasswordAction, logoutAction, recoveryCodeAction } from "../../actions";
import { Actions, ButtonLink, Button, Field, PageHead, Rows, Section } from "../../ui/basics";
import { Form } from "../../ui/form";
import { Notifications } from "../../ui/notify";
import { SheetRow } from "../../ui/sheet";
export default async function Account() {
  const u = await requireUser(), key = u.role === "supervisor" ? null : await publicKey(await db(), u);
  const active=(await sites(await db(),u)).filter(s=>s.active).map(({id,name})=>({id,name}));
  return <div className="narrow"><PageHead title={u.name}>{u.firm}</PageHead><Rows>
    <SheetRow row={{ title: "Change password", meta: "Signs out your other devices" }} title="Change password"><Form action={changePasswordAction} button="Change password"><Field label="Current password"><input name="old" type="password" autoComplete="current-password" required /></Field><Field label="New password" hint="At least 10 characters"><input name="password" type="password" autoComplete="new-password" minLength={10} required /></Field></Form></SheetRow>
    {u.role === "owner" && <SheetRow row={{ title: "Recovery code", meta: "The only way back in if you forget your password" }} title="Recovery code" sub="Keep it on paper. A new code replaces the old one."><Form keep action={recoveryCodeAction} button="Create recovery code" busy="Creating…" /></SheetRow>}</Rows>
    {u.role !== "owner" && <p className="quiet">If you forget your password, the owner can set a new one in Setup.</p>}
    {u.role==="owner"&&<Section title="Download your data"><p>Full history in CSV, including after expiry. Amounts are in rupees. IDs connect files. Photos are separate.</p>
      <Actions>{Object.keys(datasets).map(key=><ButtonLink key={key} href={"/data?set="+key} away>{key[0].toUpperCase()+key.slice(1)}</ButtonLink>)}</Actions></Section>}
    <Offline profile={{owner:u.firmId+":"+u.id,sites:active,supervisor:u.role==="supervisor",ta:false}}/>
    {key && <Section title="Notifications"><Notifications publicKey={key} /></Section>}
    <form action={logoutAction} data-logout="yes"><Actions><Button type="submit" icon="out">Sign out</Button></Actions></form></div>;
}
