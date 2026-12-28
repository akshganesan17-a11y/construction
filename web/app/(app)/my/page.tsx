import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { db } from "@/lib/db";
import { sites } from "@/lib/service";
import { balances, cashEntries, today } from "@/lib/cash";
import { voiceOn } from "@/lib/ai";
import { inr } from "@/lib/money";
import { cashAction } from "../../actions";
import { Entry } from "../entry";
import { Send, Spend } from "../spend";
export default async function My() {
  const u = await requireUser();
  if (u.role !== "supervisor") redirect("/");
  const d = await db(), [[b], list, ss] = await Promise.all([balances(d, u), cashEntries(d, u, { limit: 60 }), sites(d, u)]);
  return <><div className="wallet"><h1>{b.inHand < 0 ? `You are owed ${inr(-b.inHand)}` : `${inr(b.inHand)} in hand`}</h1><p className="lead">Received {inr(b.given)}, spent {inr(b.spent + b.pending)}{b.pending > 0 && `, ${inr(b.pending)} still to be checked`}.</p></div>
    <Spend sites={ss.filter((s) => s.active)} today={today()} voice={voiceOn()} />
    <details className="pay"><summary>Ask for more cash</summary><Send action={cashAction} button="Send request"><input type="hidden" name="kind" value="request" /><input type="hidden" name="date" value={today()} /><label>Amount ₹<input name="amount" inputMode="decimal" required /></label><label>What is it for?<input name="note" maxLength={300} /></label></Send></details>
    <h2>My entries</h2>{list.length ? <ul className="list card">{list.filter((c) => c.status !== "cancelled").map((c) => <Entry key={c.id} c={c} remove={c.status === "pending"} />)}</ul> : <p>Nothing yet. Add your first expense above.</p>}</>;
}
