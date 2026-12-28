import { db } from "@/lib/db";
import { remindAll } from "@/lib/push";
export const dynamic = "force-dynamic";
/** Called once a day by Vercel (vercel.json). Safe to call by anyone: it works only in the evening, and once per firm per day. */
export async function GET() { await remindAll(await db()); return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } }); }
