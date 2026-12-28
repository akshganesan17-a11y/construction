# Put it online: Supabase + Vercel

About 20 minutes. Use this free setup for **a demo and testing with made-up or your own data only**.

| Free plan | What to know |
|---|---|
| Vercel Hobby | For personal, non-commercial use only. Move to Pro before charging anyone |
| Supabase Free | Pauses after a week without use, 500 MB, **no backups**. Move to Pro before real customers |
| Groq | Free voice with daily limits. Recordings go to a US company, so tell users |

## 1. Database (Supabase)

1. Sign up at supabase.com and create a project. Choose the **Mumbai** region. Save the database password.
2. Click **Connect**, find **Transaction pooler** (port 6543), and copy the address.
3. Replace `[YOUR-PASSWORD]` in it. If the password has symbols such as `@` or `#`, reset it to letters and numbers only.

You don't create any tables. The app does that on first use, and closes them to Supabase's public web API.

## 2. Voice (optional)

1. Sign up at console.groq.com and create an API key.
2. In its data settings, turn on **Zero Data Retention**.

## 3. App (Vercel)

1. The code must be on GitHub first.
2. Sign up at vercel.com with GitHub, choose **Add New > Project**, and pick the repository.
3. Set **Root Directory** to `web`.
4. Add these environment variables:

| Name | Value |
|---|---|
| `DATABASE_URL` | the Supabase address |
| `SIGNUP_CODE` | a long private word you make up |
| `GROQ_API_KEY` | the Groq key, if you want voice |
| `AI_VISION_MODEL` | optional: a Groq model that reads pictures, to turn on bill photos |
| `DATABASE_CA` | recommended: the certificate text from Supabase, Database settings, SSL |

5. Click **Deploy**.

Never put these values in the code, in GitHub or in a chat.

Ollama runs on a laptop, not on Vercel, so do not set `AI_PROVIDER=ollama` here.

## 4. First use

1. Open the site, choose **I have an invite code**, and create your firm.
2. Open **My account** (on a phone, tap your initial at the top), create a recovery code and write it on paper.
3. In **Setup** (same place), add sites, a bank account and one supervisor.
4. On the supervisor's phone, open the site, sign in, and use the browser's **Add to Home screen**.

For payments from bank emails, follow "For the online app" in `MAIL.md`.

## Before real customers

- Paid Vercel and Supabase plans, with a backup you have actually restored once.
- `DATABASE_CA` set.
- Written consent from each firm, including for voice recordings, and advice on terms and privacy law.

## If something fails

- **Error page straight after deploying:** check `DATABASE_URL`, then Vercel's **Logs** tab.
- **Stopped working after a quiet week:** open Supabase and press **Restore project**.
- **Voice says it is busy:** the free daily limit is used up. Typing still works, and so does the microphone on the phone's keyboard.
