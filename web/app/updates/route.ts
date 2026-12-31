import { current } from "@/lib/session";
import { db } from "@/lib/db";
import { revision } from "@/lib/revision";
export async function GET() {
  const u = await current();
  return new Response(u ? await revision(await db(), u) : "", {
    status: u ? 200 : 401,
    headers: { "Cache-Control": "private, no-store" },
  });
}
