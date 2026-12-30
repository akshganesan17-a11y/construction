import { current } from "@/lib/session";
import { db } from "@/lib/db";
import { csv, period, taxes } from "@/lib/register";
export async function GET(req: Request) {
  const u = await current();
  if (!u || u.role === "supervisor") return new Response("Not allowed", { status: 403 });
  const month = period(new URL(req.url).searchParams.get("month") ?? ""),
    rows = await taxes(await db(), u, month);
  const data = csv([
    ["Date", "Site", "Party", "Bill", "HSN/SAC", "Type", "Gross INR", "CGST", "SGST", "IGST", "GST"],
    ...rows.map((b) => [
      b.date,
      b.site,
      b.party,
      b.billNo,
      b.taxCode,
      b.kind === "payable" ? "Input" : "Output",
      b.amount / 100,
      ...[b.central, b.state, b.integrated, b.gst].map((t) => (b.gst === null ? null : t! / 100)),
    ]),
  ]);
  return new Response(data, {
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="gst-' + month + '.csv"',
    },
  });
}
