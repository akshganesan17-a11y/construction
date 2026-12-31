
import { ButtonLink } from "../../ui/basics";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { db } from "@/lib/db";
import { payees, sites } from "@/lib/service";
import { balances, cashEntries, today } from "@/lib/cash";
import { firstDay, work } from "@/lib/wages";
import { voiceOn } from "@/lib/ai";
import { inr } from "@/lib/money";
import { cashAction } from "../../actions";
import { Actions, Empty, Field, Hero, Section } from "../../ui/basics";
import { Form } from "../../ui/form";
import { SheetButton } from "../../ui/sheet";
import { Entries } from "../entries";
import { Mark } from "../mark";
import { LanguageButton } from "../nav";
import { Say } from "../../ui/locale";
import { Spend } from "../spend";
export default async function My() {
  const u = await requireUser();
  if (u.role !== "supervisor") redirect("/");
  const d = await db(), [[b], all, ss, names, past] = await Promise.all([balances(d, u), cashEntries(d, u, { limit: 60 }), sites(d, u), payees(d, u), work(d, u)]), list = all.filter((c) => c.status !== "cancelled"), live = ss.filter((s) => s.active), bare = list.filter((c) => c.kind === "spent" && !c.photoId && c.category === "material" && (c.status === "ok" || c.status === "pending"));
  return <><Actions><LanguageButton /></Actions><Hero label={b.inHand < 0 ? "The owner owes you" : "Cash in hand"} value={inr(Math.abs(b.inHand))} note={<Say en={`Received ${inr(b.given)}, spent ${inr(b.spent + b.pending)}.${b.pending > 0 ? ` ${inr(b.pending)} is waiting for the owner to check.` : ""}`} ta={`பெற்றது ${inr(b.given)}, செலவு ${inr(b.spent + b.pending)}, ஒப்புதலுக்கு ${inr(b.pending)}`} />}><Actions>
    <SheetButton variant="primary" icon="plus" label="Add expense" title="Add expense"><Spend sites={ss.filter((s) => s.active)} today={today()} voice={voiceOn()} names={names} sender={u.firmId + ":" + u.id} /></SheetButton>
    {live.length > 0 && <SheetButton icon="calendar" label="Mark workers" title="Who worked?"><Mark sites={live.map((s) => ({ id: s.id, name: s.name }))} today={today()} first={firstDay(u)} past={past} names={names.filter((n) => n.kind === "labour").map((n) => n.name)} /></SheetButton>}
    <SheetButton label="Ask for cash" title="Ask for cash"><Form send={cashAction} button="Send request" busy="Sending…" done="Request sent"><input type="hidden" name="kind" value="request" /><input type="hidden" name="date" value={today()} /><Field label="Amount ₹"><input name="amount" inputMode="decimal" required /></Field><Field label="What is it for?"><input name="note" maxLength={300} placeholder="Next week wages" /></Field></Form></SheetButton></Actions></Hero>
    {bare.length > 0 && <Section title={`Bill photo missing · ${bare.length}`}><p className="quiet">Add the photo while you still have the paper bill.</p><Entries own list={bare} /></Section>}
    <Section title="Your entries">{list.length ? <Entries own list={list} /> : <Empty icon="cash" title="No expenses yet">Add each one as you pay, with a photo of the bill.</Empty>}</Section></>;
}
