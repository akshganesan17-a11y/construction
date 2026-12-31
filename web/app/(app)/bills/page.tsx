import { requireOffice } from "@/lib/session";
import { db } from "@/lib/db";
import { scanOn } from "@/lib/ai";
import { sites } from "@/lib/service";
import { bills, candidates, today, type Bill } from "@/lib/cash";
import { category } from "@/lib/categories";
import { askText, day } from "@/lib/output";
import { inr } from "@/lib/money";
import { closeBillAction, importBillsAction, linkAction } from "../../actions";
import { Actions, ButtonLink, Facts, Notice, PageHead, Rows, Section } from "../../ui/basics";
import { Form, FileField } from "../../ui/form";
import { SheetButton, SheetRow } from "../../ui/sheet";
import { join, nice, share, shortDay } from "../../ui/text";
import { AddBill } from "./add";
export default async function Bills() {
  const u = await requireOffice(), d = await db(), [open, all, possible] = await Promise.all([bills(d, u), sites(d, u), candidates(d, u)]), ss = all.filter((s) => s.active);
  const pay = open.filter((b) => b.kind === "payable"), get = open.filter((b) => b.kind === "receivable"), sum = (l: Bill[]) => inr(l.reduce((t, b) => t + b.left, 0));
  const List = ({ l }: { l: Bill[] }) => <Rows>{l.map((b) => <SheetRow key={b.id} row={{ title: nice(b.party), meta: join(b.site, b.due && !b.overdue && `Due ${shortDay(b.due)}`), end: inr(b.left), pill: b.overdue && `Due ${shortDay(b.due!)}`, tone: "error" }} title={inr(b.left)} sub={b.kind === "payable" ? `to ${nice(b.party)}` : `from ${nice(b.party)}`}>
    {b.photoId && <a href={`/photo/${b.photoId}`} target="_blank" rel="noreferrer"><img className="photo" src={`/photo/${b.photoId}`} alt="Bill photo. Opens full size." loading="lazy" /></a>}
    <Facts items={[["Site", b.site], b.kind === "payable" && ["For", category(b.category)!.label], b.item && ["Material", join(b.item, `${b.qty} ${b.unit}`)], b.note && ["Items or note", b.note], b.gst > 0 && ["GST in this bill", inr(b.gst)], b.billNo && ["Bill number", b.billNo], ["Bill date", day(b.date)], b.due && ["Due date", day(b.due)], b.left < b.amount && ["Bill amount", inr(b.amount)], b.left < b.amount && ["Paid so far", inr(b.amount - b.left)]]} />
    <Notice tone="info">{b.kind === "payable" ? "When you pay it" : "When they pay"}, explain that bank payment and pick this bill. It settles by itself.</Notice>
    {b.kind === "receivable" && <Actions><ButtonLink href={share(askText(u.firm, nice(b.party), b.site, b.note || "work completed", b.left, b.due))}>Remind on WhatsApp</ButtonLink></Actions>}
    <SheetButton variant="text" label="Stop tracking this bill" title="Stop tracking this bill?" sub={`${inr(b.left)} will no longer count as due.`}><Form action={closeBillAction} variant="danger" button="Stop tracking" done="Bill closed"><input type="hidden" name="id" value={b.id} /></Form></SheetButton></SheetRow>)}</Rows>;
  return <><PageHead title="Bills">What is still to be paid, both ways.</PageHead>
    {ss.length ? <Actions><SheetButton variant="primary" icon="plus" label="Add bill" title="Add bill" ><AddBill sites={ss.map((s) => ({ id: s.id, name: s.name }))} today={today()} scan={scanOn()} /></SheetButton><SheetButton icon="upload" label="Import bills" title="Import unpaid bills" sub="CSV or Excel. Only fully unpaid invoices. Use exact site names and one bill per row.">
        <ButtonLink href="/bill-template.csv" away>Download template</ButtonLink>
        <p>Use payable or receivable for Type. For payables choose material, labour, subcontractor or site_other. Enter rupees including tax, day-first dates and unique bill numbers per party. For GST choose local or IGST.</p>
        <Form action={importBillsAction} button="Import all bills" busy="Importing…"><FileField required name="file" label="Choose spreadsheet" accept=".csv,.xlsx,.xls" hint="First sheet only, up to 1,000 rows and 4 MB."/></Form></SheetButton></Actions> : <Actions><Notice tone="info">Bills belong to a site, so add a site first.</Notice><ButtonLink variant="primary" href="/setup">Add a site</ButtonLink></Actions>}
    {possible.length>0 && <Section title="Possible duplicate costs"><Notice tone="warning">These payments have the same site, category and balance as an open bill. Check before linking.</Notice><Rows>{possible.map(m=>{
      const b=open.find(x=>x.id===m.bill);
      return b && <SheetRow key={m.source+m.id+"-"+m.bill} row={{title:b.party,meta:join(b.site,m.source,shortDay(m.date)),end:inr(m.amount)}} title="Same payment?" sub={b.site}>
        <Facts items={[["Bill",join(b.party,b.billNo,day(b.date))],["Payment",join(m.source,m.party,day(m.date))],["Amount",inr(m.amount)]]}/>
        <Form action={linkAction} button="Link and settle bill"><input type="hidden" name="source" value={m.source}/><input type="hidden" name="payment" value={m.id}/><input type="hidden" name="bill" value={m.bill}/></Form></SheetRow>
    })}</Rows></Section>}
    <ButtonLink variant="text" href="/owed">Balance for each vendor and subcontractor</ButtonLink><ButtonLink variant="text" href="/register">Material budgets</ButtonLink>
    <div className="two"><Section title="You owe" more={<strong>{sum(pay)}</strong>}>{pay.length ? <List l={pay} /> : <p className="quiet">No unpaid bills.</p>}</Section>
      <Section title="Clients owe you" more={<strong>{sum(get)}</strong>}>{get.length ? <List l={get} /> : <p className="quiet">Nothing due from clients.</p>}</Section></div></>;
}
