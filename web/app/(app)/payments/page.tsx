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
  const [list, ss, people, bs, o, kn] = await Promise.all([transactions(d, u, { ...r, siteId, limit: 301 }), sites(d, u), balances(d, u), bills(d, u), openCount(d, u), known(d, u)]);
  const site = ss.find((s) => s.id === siteId);
  return <div className="narrow"><PageHead title="Payments">{day(r.from)} to {day(r.to)}{site && `, ${site.name}`}</PageHead>
    <Tabs label="Payments" items={[{ href: "/explain", text: o.count ? `To explain · ${o.count}` : "To explain", on: false }, { href: "/payments", text: "All", on: true }]} />
    <SheetButton key={JSON.stringify(q)} icon="filter" variant="text" label="Change dates or site" title="Show payments"><form className="form"><div className="grid"><Field label="From"><input type="date" name="from" defaultValue={r.from} /></Field><Field label="To"><input type="date" name="to" defaultValue={r.to} /></Field></div>
      <Field label="Site"><select name="site" defaultValue={q.site ?? ""}><option value="">All sites</option>{ss.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field><div className="sheet-foot"><Button type="submit" variant="primary">Show payments</Button></div></form></SheetButton>
    {list.length ? <PaymentList list={list.slice(0, 300)} sites={ss} owner={u.role === "owner"} people={people} bills={bs} known={kn} /> : <Empty icon="payments" title="No payments in these dates" action={<ButtonLink href="/upload">Upload statement</ButtonLink>}>Choose other dates, or upload a statement that covers them.</Empty>}
    {list.length > 300 && <p className="quiet">Only the latest 300 are shown. Choose fewer days to see the rest.</p>}</div>;
}
