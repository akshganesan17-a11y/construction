import { requireOffice } from "@/lib/session";
import { db } from "@/lib/db";
import { today } from "@/lib/cash";
import { inr } from "@/lib/money";
import { day } from "@/lib/output";
import { owed } from "@/lib/owed";
import { payday, week } from "@/lib/payday";
import { earned, work } from "@/lib/wages";
import { Actions, ButtonLink, Empty, PageHead } from "../../../ui/basics";
import { shortDay } from "../../../ui/text";
import { PrintButton } from "./button";
/** A sheet to print and sign. Older weeks show the work only, because what is left to pay is known for today. */
export default async function WageSheet({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const u = await requireOffice(), d = await db(), pay = await payday(d, u), now = today(), asked = (await searchParams).week, at = asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) && !Number.isNaN(Date.parse(asked)) && asked < now ? asked : now;
  const days = week(at, pay), latest = days[6] >= now, [done, all] = await Promise.all([work(d, u, days[0], days[6]), owed(d, u)]), before = new Date(Date.parse(days[0]) - 864e5).toISOString().slice(0, 10), after = new Date(Date.parse(days[6]) + 7 * 864e5).toISOString().slice(0, 10);
  const people = all.filter((p) => done.some((w) => w.payeeId === p.id) || (latest && (p.wage?.left ?? 0) > 0)).sort((x, y) => x.name.localeCompare(y.name)).map((p) => { const mine = done.filter((w) => w.payeeId === p.id); return { p, cells: days.map((x) => { const l = mine.filter((w) => w.date === x), n = l.reduce((t, w) => t + w.count, 0), ot = l.reduce((t, w) => t + w.ot, 0); return n ? `${n}${ot ? ` + ${ot}h` : ""}` : ""; }), sum: mine.reduce((t, w) => t + earned(w), 0), left: Math.max(0, p.wage?.left ?? 0) }; });
  return <><PageHead title="Wage sheet">{day(days[0])} to {day(days[6])}</PageHead>
    <div className="screen-only"><Actions>{people.length > 0 && <PrintButton />}<ButtonLink href={`/wages/print?week=${before}`}>Earlier week</ButtonLink>{!latest && <ButtonLink href={`/wages/print?week=${after > now ? now : after}`}>Later week</ButtonLink>}</Actions></div>
    {people.length ? <div className="scroll sheet-table"><table><thead><tr><th scope="col">Name</th>{days.map((x) => <th key={x} scope="col">{shortDay(x)}</th>)}<th scope="col">Earned</th>{latest && <><th scope="col">Older balance, less paid</th><th scope="col">To pay</th></>}<th scope="col">Signature</th></tr></thead>
      <tbody>{people.map(({ p, cells, sum, left }) => <tr key={p.id}><th scope="row">{p.name}</th>{cells.map((c, i) => <td key={days[i]}>{c}</td>)}<td>{inr(sum)}</td>{latest && <><td>{p.wage ? inr(p.wage.left - sum) : "Fixed price"}</td><td><b>{inr(left)}</b></td></>}<td className="sign" /></tr>)}</tbody>
      <tfoot><tr><th scope="row">Total</th>{days.map((x) => <td key={x} />)}<td>{inr(people.reduce((t, x) => t + x.sum, 0))}</td>{latest && <><td /><td><b>{inr(people.reduce((t, x) => t + x.left, 0))}</b></td></>}<td /></tr></tfoot></table></div> : <Empty icon="calendar" title="Nobody was marked this week" action={<ButtonLink href="/wages">Go to wages</ButtonLink>} />}
    <p className="quiet">{u.firm}. Numbers under a day are people or days: 0.5 is a half day.</p></>;
}
