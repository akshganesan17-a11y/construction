# Demo on a laptop

Everything here runs on your own computer, with made-up data. Statements, voice and bill photos do not leave it.

## Set up once

1. Install Node.js 22 and, for voice and bill photos, Ollama (ollama.com).
2. In the `web` folder: `npm install`
3. Copy `.env.example` to `.env.local` and set `AI_PROVIDER=ollama`
4. `ollama pull gemma4:e2b` (a download of several GB)
5. `npm run seed`, then `npm run check-ai`

## Start

1. `npm run dev`, then open http://localhost:3000. Sign in as `demo@example.com` / `demo-password`.
2. Before your friend arrives, use **Speak** once and scan one bill. The first request after starting is slow.

Start again with fresh data: stop the app, delete the `web/.data` folder, and run `npm run seed`.

## Show it in 5 minutes

1. **Home.** "This is what needs you today."
2. **Payments arriving.** Run `npm run demo-mail` in a second terminal and stay on **Payments**. "You paid someone. The bank emailed you. It is here already, and it asks what it was for."
3. **Yes, same.** Murugan was paid before, so it is one tap.
4. **Explain one.** Anbu Paints: Material, Velachery villa, **Save and next**.
5. **Bills.** Add bill, take a photo of a real shop bill, check it, save.
6. **Cash.** Sign in as the supervisor `9000000001` in a private window. **Speak**: "Tambaram auto 500 rupees". Then accept it as the owner.
7. **Report.** "This is each site, up to today."

Then stop talking and hand over the laptop.

## Good to know

- The microphone works at `localhost` on the laptop. A phone on your Wi-Fi cannot use it without a secure (https) address.
- Do not use a real bank statement or mailbox in the demo firm. Make a separate firm: set `SIGNUP_CODE=pilot` in `.env.local`, restart, and choose **I have an invite code**.
- Try your own voice first. If Tamil comes out wrong, set `AI_VOICE_LANGUAGE=ta` in `.env.local`, restart, and compare. If it is still poor, show voice in English and type the Tamil one: the **Fill** button understands typed Tamil and Tanglish.
- If a bill or a sentence is read wrongly, say so. The app asks for a check before saving for exactly that reason.
