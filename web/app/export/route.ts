import { current } from "@/lib/session";
import { db } from "@/lib/db";
import { latestDate, report, transactions } from "@/lib/service";
import { workbook } from "@/lib/output";
import { range } from "../(app)/range";
export async function GET(req: Request) {
  const u = await current();
  if (!u) return Response.redirect(new URL("/login", req.url));
  const d = await db(), { from, to } = range(Object.fromEntries(new URL(req.url).searchParams), await latestDate(d, u), 7);
  const [r, t] = await Promise.all([report(d, u, from, to), transactions(d, u, { from, to, limit: 50001 })]);
  if (t.length > 50000) return new Response("Too many payments. Choose a shorter period.", { status: 400 });
  return new Response(workbook(u.firm, r, t) as BodyInit, { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="site-money-${from}-to-${to}.xlsx"`, "Cache-Control": "no-store" } });
}
