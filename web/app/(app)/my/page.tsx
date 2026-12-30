import { Outbox } from "../outbox";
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
import { Spend } from "../spend";
export default async function My({searchParams}:{searchParams:Promise<{lang?:string}>}) {
  const ta=(await searchParams).lang==="ta";
  const u = await requireUser();
  if (u.role !== "supervisor") redirect("/");
  const d = await db(), [[b], all, ss, names, past] = await Promise.all([balances(d, u), cashEntries(d, u, { limit: 60 }), sites(d, u), payees(d, u), work(d, u)]), list = all.filter((c) => c.status !== "cancelled"), live = ss.filter((s) => s.active);
  return <><Outbox owner={u.firmId+":"+u.id}/><ButtonLink variant="text" href={ta?"/my":"/my?lang=ta"}>{ta?"English":"தமிழ்"}</ButtonLink><Hero label={b.inHand < 0 ? (ta?"உங்களுக்குக் கிடைக்க வேண்டியது":"The owner owes you") : (ta?"கையிருப்பு":"Cash in hand")} value={inr(Math.abs(b.inHand))} note={ta?`பெற்றது ${inr(b.given)}, செலவு ${inr(b.spent+b.pending)}, ஒப்புதலுக்கு ${inr(b.pending)}`:`Received ${inr(b.given)}, spent ${inr(b.spent + b.pending)}.${b.pending > 0 ? ` ${inr(b.pending)} is waiting for the owner to check.` : ""}`}><Actions>
    <SheetButton variant="primary" icon="plus" label={ta?"செலவு சேர்க்க":"Add expense"} title={ta?"செலவு சேர்க்க":"Add expense"}><Spend tamil={ta} sender={u.firmId+":"+u.id} sites={ss.filter((s) => s.active)} today={today()} voice={voiceOn()} names={names} /></SheetButton>
    {live.length > 0 && <SheetButton icon="calendar" label={ta?"வருகைப் பதிவு":"Mark workers"} title={ta?"யார் வேலை செய்தார்கள்?":"Who worked?"}><Mark tamil={ta} sites={live.map((s) => ({ id: s.id, name: s.name }))} today={today()} first={firstDay(u)} past={past} names={names.filter((n) => n.kind === "labour").map((n) => n.name)} /></SheetButton>}
    <SheetButton label={ta?"பணம் கேட்க":"Ask for cash"} title={ta?"பணம் கேட்க":"Ask for cash"}><Form send={cashAction} button={ta?"கோரிக்கையை அனுப்பு":"Send request"} busy="Sending…" done="Request sent"><input type="hidden" name="kind" value="request" /><input type="hidden" name="date" value={today()} /><Field label={ta?"தொகை ₹":"Amount ₹"}><input name="amount" inputMode="decimal" required /></Field><Field label={ta?"எதற்காக?":"What is it for?"}><input name="note" maxLength={300} placeholder="Next week wages" /></Field></Form></SheetButton></Actions></Hero>
    <Section title={ta?"உங்கள் பதிவுகள்":"Your entries"}>{list.length ? <Entries own list={list} /> : <Empty icon="cash" title="No expenses yet">Add each one as you pay, with a photo of the bill.</Empty>}</Section></>;
}
