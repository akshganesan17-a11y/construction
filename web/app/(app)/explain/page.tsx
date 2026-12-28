import { redirect } from "next/navigation";
import { requireOffice } from "@/lib/session";
import { db } from "@/lib/db";
import { known, latestDate, openCount, sites, transactions } from "@/lib/service";
import { inr } from "@/lib/money";
import { balances, bills } from "@/lib/cash";
import { ButtonLink, Empty, PageHead, Tabs } from "../../ui/basics";
import { PaymentList } from "../payments";
import { Fresh } from "../fresh";
export default async function Inbox({ searchParams }: { searchParams: Promise<{ pay?: string | string[] }> }) {
  const u = await requireOffice(), d = await db(), pay = Number((await searchParams).pay) || null; // from a notification
  const [o, list, ss, last, people, bs, kn] = await Promise.all([openCount(d, u), transactions(d, u, { status: "open", limit: 50 }), sites(d, u), latestDate(d, u), balances(d, u), bills(d, u), known(d, u)]);
  if (!last) redirect("/");
  return <div className="narrow"><Fresh /><PageHead title="Payments">{o.count ? `${inr(o.value)} to explain. Tap a payment to say what it was for.` : "Nothing left to explain."}</PageHead>
    <Tabs label="Payments" items={[{ href: "/explain", text: o.count ? `To explain · ${o.count}` : "To explain", on: true }, { href: "/payments", text: "All", on: false }]} />
    {o.count ? <PaymentList key={pay} start={pay} queue list={list} sites={ss} owner={u.role === "owner"} people={people} bills={bs} known={kn} /> : <Empty icon="check" title="Every payment is explained" action={<ButtonLink variant="primary" href="/report">Open report</ButtonLink>}>Your site figures are up to date with the bank.</Empty>}
    {o.count > list.length && <p className="quiet">Showing the latest {list.length}. Older ones appear as you finish these.</p>}</div>;
}
