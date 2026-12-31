import { current } from "@/lib/session";
import { db } from "@/lib/db";
import { datasets, records } from "@/lib/download";
export async function GET(req: Request) {
  const u = await current(),
    key = new URL(req.url).searchParams.get("set") ?? "";
  if (u?.role !== "owner") return new Response("Owner only", { status: 403 });
  if (!Object.hasOwn(datasets, key)) return new Response("Unknown export", { status: 404 });
  return new Response(records(await db(), u, key), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": "attachment; filename=site-money-" + key + ".csv",
      "Cache-Control": "private, no-store",
    },
  });
}
