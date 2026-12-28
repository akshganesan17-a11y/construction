import { readAlert } from "../lib/alert";
const t = `Dear Customer,

Greetings from HDFC Bank!

Rs.313.96 is debited from your account ending 7092 towards VPA Subway.payu@mairtel (Subway) on 18-08-26.

UPI transaction reference no.: 395503862017.

If you did not authorize this transaction, please report it immediately at:
a. When in India (Toll free): 1800 258 6161
b. When abroad: 9122 61606160
c. Or SMS 'BLOCK UPI' to 7308080808.

We're here to support you in every step of the way.

Warm regards,
HDFC Bank`;
console.log("arrived same day", JSON.stringify(readAlert(t, new Date("2026-08-18T10:00:00Z")))); console.log("pasted today", JSON.stringify(readAlert(t, new Date())));
