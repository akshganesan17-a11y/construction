import { requireOffice } from "@/lib/session";
import { db } from "@/lib/db";
import { history } from "@/lib/service";
import { inr } from "@/lib/money";
import { Empty, PageHead, Row, Rows } from "../../ui/basics";
import { join, nice, shortDay } from "../../ui/text";
export default async function History() {
  const list = await history(await db(), await requireOffice());
  return <div className="narrow"><PageHead title="History">Who changed what. The latest 200 changes.</PageHead>{list.length ? <Rows>{list.map((l, i) => <Row key={i} title={l.action} meta={<>{l.detail && <span>{l.detail}<br /></span>}{l.date && <span>{join(nice(l.party), inr(Math.abs(Number(l.amount))), shortDay(l.date))}<br /></span>}{join(l.name, l.at)}</>} />)}</Rows> : <Empty icon="history" title="No changes yet">Everything people do in the app is listed here.</Empty>}</div>;
}
