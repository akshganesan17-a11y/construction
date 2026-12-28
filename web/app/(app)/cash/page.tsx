import Link from "next/link";
import { requireOffice } from "@/lib/session";
import { db } from "@/lib/db";
import { sites } from "@/lib/service";
import { balances, bills, cashEntries, today } from "@/lib/cash";
import { voiceOn } from "@/lib/ai";
import { inr } from "@/lib/money";
import { acceptAllAction, cashAction } from "../../actions";
import { Form } from "../../form";
import { Entry } from "../entry";
import { Meter } from "../meter";
import { Send, Spend } from "../spend";
export default async function CashPage() {
  const u = await requireOffice(), d = await db();
  const [bs, waiting, recent, ss, open] = await Promise.all([balances(d, u), cashEntries(d, u, { pending: true, limit: 200 }), cashEntries(d, u, { limit: 40 }), sites(d, u), bills(d, u)]);
  const live = bs.filter((b) => b.active);
  return <><h1>Site cash</h1><p className="lead">{inr(bs.reduce((t, b) => t + Math.max(b.inHand, 0), 0))} should be with supervisors.</p>
    <div className="cols"><section>
    {!bs.length && <p className="msg warn"><Link href="/setup">Add a supervisor</Link> to track the cash you give them.</p>}
    {bs.filter((b) => b.active || b.inHand || b.pending).map((b) => {
      const mine = waiting.filter((c) => c.personId === b.id), asks = mine.filter((c) => c.kind === "request"), spent = mine.filter((c) => c.kind === "spent"), used = b.spent + b.pending;
      return <section className="pay" key={b.id}><div className="top"><div><h3>{b.name}</h3><p className="meta">{inr(used)} of {inr(b.given)} explained</p></div><p className="amt">{b.inHand < 0 ? <>Owed {inr(-b.inHand)}</> : <>{inr(b.inHand)}<small>in hand</small></>}</p></div>
        {b.given > 0 && <Meter plain pct={(used / b.given) * 100} label={`${Math.min(100, Math.round((used / b.given) * 100))}% explained`} />}
        {asks.length > 0 && <><p className="msg warn">Asked for more cash. Pay it from your bank app or in cash, record it, then tap Done.</p><ul className="list">{asks.map((c) => <Entry key={c.id} c={c} decide />)}</ul></>}
        {spent.length > 0 && <><h4>To check</h4><ul className="list">{spent.map((c) => <Entry key={c.id} c={c} decide />)}</ul>
          {spent.length > 1 && <Form quiet action={acceptAllAction} button={`Accept all ${spent.length}`} confirm={`Accept all ${spent.length} expenses, ${inr(spent.reduce((t, c) => t + c.amount, 0))}?`}><input type="hidden" name="person" value={b.id} /><input type="hidden" name="ids" value={spent.map((c) => c.id).join()} /></Form>}</>}
      </section>; })}
    {live.length > 0 && <details className="pay"><summary>Record cash given or returned</summary><p className="meta">Only for notes handed over. Bank and UPI advances come from the statement: choose &ldquo;Cash to supervisor&rdquo; there.</p>
      <Send action={cashAction} button="Save"><label>Type<select name="kind"><option value="given">Cash given to supervisor</option><option value="returned">Cash returned by supervisor</option></select></label><label>Supervisor<select name="person">{live.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
        <label>Amount ₹<input name="amount" inputMode="decimal" required /></label><label>Date<input type="date" name="date" defaultValue={today()} max={today()} required /></label><label>Note<input name="note" maxLength={300} /></label></Send></details>}
    </section><section><Spend sites={ss.filter((s) => s.active)} today={today()} voice={voiceOn()} office bills={open} />
    </section></div><h2>Recent</h2><ul className="list card">{recent.filter((c) => c.status !== "cancelled" && c.status !== "pending").map((c) => <Entry key={c.id} c={c} who remove={c.status === "ok" && c.kind !== "request"} />)}</ul></>;
}
