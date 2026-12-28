import { requireOffice } from "@/lib/session";
import { db } from "@/lib/db";
import { payees, sites } from "@/lib/service";
import { balances, bills, cashEntries, today } from "@/lib/cash";
import { voiceOn } from "@/lib/ai";
import { inr } from "@/lib/money";
import { acceptAllAction, cashAction } from "../../actions";
import { Actions, ButtonLink, Empty, Field, Hero, Meter, Row, Rows, Section } from "../../ui/basics";
import { Form } from "../../ui/form";
import { SheetButton } from "../../ui/sheet";
import { Entries } from "../entries";
import { Spend } from "../spend";
export default async function CashPage() {
  const u = await requireOffice(), d = await db();
  const [bs, waiting, recent, ss, open, names] = await Promise.all([balances(d, u), cashEntries(d, u, { pending: true, limit: 200 }), cashEntries(d, u, { limit: 40 }), sites(d, u), bills(d, u), payees(d, u)]);
  const live = bs.filter((b) => b.active), done = recent.filter((c) => c.status !== "cancelled" && c.status !== "pending"), todo = [...waiting.filter((c) => c.kind === "request"), ...waiting.filter((c) => c.kind !== "request")];
  return <><Hero label="Cash with supervisors" value={inr(bs.reduce((t, b) => t + Math.max(b.inHand, 0), 0))} note="What they should still have in hand."><Actions>
    <SheetButton variant={todo.length ? "secondary" : "primary"} icon="plus" label="Add expense" title="Add expense"><Spend sites={ss.filter((s) => s.active)} today={today()} voice={voiceOn()} office names={names} bills={open} /></SheetButton>
    {live.length > 0 && <SheetButton label="Give or take back cash" title="Give or take back cash" sub="Only for notes handed over. For bank and UPI, explain the payment as “Cash to supervisor”."><Form send={cashAction} button="Save" done="Cash recorded"><Field label="What happened?"><select name="kind"><option value="given">I gave cash to a supervisor</option><option value="returned">A supervisor returned cash</option></select></Field><Field label="Supervisor"><select name="person">{live.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
      <Field label="Amount ₹"><input name="amount" inputMode="decimal" required /></Field><Field label="Date"><input type="date" name="date" defaultValue={today()} max={today()} required /></Field><Field label="Note (optional)"><input name="note" maxLength={300} /></Field></Form></SheetButton>}</Actions></Hero>
    <div className="two"><div>
      <Section title={todo.length ? `To check · ${todo.length}` : "To check"}>{todo.length ? <Entries list={todo} decide /> : <p className="quiet">Nothing to check. New expenses from supervisors appear here.</p>}
        {bs.map((b) => { const l = waiting.filter((c) => c.personId === b.id && c.kind === "spent"), sum = inr(l.reduce((t, c) => t + c.amount, 0)); return l.length > 1 && <SheetButton key={b.id} variant="text" label={`Accept all ${l.length} from ${b.name}`} title={`Accept ${sum}?`} sub={`${l.length} expenses from ${b.name}, without opening each one.`}><Form action={acceptAllAction} button={`Accept all ${l.length}`} done={`${sum} accepted`}><input type="hidden" name="person" value={b.id} /><input type="hidden" name="ids" value={l.map((c) => c.id).join()} /></Form></SheetButton>; })}</Section>
    </div><div>
      <Section title="Supervisors">{bs.length ? <Rows>{bs.filter((b) => b.active || b.inHand || b.pending).map((b) => { const used = b.spent + b.pending; return <Row key={b.id} title={b.name} end={inr(Math.abs(b.inHand))} pill={b.inHand < 0 && "You owe them"} tone="warning">{b.given > 0 && <Meter plain pct={(used / b.given) * 100} label={`${Math.min(100, Math.round((used / b.given) * 100))}% explained`} />}<small>{inr(used)} of {inr(b.given)} explained</small></Row>; })}</Rows>
        : <Empty icon="user" title="No supervisors yet" action={<ButtonLink href="/setup">Add a supervisor</ButtonLink>}>Add one to track the cash you hand over.</Empty>}</Section>
      <Section title="Recent">{done.length ? <Entries list={done} /> : <p className="quiet">Checked expenses and cash given will show here.</p>}</Section>
    </div></div></>;
}
