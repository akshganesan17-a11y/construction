import { requireOffice } from "@/lib/session";
import { db } from "@/lib/db";
import { mailLink, mails } from "@/lib/mail";
import { inr } from "@/lib/money";
import { addAccountAction, mailCodeAction, pasteMailAction, stopMailAction } from "../../actions";
import { Actions, Empty, Facts, Field, Notice, PageHead, Row, Rows, Section, type Tone } from "../../ui/basics";
import { Form } from "../../ui/form";
import { SheetButton, SheetRow } from "../../ui/sheet";
import { join, nice, shortDay } from "../../ui/text";
import { Fresh } from "../fresh";
const PILL: Record<string, [string, Tone]> = { added: ["Added", "success"], known: ["Already here", "info"], no_account: ["Add account", "warning"], unread: ["Not read", "warning"] };
const since = (s: number) => (s < 90 ? "just now" : s < 5400 ? `${Math.round(s / 60)} minutes ago` : s < 129600 ? `${Math.round(s / 3600)} hours ago` : `${Math.round(s / 86400)} days ago`);
export default async function Emails() {
  const u = await requireOffice(), d = await db(), owner = u.role === "owner", [link, list] = await Promise.all([mailLink(d, u), mails(d, u)]);
  const quiet = link?.ago != null && link.ago > 86400;
  const Connect = ({ again }: { again?: boolean }) => <SheetButton variant={again ? "text" : "primary"} label={again ? "Make a new code" : "Connect bank emails"} title={again ? "Make a new code?" : "Connect bank emails"} sub={again ? "The old code stops working at once." : "Make a code, then give it to the small helper that watches your mailbox."}>
    <Notice tone="info">Only real emails from Indian banks are used. The app never sees your email password, and other emails are not kept.</Notice>
    <Form action={mailCodeAction} button="Make code" busy="Making…" keep><p>Copy the code when it appears. It is shown once. Anyone who has it can add payments here, so keep it private.</p><p>The steps for your laptop and for Gmail are in MAIL.md.</p></Form></SheetButton>;
  const Paste = <SheetButton label="Paste an email" title="Paste an email" sub="To try your bank’s wording, or add one that was missed."><Form action={pasteMailAction} button="Read email" busy="Reading…"><Field label="Email text" hint="Copy the whole email from your bank."><textarea name="text" rows={8} maxLength={20000} required /></Field></Form></SheetButton>;
  return <div className="narrow"><Fresh /><PageHead title="Bank emails">Payments arrive by themselves when your bank emails you. Your statement checks them later.</PageHead>
    {!link ? <Actions>{owner ? <Connect /> : <Notice tone="info">Ask the owner to connect bank emails.</Notice>}{Paste}</Actions>
      : <><Notice tone={quiet ? "warning" : link.last ? "success" : "info"}>{link.last ? `Connected. The helper last sent something ${since(link.ago!)}.${quiet ? " Check that it is still running." : ""}` : "Code made. Waiting for the first email."}</Notice><Actions>{Paste}{owner && <Connect again />}{owner && <SheetButton variant="text" label="Disconnect" title="Disconnect bank emails?" sub="New payments stop coming in. Everything already here stays."><Form action={stopMailAction} variant="danger" button="Disconnect" busy="Disconnecting…" /></SheetButton>}</Actions></>}
    {link && <Rows><Row href="/account" title="Get asked on your phone" meta="A notification soon after each payment" /></Rows>}
    <Section title="Latest emails">{list.length ? <Rows>{list.map((m) => {
      const [pill, tone] = PILL[m.status], paid = m.amount !== null && <span className={m.amount > 0 ? "in" : ""}>{m.amount > 0 && "+"}{inr(Math.abs(m.amount))}</span>;
      const row = { title: m.party && m.party !== "Unknown" ? nice(m.party) : m.subject || "Bank email", meta: join(shortDay(m.day), m.account && `Account ${m.account}`), end: paid, pill, tone };
      return m.status === "unread" ? <SheetRow key={m.id} row={row} title="This email was not read" sub={m.why}><Notice tone="info">Nothing was added. The payment will come in with your next statement.</Notice><Facts items={[["From", m.sender], ["Subject", m.subject]]} />{m.body && <p className="quiet">{m.body}</p>}</SheetRow>
        : m.status === "no_account" ? <SheetRow key={m.id} row={row} title={`Add account ${m.account}`} sub="This email is about an account that is not here yet, or that matches two accounts. If you already have this account under another name, add these digits to it in Setup instead."><Form action={addAccountAction} button="Add account"><Field label="Account name" hint="Keep these last digits in the name. They link emails to the account."><input name="name" defaultValue={`Bank ${m.account}`} required /></Field></Form></SheetRow>
        : <Row key={m.id} {...row} href={m.status === "added" ? "/explain" : undefined} />; })}</Rows> : <Empty icon="mail" title="No bank emails yet">They show up here within a minute or so of your bank sending them.</Empty>}</Section></div>;
}
