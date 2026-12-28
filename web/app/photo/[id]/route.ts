import { current } from "@/lib/session";
import { db } from "@/lib/db";
import { photo } from "@/lib/cash";
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await current(), { id } = await params;
  const p = u && /^\d{1,15}$/.test(id) ? await photo(await db(), u, Number(id)) : null;
  return p ? new Response(new Uint8Array(p), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=86400", "Content-Security-Policy": "default-src 'none'" } }) : new Response("Not found", { status: 404 });
}
