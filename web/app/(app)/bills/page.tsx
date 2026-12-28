import Link from "next/link";
import { requireOffice } from "@/lib/session";
import { db } from "@/lib/db";
import { sites } from "@/lib/service";
import { bills, today, type Bill } from "@/lib/cash";
import { category, COSTS } from "@/lib/categories";
import { day } from "@/lib/output";
import { inr } from "@/lib/money";
import { billAction, closeBillAction } from "../../actions";
import { Form } from "../../form";
import { Send } from "../spend";
export default async function Bills() {
  const u = await requireOffice(), d = await db(), [open, all] = await Promise.all([bills(d, u), sites(d, u)]), ss = all.filter((s) => s.active);
  const pay = open.filter((b) => b.kind === "payable"), get = open.filter((b) => b.kind === "receivable"), sum = (l: Bill[]) => inr(l.reduce((t, b) => t + b.left, 0));
  const List = ({ l }: { l: Bill[] }) => <ul className="list card">{l.map((b) => <li key={b.id} className="entry"><div><b>{b.party}</b><small>{b.site}{b.kind === "payable" && ` · ${category(b.category)!.label}`}{b.billNo && ` · #${b.billNo}`}</small>
    <small className={b.overdue ? "late" : ""}>{b.due ? `${b.overdue ? "Overdue since" : "Due"} ${day(b.due)}` : `Dated ${day(b.date)}`}{b.left < b.amount && ` · ${inr(b.amount - b.left)} already paid`}</small>
    {b.photoId && <a href={`/photo/${b.photoId}`} target="_blank" rel="noreferrer">View bill</a>} <Form quiet action={closeBillAction} button="Close" confirm={`Close this bill? ${inr(b.left)} will no longer be counted as due.`}><input type="hidden" name="id" value={b.id} /></Form></div><strong className="num">{inr(b.left)}</strong></li>)}</ul>;
  const fields = <><label>Site<select name="site" required>{ss.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label><label>Amount ₹, including GST<input name="amount" inputMode="decimal" required /></label>
    <div className="grid"><label>Bill date<input type="date" name="date" defaultValue={today()} max={today()} required /></label><label>Due date<input type="date" name="due" /></label></div><label>Bill number<input name="billNo" maxLength={40} /></label><label>Bill photo<input type="file" name="photo" accept="image/*" /></label></>;
  return <><h1>Bills</h1><dl className="totals two"><div><dt>You owe</dt><dd>{sum(pay)}</dd></div><div><dt>Clients owe you</dt><dd>{sum(get)}</dd></div></dl>
    <p className="meta">To settle a bill, pick it when you explain the payment. Do not add bills you have already paid.</p>
    <div className="cols"><section><h2>To pay</h2>{pay.length ? <List l={pay} /> : <p className="empty">No unpaid bills.</p>}</section><section><h2>From clients</h2>{get.length ? <List l={get} /> : <p className="empty">Nothing due from clients.</p>}</section></div>
    {!ss.length ? <p className="msg warn"><Link href="/setup">Add a site</Link> before adding bills.</p> : <div className="cols">
      <details className="pay"><summary>Add a bill to pay</summary><Send action={billAction} button="Add bill"><input type="hidden" name="kind" value="payable" /><label>Who do you owe?<input name="party" required /></label><label>For<select name="category" defaultValue="material">{COSTS.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</select></label>{fields}</Send></details>
      <details className="pay"><summary>Add a client bill</summary><Send action={billAction} button="Add client bill"><input type="hidden" name="kind" value="receivable" /><label>Client<input name="party" required /></label>{fields}</Send></details></div>}</>;
}
