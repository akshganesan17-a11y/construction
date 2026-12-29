# Payments from bank emails

Your bank emails you about a payment, a small helper passes that email to the app, and the payment appears under **Payments**. Your statement confirms it later and nothing is counted twice.

**Before you start:** switch on email alerts for every payment in your bank's app or website, and add the bank account in **Setup** with its last digits in the name, for example `HDFC 4321`.

## See it with made-up emails

```
npm run seed        # once, with the app stopped
npm run dev         # leave it running
npm run demo-mail   # in a second terminal: three payments, 15 seconds apart
```

## On your laptop, with your own Gmail

1. In your Google account, turn on **2-Step Verification**, then create an **App password** (myaccount.google.com/apppasswords).
2. In the app, open **Bank emails**, choose **Connect bank emails** and copy the code.
3. Put these in `web/.env.local`. This file stays on your computer; never share it.

```
MAIL_USER=you@gmail.com
MAIL_APP_PASSWORD=the 16 letters from Google
MAIL_CODE=the code from the app
```

4. With the app running, open a second terminal and run `npm run mail`.

It looks at the last 7 days, then checks every 20 seconds. It opens the mailbox read-only, and passes on only emails from banks. An app password gives access to the whole mailbox, so delete it in your Google account when you finish testing.

Bank SMS can come in too. See SMS.md.

## For the online app

No password is needed. A script runs inside your own Gmail every 5 minutes.

1. Get a code from **Bank emails** in the online app.
2. Open script.google.com, start a new project, and paste in `scripts/gmail-helper.gs`.
3. Fill in `APP` (your main Vercel address, not a preview link) and `CODE`.
4. Choose `start`, press **Run**, and allow access when Google asks.

Google will warn that the app is not verified, because it is your own script. Only allow a script you pasted yourself. For a real customer, get their written consent first, and use a mailbox set up for bank alerts if they have one.

## Get asked on your phone

This works with the online app, not the laptop one. In **My account**, choose **Turn on notifications**.

**On an iPhone (iOS 16.4 or later)**, first put the app on the Home Screen: open your main Vercel address in Safari, tap **Share**, then **Add to Home Screen**. Open Site Money from the new icon, sign in there, and turn on notifications.

- A notification follows soon after the bank's email is read, so with the Gmail script it can take about 5 minutes. A late bank email means a late notification.
- Nothing is sent from 10 at night to 7 in the morning, or for emails more than 3 hours old.
- One reminder goes out between about 7 and 8 in the evening if something is still waiting.
- Only the owner and accountant get them. Signing out on a phone stops them there.
- The amount and name pass, encrypted, through Apple's or Google's notification service, and can show on the lock screen.

## What is checked

- The sender must be a known Indian bank address or end in `.bank.in`, **and** Gmail must have confirmed the bank really signed it. Forged emails are refused.
- Fixed rules read the amount, direction, account, date, name and reference. If anything is unclear, the email is listed as **Not read** and nothing is added.
- Only money moving in or out of a bank account counts. Credit card bills, card spending, loan and card accounts, due dates, monthly statements, sign-in codes, offers, failed payments and "will be debited" notices are left out. **Paying** a card bill from the bank account does count.
- Wording the app has not seen, but which looks like a payment, is listed as **Not read**.
- A payment that a newer statement does not show is marked **Not on statement**.

Automatic forwarding from one mailbox to another is not supported: the check above can fail on forwarded emails. Run the helper on the mailbox the bank writes to.

## Settings

| Name | Use |
|---|---|
| `BANK_SENDERS` | Extra bank email domains, separated by commas |
| `MAIL_HOST`, `MAIL_PORT` | Another mailbox provider. Also set `MAIL_AUTH_SERVER` **for the app**, to the name that provider writes first in `Authentication-Results` |
| `MAIL_FOLDER`, `MAIL_DAYS`, `MAIL_EVERY` | Folder (`INBOX`), days to look back (7), seconds between checks (20) |
| `APP_URL` | Where the app runs (`http://localhost:3000`) |

If your bank's emails show as **Not read**, open one in the app. Send the wording to the developer with names, amounts and numbers changed.
