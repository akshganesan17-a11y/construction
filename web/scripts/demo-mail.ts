/** Sends made-up bank emails into the demo firm, one by one, to show payments arriving. */
import { app, demoCode, post } from "./env";
const code = demoCode();
if (!code) { console.error("Run `npm run seed` first."); process.exit(1); }
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(app)) { console.error("Demo emails only go to the app on this computer."); process.exit(1); }
const day = new Date(Date.now() + 19800000).toISOString().slice(0, 10).split("-").reverse().join("-"), run = Date.now().toString().slice(-10);
const items = [
  `Dear Customer, Rs.18600.00 has been debited from account 4321 to VPA murugan.labour@ybl MURUGAN on ${day}. Your UPI transaction reference number is 81${run}.`,
  `Dear Customer, Rs.27450.00 has been debited from account 4321 to VPA anbupaints@okaxis ANBU PAINTS on ${day}. Your UPI transaction reference number is 82${run}.`,
  `Dear Customer, Rs.150000.00 has been credited to your account XX4321 by NEFT from LAKSHMI HOMES on ${day}. Reference number N83${run}.`,
];
const gap = Number(process.env.DEMO_GAP || 15);
for (const [i, body] of items.entries()) {
  if (i) await new Promise((r) => setTimeout(r, gap * 1000));
  const raw = [`Authentication-Results: mx.google.com; dkim=pass header.i=@demo.bank.in; dmarc=pass header.from=demo.bank.in`, "From: Demo Bank <alerts@demo.bank.in>", "To: demo@example.com", `Subject: Transaction alert for account XX4321`, `Date: ${new Date().toUTCString()}`, `Message-ID: <demo-${run}-${i}@demo.bank.in>`, "Content-Type: text/plain; charset=utf-8", "", body].join("\r\n");
  console.log(`${body.match(/Rs\.[\d,.]+/)![0]}: ${await post(code, raw)}`);
}
console.log("Open Payments in the app. New payments show within 20 seconds.");
