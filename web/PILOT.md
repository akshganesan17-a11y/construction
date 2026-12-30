# Site Money commercial pilot

## Start locally

Use Node 22. In web run `npm ci`, then `npm run seed` and `npm run dev`. Use the synthetic sign-ins in DEMO.md. Seeding is for an isolated local database. Never seed a customer database. The migration runs on first database access. Existing firms receive fourteen days from migration, even if you enable billing later. Review trial dates before rollout.

## A five-minute demo

1. Open /start and try the interactive /start/demo walkthrough. Explain the one-firm price and sign in as the demo owner.
2. Open Setup, choose a supervisor and select only the assigned sites. Existing accounts and newly created supervisors start with all sites. Set restrictions before sharing credentials. The supervisor keeps access to their own historical cash records.
3. On a phone sign in as the supervisor. Choose English or Tamil for common tasks, mark attendance, and add a site expense. An already open supervisor form can queue an expense and its photo offline. Reopen My entries with the same account and browser to retry. The IndexedDB queue resides on this device until submission. Use a private device. Do not clear browser data while anything is pending.
4. As owner accept the expense. Open Wages for the rolling seven-day breakdown and individual WhatsApp shares. Check any missing rates. The balance includes earlier days and advances.
5. Add a material bill with quantity, unit and actual invoice tax. Under Materials, stages & GST, set a budget for that site using the same name and unit. A linked payment will not add the invoice again. Check possible duplicate costs under Bills. Only confirm when you know the records refer to the same payment.
6. Add a client bill with a stage name. When the money arrives match the bank entry to that bill. Open Stages to inspect and share amounts billed, collected and due. Review GST by month, including settled bills, then export to CSV or print to PDF. Closed bills are excluded. This is an invoice register, not a tax filing or credit eligibility calculation.
7. Share the weekly report, export bank CSV or download the full Excel workbook. Check bank counts and totals independently against the original statement.

## Take payment

- Start with the invite flow. Keep PUBLIC_SIGNUP false until your host is configured to limit automated sign-ups and you have an identity verification and abuse process. Setting it true allows anyone to create a firm without proving ownership of their email or phone. SALES_WHATSAPP takes international digits only, including country code, and enables the sales contact link on /start.
- Default billing is off. Set BILLING_ENABLED=true and supply RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and a distinct RAZORPAY_WEBHOOK_SECRET on the server. Use test mode and a separate test database first. Configure the provider webhook for payment_link.paid at https://YOUR-HOST/razorpay with that webhook secret. Rebuild and restart after changing settings.
- Owners choose a prepaid month (₹1,999) or year (₹19,990) at /plan. These are final amounts collected in INR. Confirm your tax treatment, invoicing, terms and refund policy before taking payments. There is no automatic debit. Return to /plan and refresh after payment. A captured payment with a verified webhook extends the later of current access and the payment processing date. Duplicate events do not extend twice.
- Check the paid date and reference in /plan against the Razorpay dashboard. Test webhook replay and an expired trial. Financial entry and incoming bank alerts pause on expiry. Records, exports, account security and renewal remain available. Reconcile missed alerts by statement after renewal.
- Do not mix test and live keys, webhook secrets or databases. Reconcile refunds, disputes and missed webhooks manually. The app does not issue tax invoices for subscriptions or revoke access on refunds automatically. Never put keys in repository files.
- Before launch follow DEPLOY.md, including certificate verification, restore testing and consent. Validate real redacted bank samples, OCR, account access, prices, support time and renewals with pilot firms. Test any mail or SMS automation separately.

## Scope and known limitations

Site Money is an independent implementation using the public feature descriptions on https://www.ledger7.com/. There is no access to its internal implementation. No customer data or proprietary assets were imported.

The site estimate charges recorded daily wages in excess of named labour payments. When labour bills overlap, wages lack rates, agreements or cross-site payments make allocation uncertain, or a duplicate is suspected, check the cost breakdown before relying on a margin. Match recorded payments to bills. Equal-amount suggestions cannot detect every unlinked or partial payment. Budget quantities are single material per invoice. The register relies on the invoice's actual tax and HSN/SAC. Same-state totals are split in paise with any odd paise assigned to SGST. Have an accountant verify.

Tamil covers selected supervisor tasks. An internet connection is required to load the app, sign in, use voice and submit attendance. Offline submission is limited to supervisor expenses saved while the form is open. WhatsApp links prepare text and require the sender to confirm. Excel/CSV import supports bank statements and outstanding bills. Use Bills → Import bills and download the template. Each batch accepts up to 1,000 unpaid invoices, rejects duplicate bill numbers per party and rolls back all rows on a validation error. No general historical ledger migration, hosted backup service, GST return filing or automated WhatsApp bot is included.
