import { requireOffice } from "@/lib/session";
import { db } from "@/lib/db";
import { history } from "@/lib/service";
import { inr } from "@/lib/money";
import { day } from "@/lib/output";
export default async function History() {
  const list = await history(await db(), await requireOffice());
  return <><h1>History</h1><p className="lead">Who changed what. The latest 200 entries.</p><ul className="list card">{list.map((l, i) => <li key={i}><div>{l.action}{l.detail && `: ${l.detail}`}<small>{l.at} · {l.name}{l.date && ` · ${l.party}, ${inr(Number(l.amount))}, ${day(l.date)}`}</small></div></li>)}</ul></>;
}
