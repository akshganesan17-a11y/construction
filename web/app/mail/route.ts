import { canWrite } from "@/lib/billing";
import { db } from "@/lib/db";
import { readMail } from "@/lib/alert";
import { mailOwner, receive } from "@/lib/mail";
import { paymentArrived } from "@/lib/push";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
const LIMIT = 1_500_000;
/** A mailbox helper posts one complete email here, with the firm's code. See MAIL.md. */
export async function POST(req: Request) {
  const say = (result: string, status = 200) => Response.json({ result }, { status, headers: { "Cache-Control": "no-store" } });
  const code = req.headers.get("authorization")?.match(/^Bearer (\S{1,100})$/)?.[1];
  const d = await db(), owner = code ? await mailOwner(d, code) : null;
  if (!owner) return say("wrong code", 401);
  if(!await canWrite(d,owner.firmId)) return say("Plan expired",402);
  if (Number(req.headers.get("content-length") ?? 0) > LIMIT) return say("ignored"); // alerts are small; this is a statement or an offer
  const raw = new Uint8Array(await req.arrayBuffer());
  if (!raw.length || raw.length > LIMIT) return say("ignored");
  const mail = await readMail(raw).catch(() => null);
  if (!mail) return say("ignored");
  const r = await receive(d, owner, mail);
  if (r === "added") { revalidatePath("/", "layout"); after(() => paymentArrived(d, owner, mail.at).catch((e) => console.error("Notification failed:", (e as Error).message))); }
  return say(r);
}
