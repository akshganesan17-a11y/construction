import { csv } from "@/lib/register";
import { current } from "@/lib/session";
import { db } from "@/lib/db";
import { bills, cashEntries } from "@/lib/cash";
import { latestDate, report, transactions } from "@/lib/service";
import { work } from "@/lib/wages";
import { workbook } from "@/lib/output";
import { range } from "../(app)/range";
export async function GET(req: Request) {
  const u = await current();
  if (!u) return Response.redirect(new URL("/login", req.url));
  if (u.role === "supervisor") return new Response("Not allowed", { status: 403 });
  const d = await db(), { from, to } = range(Object.fromEntries(new URL(req.url).searchParams), await latestDate(d, u), 7);
  const [r, t, c, b, w] = await Promise.all([report(d, u, from, to), transactions(d, u, { from, to, limit: 50001 }), cashEntries(d, u, { from, to, limit: 50001 }), bills(d, u, false), work(d, u, from, to)]);
  if (Math.max(t.length, c.length) > 50000) return new Response("Too many payments. Choose a shorter period.", { status: 400 });
  if(new URL(req.url).searchParams.get("format")==="csv"){
    const data=csv([["Date","Account","Party","Reference","Signed amount INR","Status","Site","Category","Item","Note"],
      ...t.flatMap(x=>x.splits.length?x.splits.map(l=>[x.date,x.account,x.party,x.ref,Math.sign(x.amount)*l.amount/100,x.status,l.site,l.category,l.item,x.note]):
        [[x.date,x.account,x.party,x.ref,x.amount/100,x.status,"","","",x.note]])]);
    return new Response(data,{headers:{"Content-Type":"text/csv; charset=utf-8","Content-Disposition":"attachment; filename=bank-"+from+"-"+to+".csv","Cache-Control":"no-store"}});
  }
  return new Response(workbook(u.firm, r, t, c, b, w) as BodyInit, { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="site-money-${from}-to-${to}.xlsx"`, "Cache-Control": "no-store" } });
}
