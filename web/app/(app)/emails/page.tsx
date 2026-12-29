import { requireOffice } from "@/lib/session";
import { db } from "@/lib/db";
import { held, mailLink, mails } from "@/lib/mail";
import { networkInterfaces } from "node:os";
import { headers } from "next/headers";
import { inr } from "@/lib/money";
import { addAccountAction, heldAction, mailCodeAction, pasteMailAction, stopMailAction } from "../../actions";
import { Actions, Empty, Facts, Field, Notice, PageHead, Row, Rows, Section, type Tone } from "../../ui/basics";
import { Form } from "../../ui/form";
import { SheetButton, SheetRow } from "../../ui/sheet";
import { join, nice, shortDay } from "../../ui/text";
import { Fresh } from "../fresh";
const PILL: Record<string, [string, Tone]> = { added: ["Added", "success"], known: ["Already here", "info"], no_account: ["Add account", "warning"], unread: ["Not read", "warning"], check: ["Check", "warning"] };
const since = (s: number) => (s < 90 ? "just now" : s < 5400 ? `${Math.round(s / 60)} minutes ago` : s < 129600 ? `${Math.round(s / 3600)} hours ago` : `${Math.round(s / 86400)} days ago`);
export default async function Emails() {
  const u = await requireOffice(), d = await db(), owner = u.role === "owner"; await held(d, u);
  const [link, list] = await Promise.all([mailLink(d, u), mails(d, u)]);
  const quiet = link?.ago != null && link.ago > 86400;
  const Connect = ({ again }: { again?: boolean }) => <SheetButton variant={again ? "text" : "primary"} label={again ? "Make a new code" : "Connect bank emails"} title={again ? "Make a new code?" : "Connect bank emails"} sub={again ? "The old code stops working at once." : "Make a code, then give it to the small helper that watches your mailbox."}>
    <Notice tone="info">Only real emails from Indian banks are used. The app never sees your email password, and other emails are not kept.</Notice>
    <Form action={mailCodeAction} button="Make code" busy="Making…" keep><p>Copy the code when it appears. It is shown once. Anyone who has it can add payments here, so keep it private.</p><p>The steps for your laptop and for Gmail are in MAIL.md.</p></Form></SheetButton>;
  const host = (await headers()).get("host") ?? "", here = /^(localhost|127\.)/.test(host), wifi = here ? Object.values(networkInterfaces()).flat().flatMap((n) => (n?.family === "IPv4" && !n.internal ? [n.address] : [])).filter((x) => /^(192\.168|10|172)\./.test(x)).sort((x, y) => y.localeCompare(x))[0] : "";
  const address = here ? `http://${wifi || "your-laptop-address"}:${host.split(":")[1] ?? "3000"}/sms` : `${/^[\d.]+(:|$)/.test(host) ? "http" : "https"}://${host}/sms`;
  const Texts = <SheetButton variant="text" label="Connect bank SMS" title="Connect bank SMS" sub="Your iPhone passes each bank message to this app."><Notice tone="info">In the Shortcuts app, make an automation for messages that contain “Rs”. It sends the message to the address below with your private code. The steps are in SMS.md.</Notice>
    <Field label="Address to send to"><input readOnly value={address} /></Field>{here && <p className="quiet">The phone and this laptop must be on the same Wi-Fi.</p>}<p className="quiet">Use the same code as for bank emails. If you no longer have it, make a new one and change it in both places.</p></SheetButton>;
  const Paste = <SheetButton label="Paste an email" title="Paste an email" sub="To try your bank’s wording, or add one that was missed."><Form action={pasteMailAction} button="Read email" busy="Reading…"><Field label="Email text" hint="Copy the whole email from your bank."><textarea name="text" rows={8} maxLength={20000} required /></Field></Form></SheetButton>;
  return <div className="narrow"><Fresh /><PageHead title="Bank emails">Payments arrive by themselves when your bank emails or texts you. Your statement checks them later.</PageHead>
    {!link ? <Actions>{owner ? <Connect /> : <Notice tone="info">Ask the owner to connect bank emails.</Notice>}{Paste}{owner && Texts}</Actions>
      : <><Notice tone={quiet ? "warning" : link.last ? "success" : "info"}>{link.last ? `Connected. The helper last sent something ${since(link.ago!)}.${quiet ? " Check that it is still running." : ""}` : "Code made. Waiting for the first email."}</Notice><Actions>{Paste}{owner && Texts}{owner && <Connect again />}{owner && <SheetButton variant="text" label="Disconnect" title="Disconnect bank emails?" sub="New payments stop coming in. Everything already here stays."><Form action={stopMailAction} variant="danger" button="Disconnect" busy="Disconnecting…" /></SheetButton>}</Actions></>}
    {link && <Rows><Row href="/account" title="Get asked on your phone" meta="A notification soon after each payment" /></Rows>}
    <Section title="Latest emails and texts">{list.length ? <Rows>{list.map((m) => {
      const [pill, tone] = PILL[m.status], paid = m.amount !== null && <span className={m.amount > 0 ? "in" : ""}>{m.amount > 0 && "+"}{inr(Math.abs(m.amount))}</span>;
      const row = { title: m.party && m.party !== "Unknown" ? nice(m.party) : m.subject || (m.sender === "SMS" ? "Bank text" : "Bank email"), meta: join(shortDay(m.day), m.sender === "SMS" && "SMS", m.account && `Account ${m.account}`), end: paid, pill, tone };
      return m.status === "unread" ? <SheetRow key={m.id} row={row} title="This message was not read" sub={m.why}><Notice tone="info">Nothing was added. The payment will come in with your next statement.</Notice><Facts items={[["From", m.sender], ["Subject", m.subject]]} />{m.body && <p className="quiet">{m.body}</p>}</SheetRow>
        : m.status === "check" ? <SheetRow key={m.id} row={row} title={inr(m.amount!)} sub={`Received${m.party && m.party !== "Unknown" ? ` from ${nice(m.party)}` : ""}, says a text message`}><Notice tone="warning">Anyone can send a message like this. Open your bank app and look for this money before you add it.</Notice><Form send={heldAction} button="It is in my bank, add it"><input type="hidden" name="id" value={m.id} /><input type="hidden" name="real" value="1" /></Form>
          <SheetButton variant="text" label="It is not in my bank" title="Remove this message?" sub="It will not be added."><Form send={heldAction} variant="danger" button="Remove"><input type="hidden" name="id" value={m.id} /></Form></SheetButton></SheetRow>
        : m.status === "no_account" ? <SheetRow key={m.id} row={row} title={`Add account ${m.account}`} sub="This message is about an account that is not here yet, or that matches two accounts. If you already have this account under another name, add these digits to it in Setup instead."><Form action={addAccountAction} button="Add account"><Field label="Account name" hint="Keep these last digits in the name. They link emails to the account."><input name="name" defaultValue={`Bank ${m.account}`} required /></Field></Form></SheetRow>
        : <Row key={m.id} {...row} href={m.status === "added" ? "/explain" : undefined} />; })}</Rows> : <Empty icon="mail" title="No bank emails yet">They show up here within a minute or so of your bank sending them.</Empty>}</Section></div>;
}
