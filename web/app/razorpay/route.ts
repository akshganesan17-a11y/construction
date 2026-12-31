import { db } from "@/lib/db";
import { confirmPayment } from "@/lib/billing";
export async function POST(req: Request) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return new Response(null, { status: 503 });
  const raw = await req.text();
  if (raw.length > 200000) return new Response(null, { status: 413 });
  const ok = await confirmPayment(await db(), raw, req.headers.get("x-razorpay-signature") ?? "", secret);
  return new Response(null, { status: ok ? 204 : 400 });
}
