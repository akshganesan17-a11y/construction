# Construction Money-Flow App — Business Plan Summary

Prepared: 28 December 2026

## One-line idea

A CRED-like money-flow assistant for small construction companies and contractors: whenever money moves, the app captures the transaction, asks the right person two simple questions, and updates the project-wise ledger automatically.

Working positioning: **“Every rupee explained. Every project’s profit visible.”**

## Problem statement

Construction companies do not only need accounting. They need to know, while work is happening:

- Which project is making or losing money?
- Where did this payment go?
- Who approved it?
- How much is still payable to suppliers, labour and subcontractors?
- How much has the client paid, and how much is still receivable?
- Is a project crossing its material, labour or total budget?
- Will there be enough cash next week for wages and supplier payments?

Today, this information is scattered across bank accounts, UPI apps, SMS, email, WhatsApp bill photos, site notebooks, Excel sheets and Tally. The bank statement shows that money moved, but not why it moved, who spent it, which project it belongs to, or whether it was an advance, part-payment, personal expense, internal transfer or final settlement.

The result is delayed and unreliable visibility. Owners often discover project losses, duplicate payments, missing bills or cash shortages only at month-end, when the CA reconciles everything. By then, the money is already spent.

## Why existing tools do not fully solve it

### Tally and Zoho Books

Tally and Zoho Books are accounting systems. Zoho already supports bank feeds, categorisation rules, reconciliation, receipt scanning, projects and budget-versus-actual reporting. Tally is deeply trusted by accountants and CAs in India.

The gap is not basic accounting. The gap is **capture at the moment money moves**, in a form owners and site supervisors will actually use. A supervisor on site does not want to open accounting software and fill a long form. An owner does not want another dashboard that is updated only after the accountant catches up.

### Construction ERPs

Construction-specific software exists for BOQ, labour, vendor bills, GST, TDS, approvals and project costing. These products can be powerful, but they may be heavier, more expensive or more process-driven than a small contractor wants. The opportunity is a lighter, mobile-first and WhatsApp-friendly layer for firms that still run on calls, notebooks and Tally.

### CRED-like personal finance apps

CRED shows that users respond well when financial information is collected automatically and presented beautifully. It combines sources such as financial email/SMS reading with consent and Account Aggregator bank data. But CRED is built for individuals and credit cards, not project-wise construction money flow, site teams, subcontractors, retention, advances and client receivables.

## Target customer

Start narrow:

- Small and mid-sized contractors, builders and interior firms in India
- Roughly 5–100 employees
- Running 2–20 active projects/sites
- Owner personally approves or makes many payments
- Site supervisors spend money or collect bills
- Accountant/CA uses Tally or Zoho
- Current system is WhatsApp + Excel + notebooks + bank statements

The first wedge should not be “all business owners.” Construction has specific workflows that make the product valuable and defensible. Adjacent verticals can come later: interior firms, fabrication workshops, event production, clinics with multiple branches, or other project-based businesses.

## Solution

### Core experience

When a transaction is detected, the responsible person receives a simple prompt:

> ₹42,000 debited to Ramesh Kumar. What was this for?  
> [Labour] [Material] [Subcontractor] [Personal] [Other]  
> Which project?  
> [Site A] [Site B] [Office]

If the vendor was seen before, the app asks:

> Same as last time — Labour, Site A?  
> [Yes] [Change]

The owner sees a live view of:

- Bank and cash balances
- Money in and money out today/this week
- Project-wise spend, budget used and estimated margin
- Unclassified transactions needing details
- Pending supplier, labour and subcontractor payments
- Client advances, bills raised, collections and receivables
- Alerts for large, duplicate, unusual or unrecognised transactions

### Voice-first, AI-native experience

Voice should be a primary input, not an extra feature. Many owners and supervisors already prefer calls and WhatsApp voice notes over typing forms, especially on site.

Users should be able to speak in English, Hindi, Tamil or mixed language such as Tanglish/Hinglish:

- “Site A ku cement ku 42,000 pay panniten” → create/classify a ₹42,000 cement expense for Site A, then ask for confirmation.
- “How much cash is left this week?” → answer with bank/cash balance, expected collections and payments due.
- “Site B profit eppadi irukku?” → summarise billed, collected, spent, pending payments and estimated margin for Site B.
- “Who all pending payment?” → list suppliers, labour and subcontractors waiting, sorted by amount/age.
- “Tomorrow wages ku evlo venum?” → estimate wage cash needed from attendance/labour records.
- “Send today’s cash-flow update” → generate a short voice/text briefing and, if needed, a PDF/Excel report.

The AI layer should understand intent, extract amount/vendor/project/category, match the entry to a detected bank transaction, detect duplicates, ask only for missing details, and confirm before saving. Voice alone should not authorise a payment; payment release needs explicit confirmation in the app, with approval limits and audit trail.

This makes the product AI-native: AI is not a chatbot added on top, but the capture, classification, reconciliation, alerting and reporting engine. The interface can be voice, WhatsApp, prompts and dashboard together.

### Transaction capture channels

No single source captures everything, so the product needs a hybrid capture engine:

1. **Bank email alerts** — parse alerts from known bank senders after user consent, or let users forward alerts to a dedicated address.
2. **Android bank SMS** — where permitted and approved, process only bank transaction messages; ignore OTPs and personal messages. iPhone cannot provide SMS inbox access, so iOS needs other channels.
3. **WhatsApp capture** — supervisors forward payment screenshots, bill photos or voice notes. AI extracts amount, vendor and date, then asks for project/category confirmation.
4. **Statement import** — upload bank statement CSV/PDF; uncategorised transactions enter the same “Needs details” queue.
5. **Payment partner** — supplier/labour payouts and client collections routed through partners such as RazorpayX/Cashfree-style infrastructure can send instant webhooks with UTR/status. Capture project/category/approval before payment where possible.
6. **Account Aggregator partner** — later, through a regulated partner structure, fetch bank transactions with consent. This is not a simple direct API integration for an unregulated startup.
7. **Manual/cash entry** — quick entry for cash expenses with bill photo, payer, project and category.

Transactions from multiple sources must be deduplicated using UTR/RRN where available, plus amount, time, account and counterparty.

### Unknown transaction workflow

Unknown transactions are the heart of the product.

- The transaction enters a “Needs details” inbox.
- The payer is asked first; the owner/accountant is escalated to if there is no response.
- Smart suggestions are shown from vendor history.
- Until classified, the amount affects bank balance but remains “Unclassified” and does not distort project profit.
- A daily digest prevents notification spam.
- Month-end exception reports show anything still unexplained.
- “I don’t recognise this” immediately alerts the owner as a possible unauthorised transaction.

The system must handle more than expenses: personal payments, internal transfers, cash withdrawals, advances, part-payments, refunds, reversals, loan EMIs, bank charges, GST/TDS-related payments, client receipts, partner contributions and split expenses across projects.

## Product scope

### MVP

- Company, projects/sites, users and roles: owner, partner, accountant, site supervisor
- Transaction inbox with classify prompts
- Email-alert parsing and/or statement import
- WhatsApp bill/screenshot capture
- Voice-note capture and voice questions for cash-flow/project updates, with confirmation before saving
- Vendor memory and one-tap repeat classification
- Project-wise spend and budget alerts
- Pending payments and client receivables
- Daily owner digest
- Excel/CSV and Tally-friendly export for the CA
- Audit trail: who classified, approved or edited each transaction

### Phase 2

- Payouts to suppliers/labour through a payment partner
- Virtual accounts/UPI IDs per client or project for collections
- Approval limits and multi-owner approval for large payments
- Labour attendance/wage calculation
- Subcontractor running bills, advances, retention and TDS tracking
- Material purchase orders, delivery confirmation and bill matching
- GST purchase register and GSTR-2B matching support

### Phase 3

- Account Aggregator/bank-feed partnerships
- Cash-flow forecasting
- Credit-readiness reports for working-capital loans
- Benchmarks: cost per sq. ft., material/labour ratios, vendor price comparisons
- Adjacent project-based verticals

## Business model hypothesis

Pricing must be validated, but a plausible starting model:

- ₹999–₹2,999 per company per month for small contractors
- Higher tiers by number of projects, users, bank accounts and transaction volume
- Setup/onboarding fee for importing projects, vendors and opening balances
- Optional per-payout fee or partner revenue share when payments run through the platform
- Later: lending/insurance referrals only with consent and suitable partners

The product must save the owner more than it costs: fewer leakages, faster collections, less accountant rework, and earlier warning when a project is losing money.

## Go-to-market

Start with concierge pilots, not a public launch.

1. Interview 15–20 contractors/builders/interior firms.
2. Ask to see how one week of payments is currently tracked.
3. Run a manual pilot: import transactions, send prompts, produce a project-wise report.
4. Measure response rate, time saved, unclassified percentage and whether the owner uses the report.
5. Convert 3–5 firms to paid pilots before building deep integrations.
6. Use CAs/accountants as channel partners because they feel the month-end pain and already have trust.
7. Expand through contractor associations, material suppliers, local business networks and referrals.

## Industry gap

The gap is between three worlds:

- **Banks/UPI apps** know money moved, but not the business reason.
- **Accounting software** knows the books, but only after someone enters and classifies data.
- **Site teams** know what happened, but communicate through WhatsApp, calls and notebooks.

Nobody owns the simple moment in between: **“Money just moved — tap twice and tell us why.”** For small construction firms, that moment is where data quality is won or lost.

## Moat: why copying is harder than it looks

The honest answer: the basic idea and screens can be copied. There is no strong moat on day one. A competitor can reverse-engineer the prompt flow, build a dashboard and add SMS/email parsing.

The moat must be built from assets that accumulate:

1. **Workflow embedding** — Once owners approve payments, supervisors classify expenses and accountants close the month from the system, switching means retraining the whole firm and losing history.
2. **Construction-specific data model** — Projects, BOQ categories, labour trades, subcontractor advances, retention, running bills, client milestones and material deliveries are not generic expense categories.
3. **Vendor and transaction intelligence** — The system learns each firm’s vendors, usual categories, project patterns, duplicate signals and abnormal payments. Accuracy improves with use.
4. **Trust and permissions** — Financial data access is sensitive. A trusted brand, clear consent, security, audit trails and CA acceptance are hard to copy quickly.
5. **Distribution through CAs and local networks** — If accountants recommend it because month-end becomes easier, acquisition becomes cheaper and stickier.
6. **Payment rails integration** — If collections and payouts run through the product, it becomes part of daily money movement, not just reporting.
7. **Benchmark data** — With enough firms, anonymised benchmarks on cost per sq. ft., category ratios and vendor pricing become valuable and difficult to replicate.
8. **Service and onboarding** — Small contractors may need handholding in their language. A competitor with only software may lose to a product that successfully changes behaviour on site.

Why incumbents may not copy immediately:

- Zoho/Tally serve broad accounting markets; a construction-specific, WhatsApp-first capture layer may be too niche and support-heavy.
- Construction ERPs often sell heavier workflows; simplifying to two-tap capture may conflict with their existing product and pricing.
- CRED serves consumers; B2B construction workflows, CA exports and site-team behaviour are a different business.
- Banks and payment companies see transactions but usually do not build deep project-costing workflows for small contractors.

That said, if the product proves demand, larger players can copy features or acquire. Speed, niche focus, customer intimacy and distribution matter more than secrecy.

## Key risks

- **Access to transactions:** SMS/email coverage is incomplete; iOS limits SMS capture; Account Aggregator access needs regulated partners.
- **User behaviour:** If owners/supervisors ignore prompts, data remains incomplete.
- **Trust/privacy:** Reading financial messages requires explicit consent, strict filtering, encryption, revocation and no OTP collection.
- **Accounting correctness:** The product must not create wrong books. It should complement Tally/Zoho and give CAs clean exports.
- **Cash expenses:** Cash will always need manual/photo capture and controls.
- **Support burden:** Small firms may need onboarding and language support.
- **Competition:** Zoho, Tally, construction ERPs and new AI tools can add similar capture features.

## Validation metrics

Before scaling, prove:

- At least 70–80% of detected transactions classified within 24 hours
- Median classification time under 15 seconds
- Unclassified transactions below 5% at month-end
- Owners open/use the daily or weekly report without being chased
- Accountant saves measurable month-end reconciliation time
- At least 3–5 firms willing to pay after a manual pilot
- Clear evidence of leakage caught, duplicate avoided, collection accelerated or loss-making project identified earlier

## Bottom line

This is not a generic expense tracker. It is a **project money-flow control system** for construction firms that currently lose visibility between bank transactions, site spending and accounting.

The product wins if it makes classification almost effortless at the moment money moves, gives owners live project profit/cash visibility, and makes the CA’s month-end easier. The idea can be copied; a trusted, embedded, construction-specific workflow with learned vendor data, CA distribution and payment integration is much harder to copy.
