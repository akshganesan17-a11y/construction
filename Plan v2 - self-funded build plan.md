# Construction Money-Flow App: Plan v2 (self-funded)

28 December 2026. Replaces the scope, pricing and launch order in the original plan. The original file is kept for reference.

## 1. The plan in short

**Promise:** "Every payment explained, site by site, every week."

**First customer:** interior and small building contractors in one city, with 3–10 active sites, an owner who pays mostly by UPI or bank, and an accountant on Tally.

**Product:** the owner's bank payments and each supervisor's site cash go into one list. Whoever spent the money says what it was for on WhatsApp or a simple link. The owner gets a weekly report and the accountant gets a clean export.

**Money:** ₹1,999 per firm per month plus GST if applicable, with unlimited site users. No investor, no hiring and no paid ads until customers cover the costs.

**No plan can guarantee success.** This one keeps each step cheap, gets real payment early, and sets clear points to stop or change direction. The most you can lose is a small amount that you fix in advance.

## 2. How each weakness is fixed

| Weakness in v1 | Fix in v2 |
|---|---|
| Supervisors gain nothing by replying | **Site float:** the supervisor explains the last advance to get the next one. Replying gets them money |
| Cash is a side case | Site float tracks cash from day one: advance given, spent, balance in hand |
| Bank payments shown as "profit" | Show **Received, Paid, Still owed**. Show estimated margin only when the budget, client billing and unpaid bills are up to date |
| Strong competitors | Don't compete on full ERP. Do one job: match bank payments and site cash to a reason and a site |
| Free apps push prices down | Charge for the finished weekly report and accountant export, not for data entry |
| SMS access is restricted | No SMS reading. Use statement upload first, then forwarded bank emails |
| Gmail access needs a yearly security assessment | Never connect to Gmail. The owner sets up a forwarding rule for bank alerts only |
| WhatsApp rules may change | Every prompt also works through a web link. The bot handles expenses only, with no open-ended chat |
| MVP too big | Four small releases, each useful without the next |
| No moat | Build up vendor history, accountant relationships and local-language support. Slow, but real |
| No evidence | Pilot firms use release 1, and paid use decides what is built next |
| Privacy | Collect only what is needed, get written consent, mask account numbers, delete on request |
| Some owners dislike a full trail | Ask in the first call, and don't sell to them. "Personal" stays a private, owner-only category. The app never hides or alters records |

## 3. The core loop: site float

1. The owner sends ₹20,000 to supervisor Ramesh. The app records an **advance**, not an expense.
2. Ramesh sends "cement 4,200 Site A" by text, voice or bill photo. The app repeats it back, and he confirms.
3. His balance falls to ₹15,800. The expense goes to Site A.
4. When he asks for more, the owner sees: "₹18,500 of ₹20,000 explained, 6 bills attached. Send more?"
5. The owner pays from their normal bank app. **We never hold or move money**, which keeps the first version out of the payments business.

Because an advance is not an expense, the same ₹20,000 is never counted twice.

Direct payments to suppliers and labour follow a second path: statement line → suggested vendor, site and category → one tap to confirm.

## 4. What to build

| Release | Contents | Done when |
|---|---|---|
| **1. Ledger** | Firms, sites, roles; CSV/Excel statement upload; "Needs details" list; vendor memory; split payments; weekly report; Excel export | A real month's statement imports twice with no duplicates, and totals match the bank exactly |
| **2. Site float** | Advances, cash expenses, bill photos, top-up requests, unpaid bills; phone web link for supervisors | Float balance matches cash in hand at a real site for two weeks |
| **3. WhatsApp and voice** | Prompts, text, voice notes and bill photos; Tamil, Hindi, English and mixed speech; always confirm before saving | At least 90% of amounts and sites correct on 200 real messages, before user correction |
| **4. Less typing** | Forwarded bank emails; Tally import file; duplicate and unusual-payment alerts | An accountant imports a month into Tally without retyping |

**Phones:** the web app is added to the Home Screen and sends notifications, on iPhone and Android. **React Native comes later**, only if real users show one of these: notifications often arrive late or not at all, supervisors regularly work without signal, or contractors refuse anything outside an app store. The database, rules and email reading would stay; mainly the phone screens would be new.

**Not building now:** native apps, SMS reading, payouts or wallets, Account Aggregator, attendance, purchase orders, GST matching, lending, forecasting, benchmarks. Add one only when three paying firms ask for it.

### Technical choices

- **One web app** (Next.js, TypeScript, PostgreSQL) that works on phones. It is cheap to run and needs no app store approval.
- **WhatsApp Cloud API** directly from Meta, added in release 3.
- **AI only reads messages and suggests.** Normal code does all totals and balances.
- Amounts stored in paise as whole numbers. Every edit is logged with who and when.
- Each firm's data is separated and covered by tests. Hosted in India, with daily backups and a tested restore.
- Duplicate check: bank reference (UTR/RRN) first; otherwise account, date, amount, description and running balance. Uncertain matches go to a person.

### Main records

Firm, User, Site, Bank account, Bank transaction, Allocation (site, category, amount), Vendor, Vendor rule, Float advance, Cash expense, Bill (paid or unpaid), Client receipt, Attachment, Audit log.

## 5. Build and pilot together

Release 1 is small enough to build now, so there is no need to pilot on spreadsheets. The slow parts are finding contractors, Meta's business verification, and watching whether people keep using it.

| Stage | You do | Product | Move on only if |
|---|---|---|---|
| **A. Weeks 1–2** | Talk to 15 contractors; get sample statements with consent; start Meta verification; try Onsite, Aasaan, Powerplay and CashBook | Release 1 | 5 firms share a real month of data, and at least 60% of their spending by value is digital or goes through site advances |
| **B. Weeks 3–6** | Run 5 firms; give each a free first report, then charge ₹1,999 | Release 2 | **3 of 5 pay**, and 70% of prompts are answered within 24 hours |
| **C. Weeks 7–12** | Reach 10 paying firms; sign up 3 accountants | Release 3 | 8 of 10 renew, and support is under 2 hours per firm per month |
| **D. Months 4–6** | Grow through referrals and accountants to 25 firms | Release 4 | At least half of new firms come from referrals or accountants |
| **E. Months 7–12** | Grow to 70 firms in the same city | Only what paying firms request | Fewer than 3% of firms leave per month |

**If a gate fails:**
- **Firms won't pay:** offer the report as a done-for-you service through accountants.
- **Supervisors don't reply:** have the owner's office staff classify payments, and keep supervisors to float only.
- **Mostly cash:** lead with site float and drop bank matching.
- **Fails again after one change:** stop.

## 6. Money

These are planning assumptions. Replace them with real figures after the pilot.

| Per firm, per month | ₹ |
|---|---|
| Price, before GST | 1,999 |
| Payment fees (about 2%) | −40 |
| WhatsApp (about 900 messages at ₹0.145) | −130 |
| AI and storage (guess, measure in pilot) | −150 |
| **Left over** | **about 1,680** |

| Goal | Monthly cost | Firms needed |
|---|---|---|
| Cover running costs | ₹15,000 | **9** |
| Also pay founders ₹1,00,000 in total | ₹1,15,000 | **69** |

At 69 firms and 2 hours each, support takes about 138 hours a month, close to one full-time person. **Support time, not server cost, is what can break this business.** Track it from the first firm.

**Spending rules**
- Set a fixed personal limit before starting, and don't borrow. Suggested: ₹50,000 up to the end of stage B.
- Keep your current income until about 40 firms pay.
- Offer two months free on annual payment from stage C. That brings in cash early without an investor.

## 7. Getting customers

1. **First 5:** people you or your family know, plus one introduction from each. Visit in person.
2. **The offer:** "Give me last month's statement. I'll show you where every rupee went, by site." The first report is free and is the demo.
3. **Accountants:** pitch less month-end chasing. Give them free access to all their clients. Test a referral fee only where their professional rules allow it.
4. **Proof:** with permission, publish what each pilot found, such as unexplained spending or duplicate payments.

## 8. Weekly scoreboard

- Paying firms and renewals
- Share of spending explained within 24 hours, **by value**
- Unexplained value at month-end (target under 5%)
- Supervisors active this week
- Owners who opened the report without a reminder
- Support hours per firm
- Money or errors found for customers

## 9. Before real customer data goes in

- Written consent covering what is collected, why, and how to delete it
- Bank account numbers masked, files encrypted, access limited by role
- Legal and tax advice on terms, GST registration and privacy law (main duties begin around May 2027)
- Clear wording that this supports the accountant and does not replace the books

## 10. Next step

Start city: **Chennai**. Releases 1 and 2 are built, plus voice entry, and tested with made-up data. PDF statements, password reset, unpaid bills and estimated margin were brought forward. Payments from bank emails, bill photo reading and phone notifications are also built. Next: match payments to bills by name and amount, name a vendor once, and suggest a vendor's usual sites. After the first test with a contractor: supervisors send a payment request before the owner pays. Still to come: WhatsApp and Tally import. See `web/README.md` and `web/DEPLOY.md`.

Hosting starts on free plans for a demo. **Before the first paying customer**, move to paid hosting: Vercel's free plan is for non-commercial use only, and Supabase's has no backups. This is part of the monthly running cost in section 6.

**Needed from you:** meet the first five contractors, and get one real Excel or CSV statement from each, with their consent.

## Sources and unknowns

- [Google rules on reading Gmail](https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification), [Google Play SMS rules](https://support.google.com/googleplay/android-developer/answer/10208820?hl=en)
- [WhatsApp AI chatbot restrictions](https://telecomtalk.info/whatsapp-ai-ban-faces-indias-competition-watchdog/1015411/), [WhatsApp India message rates](https://m.aisensy.com/blog/whatsapp-api-new-pricing/)
- [Privacy law timeline](https://taxguru.in/corporate-law/dpdp-act-status-2027-readiness.html)

These were read as search summaries, not full pages. Recheck rates and rules before release 3. Still unproven: contractors' cash share, willingness to pay ₹1,999, supervisor reply rates and support time.
