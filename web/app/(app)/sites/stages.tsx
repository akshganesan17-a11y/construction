import type { Position } from "@/lib/cash";
import { inr } from "@/lib/money";
import { askText, extraText } from "@/lib/output";
import type { Stage } from "@/lib/stages";
import { agreeStageAction, askStageAction, removeStageAction, stageAction, usualStagesAction } from "../../actions";
import { ButtonLink, Actions, Facts, Field, Notice, Row, Rows, Section } from "../../ui/basics";
import { Form } from "../../ui/form";
import { SheetButton, SheetRow } from "../../ui/sheet";
import { join, share, shortDay } from "../../ui/text";
import { GstFields } from "../gst/fields";
/** What the client pays, and when. Asking makes a client bill; their bank payment settles it. */
export function Stages({ firm, p, list, today }: { firm: string; p: Position; list: Stage[]; today: string }) {
  const planned = list.filter((s) => s.kind === "stage"), sum = planned.reduce((t, s) => t + s.amount, 0), total = (p.contract ?? 0) + p.extra;
  const add = (kind: Stage["kind"]) => <SheetButton variant="text" icon="plus" label={kind === "extra" ? "Add extra work" : "Add stage"} title={kind === "extra" ? "Add extra work" : "Add stage"} sub={kind === "extra" ? "Work outside the contract that the client pays for." : "A part of the contract the client pays when it is finished."}>
    <Form action={stageAction} button={kind === "extra" ? "Add extra work" : "Add stage"}><input type="hidden" name="site" value={p.id} /><input type="hidden" name="kind" value={kind} /><Field label={kind === "extra" ? "What is the extra work?" : "Which stage?"}><input name="name" maxLength={80} placeholder={kind === "extra" ? "One more bathroom" : "Roof slab finished"} required /></Field><Field label="Amount ₹, including GST"><input name="amount" inputMode="decimal" required /></Field>{kind === "extra" && <Field label="Did the client agree?" hint="It is counted only after the client says yes."><select name="agreed" defaultValue="0"><option value="0">Not yet</option><option value="1">Yes</option></select></Field>}</Form></SheetButton>;
  const remove = (s: Stage) => <SheetButton variant="text" label={s.kind === "extra" ? "Remove extra work" : "Remove stage"} title={s.kind === "extra" ? "Remove extra work?" : "Remove stage?"} sub={s.name}><Form action={removeStageAction} variant="danger" button="Remove"><input type="hidden" name="id" value={s.id} /></Form></SheetButton>;
  const One = (s: Stage) => s.state === "paid" ? <Row key={s.id} title={s.name} meta={s.left > 0 ? `${inr(s.left)} not tracked any more` : s.date && `Asked ${shortDay(s.date)}`} end={inr(s.amount - s.left)} pill="Paid" tone="success" />
    : <SheetRow key={s.id} row={{ title: s.name, meta: !s.agreed ? "Not counted yet" : s.state === "asked" ? join(`Asked ${shortDay(s.date!)}`, s.due && `Due ${shortDay(s.due)}`) : "Not finished yet", end: inr(s.left), pill: !s.agreed ? "Client’s yes needed" : s.state === "asked" && (s.due && s.due < today ? "Late" : "Waiting"), tone: s.due && s.due < today ? "error" : "warning" }} title={s.name} sub={join(p.name, inr(s.left))}>
      {!s.agreed ? <><Actions><ButtonLink href={share(extraText(firm, p.client, p.name, s.name, s.amount))}>Ask on WhatsApp</ButtonLink></Actions><Form action={agreeStageAction} button="Client said yes"><input type="hidden" name="id" value={s.id} /></Form>{remove(s)}</> : s.state === "asked" ? <><Notice tone="info">When the client pays, explain that bank payment and pick this bill. The stage is then marked paid.</Notice><Actions><ButtonLink variant="primary" href={share(askText(firm, p.client, p.name, s.name, s.left, s.due))}>Remind on WhatsApp</ButtonLink></Actions></>
        : <><Form action={askStageAction} button="Finished, client owes this"><input type="hidden" name="id" value={s.id} /><Field label="Client"><input name="client" defaultValue={p.client} maxLength={80} required /></Field><Field label="Due date (optional)"><input type="date" name="due" min={today} /></Field><GstFields /></Form>
          {remove(s)}</>}</SheetRow>;
  const extras = list.filter((s) => s.kind === "extra"), waiting = extras.filter((s) => !s.agreed).reduce((t, s) => t + s.amount, 0);
  return <><Section title="Client stages">
    {total > 0 && <Facts items={[p.contract !== null && ["Contract", inr(p.contract)], p.extra > 0 && ["Extra work", inr(p.extra)], ["Received", `−${inr(p.received)}`], [total < p.received ? "Received over" : "Still to come from client", inr(Math.abs(total - p.received)), "total"]]} />}
    {p.contract !== null && planned.length > 0 && sum !== p.contract && <Notice tone="warning">The stages add up to {inr(sum)}, {inr(Math.abs(p.contract - sum))} {sum < p.contract ? "less" : "more"} than the contract.</Notice>}
    {planned.length > 0 ? <Rows>{planned.map(One)}</Rows> : <p className="quiet">Split the contract into stages, and ask for each payment when that work is finished.</p>}
    {!planned.length && p.contract !== null && p.contract > 0 && <Form action={usualStagesAction} variant="secondary" button="Use 5 usual stages"><input type="hidden" name="site" value={p.id} /></Form>}{add("stage")}</Section>
    <Section title="Extra work">{extras.length > 0 ? <Rows>{extras.map(One)}</Rows> : <p className="quiet">Nothing extra yet.</p>}{waiting > 0 && <p className="quiet">{inr(waiting)} is waiting for the client’s yes, so it is not in the total.</p>}{add("extra")}</Section></>;
}
