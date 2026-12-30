import { requireOffice } from "@/lib/session";
import { db } from "@/lib/db";
import { scanOn } from "@/lib/ai";
import { sites } from "@/lib/service";
import { bills, today, type Bill } from "@/lib/cash";
import { category } from "@/lib/categories";
import { askText, day } from "@/lib/output";
import { inr } from "@/lib/money";
import { closeBillAction } from "../../actions";
import { Actions, ButtonLink, Facts, Notice, PageHead, Rows, Section } from "../../ui/basics";
import { Form } from "../../ui/form";
import { SheetButton, SheetRow } from "../../ui/sheet";
import { join, nice, share, shortDay } from "../../ui/text";
import { AddBill } from "./add";
export default async function Bills() {
  const u = await requireOffice(), d = await db(), [open, all] = await Promise.all([bills(d, u), sites(d, u)]), ss = all.filter((s) => s.active);
  const pay = open.filter((b) => b.kind === "payable"), get = open.filter((b) => b.kind === "receivable"), sum = (l: Bill[]) => inr(l.reduce((t, b) => t + b.left, 0));
  const List = ({ l }: { l: Bill[] }) => <Rows>{l.map((b) => <SheetRow key={b.id} row={{ title: nice(b.party), meta: join(b.site, b.due && !b.overdue && `Due ${shortDay(b.due)}`), end: inr(b.left), pill: b.overdue && `Due ${shortDay(b.due!)}`, tone: "error" }} title={inr(b.left)} sub={b.kind === "payable" ? `to ${nice(b.party)}` : `from ${nice(b.party)}`}>
    {b.photoId && <a href={`/photo/${b.photoId}`} target="_blank" rel="noreferrer"><img className="photo" src={`/photo/${b.photoId}`} alt="Bill photo. Opens full size." loading="lazy" /></a>}
    <Facts items={[["Site", b.site], b.kind === "payable" && ["For", category(b.category)!.label], b.note && ["Items or note", b.note], b.gst > 0 && ["GST in this bill", inr(b.gst)], b.billNo && ["Bill number", b.billNo], ["Bill date", day(b.date)], b.due && ["Due date", day(b.due)], b.left < b.amount && ["Bill amount", inr(b.amount)], b.left < b.amount && ["Paid so far", inr(b.amount - b.left)]]} />
    <Notice tone="info">{b.kind === "payable" ? "When you pay it" : "When they pay"}, explain that bank payment and pick this bill. It settles by itself.</Notice>
    {b.kind === "receivable" && <Actions><ButtonLink href={share(askText(u.firm, nice(b.party), b.site, b.note || "work completed", b.left, b.due))}>Remind on WhatsApp</ButtonLink></Actions>}
    <SheetButton variant="text" label="Stop tracking this bill" title="Stop tracking this bill?" sub={`${inr(b.left)} will no longer count as due.`}><Form action={closeBillAction} variant="danger" button="Stop tracking" done="Bill closed"><input type="hidden" name="id" value={b.id} /></Form></SheetButton></SheetRow>)}</Rows>;
  return <><PageHead title="Bills">What is still to be paid, both ways.</PageHead>
    {ss.length ? <Actions><SheetButton variant="primary" icon="plus" label="Add bill" title="Add bill" ><AddBill sites={ss.map((s) => ({ id: s.id, name: s.name }))} today={today()} scan={scanOn()} /></SheetButton></Actions> : <Actions><Notice tone="info">Bills belong to a site, so add a site first.</Notice><ButtonLink variant="primary" href="/setup">Add a site</ButtonLink></Actions>}
    <ButtonLink variant="text" href="/owed">Balance for each vendor and subcontractor</ButtonLink>
    <div className="two"><Section title="You owe" more={<strong>{sum(pay)}</strong>}>{pay.length ? <List l={pay} /> : <p className="quiet">No unpaid bills.</p>}</Section>
      <Section title="Clients owe you" more={<strong>{sum(get)}</strong>}>{get.length ? <List l={get} /> : <p className="quiet">Nothing due from clients.</p>}</Section></div></>;
}
