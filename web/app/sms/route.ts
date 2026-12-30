import { canWrite } from "@/lib/billing";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { db } from "@/lib/db";
import { mailOwner, receiveSms } from "@/lib/mail";
import { paymentArrived } from "@/lib/push";
/** The owner's phone posts one text message here, with the firm's code. See SMS.md. The answer is a sentence, so the phone can show it. */
export async function POST(req: Request) {
  const say = (text: string, status = 200) => new Response(text, { status, headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" } });
  const code = req.headers.get("authorization")?.trim().match(/^(?:Bearer\s+)?(\S{1,100})$/i)?.[1], d = await db(), owner = code ? await mailOwner(d, code) : null;
  if (!owner) return say("Wrong code. Make a new one under Bank emails.", 401);
  if(!await canWrite(d,owner.firmId)) return say("Plan expired",402);
  if (Number(req.headers.get("content-length") ?? 0) > 20000) return say("Not a payment");
  const body = (await req.text()).slice(0, 20000);
  let text = body;
  try { const j = JSON.parse(body); if (j && typeof j === "object") text = typeof j.text === "string" ? j.text : ""; } catch { /* plain text */ }
  const at = new Date(), r = await receiveSms(d, owner, text, at);
  if (r === "added" || r === "check") revalidatePath("/", "layout");
  if (r === "added") after(() => paymentArrived(d, owner, at).catch((e) => console.error("Notification failed:", (e as Error).message)));
  return say({ added: "Payment added", known: "Already here", no_account: "Read, but add that bank account in Site Money first", unread: "Could not be read. See Bank emails in Site Money", ignored: "Not a payment", refused: "Not a payment", check: "Money in. Check it in Site Money" }[r]);
}
