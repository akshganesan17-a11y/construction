import { CATEGORIES } from "@/lib/categories";
import { requireOffice } from "@/lib/session";
import { db } from "@/lib/db";
import { known, latestDate, openCount, sites, transactions } from "@/lib/service";
import { balances, bills } from "@/lib/cash";
import { day } from "@/lib/output";
import { Button, ButtonLink, Empty, Field, PageHead, Tabs } from "../../ui/basics";
import { SheetButton } from "../../ui/sheet";
import { PaymentList } from "../payments";
import { range } from "../range";
export default async function Payments({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const u = await requireOffice(), d = await db(), q = await searchParams;
  const r = range(q, await latestDate(d, u), 31), siteId = /^\d{1,15}$/.test(q.site ?? "") ? Number(q.site) : undefined;
  const page=/^\d{1,6}$/.test(q.page)?Math.max(1,Number(q.page)):1;
  const url=(n:number)=>"/payments?"+new URLSearchParams({...q,page:String(n)});
  const [list, ss, people, bs, o, kn] = await Promise.all([transactions(d, u, { ...r, siteId,search:q.search, category:q.category, limit: 76,offset:(page-1)*75 }), sites(d, u), balances(d, u), bills(d, u), openCount(d, u), known(d, u)]);
  const site = ss.find((s) => s.id === siteId);
  return <div className="narrow"><PageHead title="Payments">{day(r.from)} to {day(r.to)}{site && `, ${site.name}`}</PageHead>
    <Tabs label="Payments" items={[{ href: "/explain", text: o.count ? `To explain · ${o.count}` : "To explain", on: false }, { href: "/payments", text: "All", on: true }]} />
    <SheetButton key={JSON.stringify(q)} icon="filter" variant="text" label="Search and filter" title="Show payments"><form className="form"><div className="grid"><Field label="From"><input type="date" name="from" defaultValue={r.from} /></Field><Field label="To"><input type="date" name="to" defaultValue={r.to} /></Field></div>
      <Field label="Party, item or reference"><input type="search" name="search" defaultValue={q.search} maxLength={100}/></Field>
      <Field label="Category"><select name="category" defaultValue={q.category??""}><option value="">All categories</option>{CATEGORIES.map(c=><option key={c.key} value={c.key}>{c.label}</option>)}</select></Field>
      <Field label="Site"><select name="site" defaultValue={q.site ?? ""}><option value="">All sites</option>{ss.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field><div className="sheet-foot"><Button type="submit" variant="primary">Show payments</Button></div></form></SheetButton>
    {(q.search||q.category) && <ButtonLink href="/payments" variant="text">Clear filters</ButtonLink>}
    {list.length ? <PaymentList list={list.slice(0, 75)} sites={ss} owner={u.role === "owner"} people={people} bills={bs} known={kn} /> : <Empty icon="payments" title="No payments in these dates" action={<ButtonLink href="/upload">Upload statement</ButtonLink>}>Choose other dates, or upload a statement that covers them.</Empty>}
    <div className="actions">{page>1&&<ButtonLink href={url(page-1)}>Newer payments</ButtonLink>}{list.length>75&&<ButtonLink href={url(page+1)}>Older payments</ButtonLink>}</div></div>;
}
