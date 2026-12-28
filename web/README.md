# Site Money: release 1

Upload a bank statement, say what each payment was for and which site it belongs to, then share a site-by-site report. The full plan is in `../Plan v2 - self-funded build plan.md`.

## Try it

Needs Node.js 20.9 or newer.

```
npm install
npm run seed     # made-up Chennai firm
npm run dev      # http://localhost:3000
```

Sign in with `demo@example.com` / `demo-password`. This uses a local file database in `.data/`. Stop `npm run dev` before running the seed again.

## What it does

- Reads Excel and CSV statements, finding the columns itself. If it can't, you match them by hand.
- Refuses a file whose running balance does not add up. Skips payments it already has.
- Suggests the last answer for a known vendor, and splits a payment across sites.
- Weekly report, Excel export and WhatsApp share text. Money in and out always matches the statement.
- Owner and accountant sign-ins. The accountant cannot see who the owner's payments marked Personal went to.
- Keeps a history of every change.

## Limits

- No PDF statements, cash spending, unpaid bills or supervisor sign-ins yet. Reports are therefore not profit.
- Tested on layouts modelled on Indian bank exports, not on real customer files.
- If a statement has no balance column, missing rows cannot be detected.
- No password reset yet. An accountant can see a payment until the owner marks it Personal.

## Before real customers

- Host it in India on HTTPS with PostgreSQL (`DATABASE_URL`), daily backups and a tested restore.
- Set a private `SIGNUP_CODE`, and create your firm through `/signup`. Do not run the seed there.
- Get written consent from each firm before uploading its statement.

## Checks

`npm test`, `npm run typecheck`, `npm run build`. With `DATABASE_URL` set, the database tests run on that server and leave test firms behind, so use a throwaway database.
