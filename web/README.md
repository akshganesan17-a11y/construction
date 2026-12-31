# Site Money

See [the commercial pilot guide](PILOT.md) for site permissions, invoice tracking, offline expenses, GST, signup and payment setup.

Every payment explained, site by site: bank payments, supervisor cash, unpaid bills and what each site is likely to make. The plan is in `../Plan v2 - self-funded build plan.md`. To show it to someone on a laptop, see `DEMO.md`. For payments from bank emails, `MAIL.md`. To put it online, `DEPLOY.md`.

## Try it

Needs Node.js 22.

```
npm install
npm run seed     # made-up Chennai firm
npm run dev      # http://localhost:3000
```

Owner: `demo@example.com`. Supervisor: `9000000001`. Password for both: `demo-password`. Data is kept in `.data/`. Stop `npm run dev` before running the seed. If you tried release 1, delete `.data/` first to see the new demo.

## What it does

- **Statements:** Excel, CSV and PDF, including PDFs with a password. Refuses a file whose balance does not add up. Skips payments it already has, and warns about possible double payments.
- **Bank emails:** payments appear when the bank emails, and the next statement confirms them.
- **Site cash:** money given to supervisors, what they spent, bill photos, requests for more, and the balance they should hold. The owner or accountant accepts each expense before it counts.
- **Supervisors** sign in with a mobile number and see only their own entries.
- **Say or type** an expense in English, Tamil, Hindi or a mix. It fills the form; nothing is saved until the person checks it.
- **Local or online AI:** set `AI_PROVIDER` to `ollama` or `groq`. It fills forms from speech; it never reads statements or bank emails.
- **Client stages and extra work:** split a contract, ask for each payment when the work is finished, remind on WhatsApp.
- **Payday:** cash to bring and which notes, mark everyone paid, a sheet to print and sign.
- **If you pay everyone today:** bank balance and supervisor cash, less everything owed.
- **Auditor login:** sees and downloads the books, and changes nothing.
- **GST:** purchases and sales by month and rate, for the auditor. Not a GST return.
- **Bills:** a photo can fill in the shop, amount, bill number, date and items. Small models in `ocr/` read it inside the app, in English and Tamil, with no key and nothing sent out; fixed rules in `lib/billtext.ts` pick the details. The person checks before saving. Tried only with made-up bills so far. What you owe and what clients owe. Pick the bill when explaining its payment so it is not counted twice.
- **Sites:** cost so far, budget used, and an estimated margin that appears only when the figures are complete.
- **Report:** weekly summary, WhatsApp text and Excel export. **Password reset** by the owner, or a recovery code for the owner.

## Limits

- Not yet tried with a real bank statement or real bank emails. Each bank words its emails differently, so some will need fixes. PDF layouts differ between banks; scanned PDFs cannot be read.
- No WhatsApp bot, Tally import, attendance, purchase orders, GST matching or payouts.
- A payment not matched to its bill counts twice in a site's cost until it is matched.
- Margin leaves out office costs and tax, and is only as good as the "cost left to finish" estimate.
- Needs internet to open. On an already open supervisor form, saving offline queues an expense on the device. See PILOT.md.

## Checks

`npm test`, `npm run typecheck`, `npm run build`. With `DATABASE_URL` set, the database tests run on that server and leave test firms behind, so use a throwaway database.
