# Changes

**Live since Dec 29, 2026** (commit 21cd4e1, owner's OK): everything below, with migrations 008 to 019 applied to the live database.
Stripe's live keys are set up since Dec 31 (GO_LIVE_CHECKLIST.md). Before this, live was the Sep 15 version (52b6d2c).
Add new, not yet live changes under a "Not live yet" heading here.

## Not live yet

Nothing.

## Live

Live since Jan 1, 2027, 10:44 PM (5e31e3c, owner's OK):
- **Run agent:** a key saved in Netlify that isn't a whole Claude key gets its own message, and spaces, quotes or "Bearer" pasted with it are ignored
  (Jan 1: Claude refused the first key saved). Tests: `agent-run.mjs`.

Live since Jan 1, 2027, evening (894ebc5, owner's OK), with migration 020 applied:
- **Attention page** (Nick, Jan 1), under Projects: what needs Nick and isn't project work. Needs **migration 020** (`job_meta.deadline`).
  - List: emails with no answer, money to collect (late payments moved here), sales tax, his own reminders (once, monthly, yearly), yearly events
    (45 days ahead), wraps that turned 2 or 3 years old. Older wraps are added by hand. "Needs you" in Projects and its number are only projects now;
    clients with no estimate yet and late payments are here, and in the bell under "Attention".
  - Calendar: the same things plus deadlines and installs. Every day is the same fixed square; what doesn't fit becomes three dots, and tapping the day lists everything beside it (below it on phones and narrow windows). The whole month always fits the window without scrolling. Each job page has a new "The client needs it by" date. The agent's `deadline`
    is saved there when it is a date (`AGENT_API.md`).
  - Settings: days ahead for tax and events, the two wrap ages, the "old wrap" email text. Sales tax filing stays at every 3 months to start; the
    Comptroller assigns it by letter, so Nick has to match his.
  - Gmail: the page asks Google directly (`gmail.metadata`: who, when and subject, never the text; it can't send). Nothing runs on our server, no credits.
    About an hour per connection, then "Reconnect Gmail". Before first use: turn on the Gmail API in the Google Cloud project that
    Drive uses (the page shows the link). **Tested only with a stand-in Google; try the real one on the test site.**
  - Reminders and old wraps are saved as settings (`att_r_…`, `att_w_…`), so they are in the backup. What was done is in `notif_state`.
  - Tests: `attention.cjs`, `themes.cjs`, `notifications.mjs`.
- **Run the email agent from the app** (Nick, Jan 2). No migration.
  - Attention, first section: "Run agent" starts it right away in Claude, and shows the last run, a link to it, and the next one.
  - Settings → Data, "Email agent: run times": on or off, up to 6 times (on the hour or half hour, Houston time) and the days. **Starts off**, with 8:00 am and 2:30 pm filled in.
  - How: `agent-run.js` (button and times), `agent-timer.js` (wakes every 30 minutes, **only on the live site**), `_shared/agent-run.js`. They start one scheduled
    task in Claude, "Inkable app: email agent", through its web address and key. They only start it: the instructions are in the task and in the agent's rules file.
  - The times and the last run are in **Netlify Blobs** (`@netlify/blobs`), not the database, so the timer never wakes the database. They are not in the backup.
  - Needs in Netlify, Production only: `AGENT_RUN_URL` and `AGENT_RUN_TOKEN` (secret), then an upload so they take effect (Nick added both Jan 1). Without them the page says it isn't set up. On the test
    address the button is always off.
  - Credits: the timer itself about 1 to 2 a month (estimate). Each agent run uses the app, which keeps the Netlify database awake: about 1 to 3 credits a run
    (estimate), so better after the move to Neon.
  - **Tested only with a stand-in Claude.** The first real press of the button is the real test.
  - Tests: `agent-run.mjs`, `agent-run.cjs`.
- **Backup reminder** (Nick, Jan 1): only in the bell, under "Reminders". It is no longer in "Needs you".
  How often is picked in Settings → Data, under Download Backup (every week, 2 weeks, month, 3 months, never; starts at every week). It replaces the "30 days"
  box in the Reminders tab; an old saved number there is ignored. Counted in whole days from the last download, only while the Dashboard is open: nothing runs
  on the server. No migration. Tests: `notifications.mjs` (N6).

Live since Jan 1, 2027 (b969f64, owner's OK), looks only:
- **Themes** (Jan 1): Black & White, Night and Shop Blue, picked in Settings → Themes, one for the Dashboard and one for the
  client page (both Black & White until you choose). Tapping one tries it on; Save Settings keeps it on every device. The palettes are in `themes.js`: a new one is
  one line there. The fonts are in `fonts/`, no longer from Google (except DM Mono and the pricer's Poppins). No migration. Tests: `themes.cjs`.
- **Client page, looks only:** bigger text, full-width buttons on phones, clearer second button ("Pay in Full" looked switched off), no emoji. The
  printed estimate is unchanged. Settings → Branding → "Client page color" still wins over the theme's button color.
- **The real logo** (Nick's file, Jan 1): the client page had a damaged copy (no fox, a stray line at the edge). `logo.png` on light, `logo-cream.png` (same
  drawing in the shop's cream, #fff1da) on dark, picked by the theme; also in the Dashboard's top bar and login. The PDFs already had the right one.
  A logo uploaded in Settings → Branding still replaces it on the client page.
  `logo.png` has ABLE filled with white (Nick, Jan 1) so it stands out on colored bars.
- **Shop Blue** (Nick, Jan 1): white page and rows; cream only on the number boxes, and on the client page's boxes and estimate (it prints on white).
  That color is the theme's `box` in `themes.js`.
- **Black & White** (Nick, Jan 1): the same as Shop Blue, with a black bar and the logo (`logo-white.png`) and text on it in white. Night keeps the cream logo.
- **One-color icons instead of emoji** in the Dashboard (Nick, Jan 1): a small icon font, `fonts/icons.woff2` (Phosphor, free license). How it works is
  in the comment next to `font-family:Icons` in `index.html`. Menus, hover hints and printed lists are words only. `themes.cjs` checks that they show.
- The setup rate in the pricer no longer runs off the side on small phones.

Before that:
- Card checkout is cards only: Link is hidden, which brought bank payments, Klarna and a ticked "Save my information". Every call to Stripe uses one
  fixed Stripe version (`_shared/stripe.js`). Tests: `new-z.mjs`. Live since Dec 31 (f09ec7c); the live checkout page opens, cards only. A real $5.60 payment and its refund worked (Dec 31).
- v2.37: six bug fixes (proof page buttons, status race, Sales greying, sync indicator, modals/Escape/tablet drag, contact email).
- v2.38: Processing Fee checkbox + Settings rate.
- Stripe Checkout payments (create-checkout-session, stripe-webhook, proof page pay buttons).
- Fix: payments can no longer be wiped by a Dashboard save. The server now merges payment lists by id
  instead of replacing them; deleting a payment sends an explicit `removedPaymentIds`. The webhook
  appends its payment in a single atomic database statement. Tested against Postgres (PGlite).
- Fix: re-saving a job no longer wipes stored estimate/invoice PDFs on the server.
- Fix: Sales/Reports totals include the card processing fee.
- Fix: estimate save goes to the server first; a full browser storage now shows a warning instead of losing the save.
- Client page works before a proof exists: shows the estimate and pay buttons; proof area says
  "being prepared". Client link can be created before a proof (status only moves to
  "Awaiting Proof Approval" if a proof exists). Client link now uses the address the Dashboard is
  opened from (so the test address gives test links).
- Estimate visual: one Drive file per job (PDF for several images), shown on the client page next
  to the estimate, no approve/reject. Needs migration 008 (new column).
- Card payment alerts: a toast + notification-bell entry when a sync brings in a new Stripe
  payment, plus the "50% paid" toast. Once per device.
- Only one open Stripe checkout per job: starting a new one cancels the previous unfinished one
  (completed payments untouched). Paying deposit then balance minutes apart still works.
- Dashboard job totals use the total frozen when the estimate was saved (same as client page /
  Stripe), so changing shop rates no longer changes old jobs. Older jobs fall back to recalculating.
- Decision: same price for every payment method; Processing Fee box stays ON by default.
- Reports review fixes:
  - Tax Report and Print now use the period on screen (Month/Quarter/Year + ◀ ▶), so any past
    month/quarter/year can be printed. Before, both always printed the CURRENT period.
  - Reports counted pricer expenses (Materials, Design, Install, Setup, Hardware) twice: once by
    the job's save date and again as "extra". Profit was understated by that amount.
  - Week = last 7 whole days (was a rolling window that could drop a payment from 7 days ago), and
    weeks can now be browsed with ◀ ▶. Period end dates cover the whole last day.
  - Trend chart follows the period being browsed and uses the same ranges as the totals.
  - Job profit (Sales + Reports) = total minus sales tax minus expenses, so the card fee is counted
    the same way everywhere. Uses the frozen estimate when there is one.
  - Printed Sales list: excluded jobs are still listed but no longer added into the totals.
  - Payment and expense dates use a date picker (free text could silently drop a payment from
    every report if the date didn't parse).
- Only COMMITTED jobs count as owed (paid something, or status Proof Approved / In Production /
  Done): Reports "Balance owed", unpaid/partial counts, Sales sidebar badge, overdue reminders and the
  printed Sales totals. Open estimates show an "Estimate" badge in Sales instead of red "Unpaid".
- Stripe's fee is recorded automatically as a job expense ("Stripe card fee") when a card payment
  arrives: the exact fee from Stripe, or 2.9% + 30c marked "(estimated)" if the lookup fails.
- Expenses are now merged on the server like payments (so a Dashboard save can't wipe the Stripe fee);
  deleting an expense sends an explicit removedExpenseIds.
- Pricer ↔ Projects/Sales review fixes:
  - Unsent changes are no longer lost. A save that failed to reach the server (offline/hiccup) was
    overwritten by the next sync. Failed saves now wait in an outbox, are re-sent first, and the
    Dashboard won't replace its copy until they're delivered. Also re-sends as soon as the device is
    back online.
  - The pricer tracks the job it's editing by id. Before: changing the Est # created a duplicate job,
    and typing an Est # another job already used overwrote that other job. Now: rename updates the same
    job; a clashing Est # is blocked with a message. Exported PDFs attach to the right job.
  - Re-saving a job keeps its date (from the pricer's Date field) instead of resetting it to today,
    which moved old jobs' costs into the current Reports period and reset reminders.
  - Reports "Est. / Invoices" counts jobs with a generated invoice (was always 0).
- Projects / Sales / Clients review fixes:
  - Sorting by date compared the text ("Apr" < "Oct" < "Sep"), so "newest first" was really
    alphabetical by month. Now real dates. Est # sorts as numbers (EST-999 before EST-1000). Status sort
    includes Awaiting Approval and In Design Revision (they sorted like "Send Estimate").
  - Sales list is newest first (it was in alphabetical month order from the server).
  - Changing status to "Awaiting Proof Approval" from the Projects list dropdown now clears the
    client's old response, same as the job window already did.
  - Search also finds jobs by the billing name on the estimate (jobs with no client record).
  - Client detail shows "Paid to date" and "Owed now", and paid-of-total per job, newest first.
- Final review pass:
  - Pricing math checked: 60 random estimates (flat/material lines, design, install hourly/flat,
    discounts, minimum charge, tax-exempt, card fee) give the same total in the live preview, the PDF,
    the saved job and Sales. No changes needed.
  - Outbox hardening: a change the server keeps rejecting (e.g. an offline edit to a job that was then
    deleted) no longer blocks all syncing. Other queued changes still go out; after 5 rejections it's
    dropped with a red notice. Changes that just couldn't reach the server are never dropped. Deleting a
    job clears its queued edits.
  - Restore-from-backup message now says what it really does (puts backed-up jobs/clients back; keeps
    anything added later) instead of claiming everything newer is lost.
- End-to-end check (pricer → server → Sales, Reports, client page) on 24 varied jobs: totals, paid,
  balance and status match everywhere. Two fixes from it:
  - Client page now shows a "Minimum Job Charge Adjustment" row, so its rows add up to the total for
    jobs under the shop minimum (the total itself was already right).
  - Status "Send Proof" (your to-do) showed the client "Proof Sent"; it now says "Proof Ready".
- Settings fixes:
  - The card processing fee rate didn't load into Settings, so saving ANY setting reset it to 2.9%.
  - Typing 0 in any setting (print cost, card fee, a "my cost") was replaced by the default.
  - Deleting a default vinyl/laminate/substrate didn't stick: it came back the next time Settings
    was saved.
- New settings (Settings → Business and Data):
  - Contact details (email, phone, Instagram) used on PDFs and the client page. Client page now has
    tap-to-call, "Text us" and Instagram links (replaces the "messaging coming soon" placeholder).
  - Deposit % (default 50): client page "Pay X% Deposit" button, the Stripe charge, and the
    "deposit paid — ready to start" alerts.
  - Sales tax rate (default 8.25%) for NEW estimates; each job keeps the rate it was priced with
    (older jobs stay at 8.25%).
  - Default notes and terms, pre-filled on every new estimate.
  - Change password (needs the current password; min 8 characters).
- FIX: the Dashboard's server address was hard-coded to the LIVE site, so the test address saved
  through the live site's old server code. It now uses whichever site it's opened from.
- Data tab text corrected: data lives in the cloud; the backup file is an extra safety copy.
- Per-job deposit %: a "Deposit to start" box in the pricer (starts at the Settings default). The client
  page button, the Stripe charge and the deposit-paid alert use that job's %.
- Phone placeholder: phone is blank by default; client page shows "Phone line coming soon" (no
  call/text links) and PDFs show "Coming soon" until a number is entered in Settings → Business.
- Job status is protected: each status change is time-stamped, and the server keeps the NEWEST
  change. A Dashboard save from a copy that hadn't synced can no longer undo a client's approval or
  change request. Needs migration 009 (status_at column).
- New Installs tab (📅): jobs grouped Overdue / Today / Tomorrow / Next 7 days / Later, plus approved or
  in-production jobs with no install date. Shows time, client address and phone, and the amount still
  to collect. Sidebar badge = overdue + next 7 days. Done and excluded jobs are left out.
- Backup reminder in the bell when no backup has been downloaded in 30 days (Settings → Reminders);
  clicking it opens Settings → Data. The last backup date syncs across devices.
- Phone: when no phone is set, it's simply left off (client page and PDFs) — no "coming soon".
- Client email field (client form + new-client picker; shown in client details). Needs migration 010.
- "✉ Email link" button in the job window's client-link section: opens your email app with a ready
  message to the client (first name, job, the link; says "proof ready" or "estimate + deposit"
  depending on whether a proof is uploaded). Nothing is sent until you press Send.
- Notifications without refreshing: switching back to the Dashboard tab/window checks for news right
  away (max once per 30 seconds), on top of the 5-minute timer. (Found in the first real test: card
  payment alerts only appeared after a refresh.)
- TESTED on the test address (Oct 16-17): declined card, 50% deposit, remaining balance, paid in full,
  Dashboard payment + Stripe fee, Email link — all worked as expected.
- CoreBridge-style additions:
  - Clients accept the ESTIMATE online: client page shows your terms, a typed-name signature and an
    "I agree" box. Accepting records name, date and the exact total; if you re-price the job, the client
    is asked to accept again. Accepted jobs count as committed (money owed), get an ACCEPTED tag in
    Projects, show "Estimate accepted by…" in the job window, and alert you (toast + bell). The job
    status is NOT changed automatically. Needs migration 011.
  - Stripe receipts: checkout pre-fills the client's email and asks Stripe to email them a receipt
    (live mode only — Stripe never emails in test mode).
  - Work Order (⋯ menu): a one-page production sheet with NO prices — items, sizes, qty, sqft, media,
    laminate, substrate, design/install, client contact, install address/date, notes, proof link, and
    a checkbox per item.
  - Copy as New Estimate (⋯ menu): opens the pricer with the old job's items as a new estimate (new
    Est #, today's date and tax rate). The original is untouched.
  - Search also looks at item descriptions, vehicle info and notes.
- Accept & Pay in one step (client page): name + "I accept" box, then "Accept & Pay X% Deposit" or
  "Accept & Pay in Full" goes straight to Stripe; "Accept now, pay later (cash or check)" link. The
  server refuses a first payment without an accepted estimate for the current total.
- Estimate validity (Settings → Business, default 30 days): every save is a (re)quote. Client page and
  estimate PDF say "valid for 30 days, until <date> — material prices change often". After that date,
  an un-accepted, unpaid estimate shows "expired — contact us for an updated quote" and can't be
  accepted or paid (enforced on the server). Once accepted, the price holds. Older jobs don't expire.
- Validity wording made more formal ("valid for 30 days, through <date>. Due to fluctuating material
  costs, pricing is subject to change after this date.") on the client page and estimate PDF. On the
  client page it now sits WITH the estimate ("Valid through" next to the Total + a notice under the
  estimate details), not in the Accept & Pay box; hidden once the client has accepted or paid.
- Phone and tablet layout (screens up to 820px wide; the computer layout is unchanged, checked
  screen by screen against before-pictures):
  - The left menu becomes a tab bar at the bottom (Projects, Sales, Installs, Clients, Reports, with
    their badges). The top bar is compact: ⚙️ for Settings, "＋ New" for a new estimate.
  - Projects, Sales and Installs rows become cards with labels (Total, Paid, Balance…). Reports go to
    one column. Job, payment, client and expense windows slide up from the bottom.
  - Pricer: one column, with a bar fixed at the bottom showing the Total and a Save button.
  - Settings: tabs scroll sideways; rate rows wrap to fit.
  - Text boxes use a larger font so iPhone doesn't zoom in when you tap one.
  - Tested at iPhone size (390 wide) and iPad portrait (768 wide): nothing runs off the side.
  - iPhone: PDFs inside the viewer can be limited; "↗ Open in new tab" always works.
- Installs: the address opens Google Maps and the phone number is tap-to-call (computer too). The
  client details phone is tap-to-call.
- The job ⋯ menu opens upward when there is no room below it (rows near the bottom of the screen).
- Fix: the pricer's Total box left out the card processing fee when the box was checked. The saved
  total, PDFs, client page and Stripe already included it; now the box on screen matches.
- Fix: Sales showed a red "$0.00" balance on a fully paid job when a Stripe payment differed by a
  fraction of a cent. It now shows grey like any paid job.
- Money / Reports review fixes:
  - Reports counted the pricer's estimated costs (materials, labor, setup, hardware) for EVERY
    quote, including ones the client never accepted, so expenses were too high and profit too low.
    Now only committed jobs count. Expenses you add by hand and Stripe fees still count by their date.
  - Payments can now be deleted: the "+ Payment" window lists the job's payments (date, method,
    amount) with a 🗑 for each, after a confirmation. Before, a mistyped payment could never be
    fixed. Deleting a card payment does not refund it in Stripe.
  - Tax report: "Taxable sales" was everything collected minus tax, so it included card fees and
    tax-exempt jobs. Now it is only the taxable part of each payment.
  - Jobs from the old single-item pricer counted as $0 in Reports (nothing owed, no tax). They now
    use the same total as Sales.
  - Sales margin % now uses the same base as Reports (total minus sales tax), so a job can't show
    more than 100%. Negative amounts show as "-$50.00".
  - Top clients: jobs with no client (or a deleted client) are listed by the name on the estimate
    instead of all lumped together as "Unknown Client".
  - Tax-due reminder still shows the due date on the 20th itself ("today") instead of jumping to
    the next quarter.
  - "All Time" now includes post-dated payments (they already showed in their month and year).
  - "Done This Month" counts jobs marked Done this month (was: estimated in a month with the same
    name, any year).
  - Printed Sales list: same order as the Sales tab (newest first), and its totals add up to the
    rows above them (they could be a cent off).
  - A $0 job (comped, warranty redo) counts as paid instead of "Unpaid".
- Safety review fixes (client page, payments, syncing, login):
  - Security: text a client types on their page (their signature name, a change-request note) is
    shown in the Dashboard as plain text. Before, it was treated as page code, so someone could
    have run their own code inside your logged-in Dashboard.
  - Login: changing the password signs out every other device (e.g. a lost phone), and a
    logged-in device alone can't set a new password. An expired login now shows the login screen
    instead of "Offline". After this update, every device logs in again once.
  - No double charges: if a client pays and Stripe's notice is slow, the page shows "Confirming
    your payment…" with no Pay buttons until the payment is recorded, and the server refuses a new
    checkout while the last one is paid but not yet recorded. Checkouts close after ~31 minutes
    and are card-only (Apple Pay / Google Pay included). If a payment can't be recorded, Stripe is
    told to try again (it retries for 3 days and emails you if it keeps failing).
  - Re-pricing: if you change a job's price after the client accepted (even after a deposit),
    they accept the new total before paying anything more. Accepting records only the total the
    client was looking at.
  - Dates use Houston time everywhere: install dates on the client page were a day early; evening
    card payments were dated the next day (and could land in the next month or tax quarter); the
    last valid day of an estimate ended at 6-7 PM instead of midnight.
  - The deposit shown on the client page is exactly what Stripe charges (could be 1¢ off); a
    balance under 50¢ gets a "contact us" note (Stripe can't charge less).
  - A late Approve / Request Changes click on an old link no longer moves a job that's in
    production or done backwards, and those jobs show no buttons.
  - Phone + computer: each device now sends only what it changed (job details, clients, Settings),
    so a device with an older copy can't bring back a deleted payment or wipe an install date,
    note, tag, call-log entry or setting changed on the other device. Edits made during a sync stay
    on screen, unsent edits are kept through server outages, and opening a job window (or getting
    a client link) no longer moves its status back to "Proof Approved".
  - Client answers (approved / changes requested) pop up once per device; a new phone doesn't list
    every old answer. Restoring a backup puts statuses back and keeps the latest backup date.
- Pricer, saving and PDF review fixes:
  - Editing or copying a job whose client was deleted no longer fails to save (the edit used to be
    lost after a few tries). The job keeps the name on file, with no client link.
  - A save that lands while a sync is running no longer creates a second copy of the job.
  - Re-pricing a job the client accepted online or has paid on now asks first, in plain words: old
    total, new total, that the client will be asked to accept again, and what they will then owe (or
    that a refund would be due).
  - "View Estimate" / "View Invoice" now show the saved numbers (the same as Sales, the client page
    and Stripe). Before, an invoice made after a rate change showed a different total, and a
    re-priced job still showed its old estimate PDF. Stored PDFs are now rebuilt after a job changes,
    and a PDF save never re-creates a job that was deleted on another device.
  - A material, laminate or substrate removed from Settings shows as "removed — pick one" when an old
    job is reopened, and Save waits until one is picked. It used to quietly become another material,
    so the price on screen and the saved price were different.
  - Names with an inch mark or quote (e.g. 1/8" Acrylic) now work in Settings and the pricer (they
    were priced at $0 and their cost couldn't be set).
  - Estimate numbers: a new estimate takes the next number after the highest one anywhere (also
    typed-in Est #s and deleted jobs on this device), so numbers aren't handed out twice. If another
    device already used the number, the server gives the next free one and the Dashboard says so.
    The invoice # follows the Est #.
  - Leaving the pricer with unsaved changes (Escape, "← Projects", closing the tab) asks first.
    Escape while typing in a box only leaves the box.
  - Switching a size between in and ft no longer changes the price by a few cents.
  - PDFs: the Subtotal includes the minimum-charge adjustment (rows add up), the header shows the real
    "Valid through" date (it always said 30 days), and long notes/terms continue on a new page instead
    of running off the page (estimate, invoice, work order).
  - Work order: sizes rounded (20.833 ft, not 20.833333333333332 ft) and the real quantity.
  - The estimate Date is a date picker. A mistyped year (like 0026) is refused, and a date no longer
    shifts a day back (2026-10-01 was saved as Sep 30).
  - Install-time suggestion: 1.9 hours now suggests 2h (it said "1h 60min" and applied 1h 45min).
  - No negative prices or sizes, quantity at least 1, % discount at most 100 and a $ discount at most
    the job. A total below $0 can't be saved ($0 is fine).
  - Copy as New: a job with no client shows the new job number, and a copy of an old job made before
    the Processing Fee box existed starts with the fee ON (same as any new estimate).
  - Search also finds words in the job window's notes.
  - Labels: Terms are printed on the estimate and invoice and accepted by the client (it said
    "invoice only"); the Notes box says it prints on the client's estimate and invoice.
- Client profile page: clicking a client opens a full page (instead of a small window) with their
  contact details (tap to call / email / map), totals (paid to date, owed now, number of jobs,
  average job, client since), every job as a card with its items, status and money plus quick
  buttons (estimate, invoice, receipt, + payment, copy as new), filters (all / open / owes / done),
  all their payments, and the call & email log with "+ Add note". "← Clients" goes back.
- Job description: an optional short title in the pricer (e.g. "Ford F-150 partial wrap"). It shows
  under the client's name in Projects, in Sales, Installs, the job window title, the client profile,
  the estimate / invoice / work-order PDFs, the client's page and Stripe's checkout, and search finds
  it. Copy as New keeps it so it can be edited. Older jobs without one show their items instead.
- Job page: clicking a job in Projects (or on a client's page) opens a full page for that job:
  status (changeable right there), client, totals (total, paid, balance, profit, install date), each
  pricer item with its layers (print media / vinyl, laminate, substrate) and the size, qty and sq ft
  of each layer (a substrate cut to a different size shows its own size), design/install hours,
  the price breakdown, payments, proof, profit, notes and this job's calls/emails. Buttons for
  Estimate, Invoice, Receipt, Work Order, + Payment, Expenses, Copy as new, "Edit items" (pricer)
  and "Status, proof & notes" (the old job window, which still does the editing). Sales, Installs
  and notifications still open the job window directly.
  - Proof on the job page: Upload proof / Replace proof / View proof, and "Client link & email"
    (opens the job window's client-link section). Needs Google Drive connected, same as before.
  - Fix: replacing a proof with the 📎 button in Projects now also sends the client back to
    "Awaiting Proof Approval" with fresh Approve / Request Changes buttons (only the job window
    did this before).
- Fix pass after the Oct 25 test pass (see TEST_PASS_2026-10-25.md):
  - **Each job keeps its own rates**: markup, print cost, setup, design/install rates, card fee %,
    your costs, and each item's material prices are saved with the job. Changing Settings never
    re-prices an old job. Reopening one whose rates differ shows a notice with a
    "Use today's rates" button. A material removed from Settings stays usable on jobs that have
    its price. Copy as New uses today's rates. Jobs saved before this change say the pricer is
    showing today's rates.
  - **Cents add up**: every amount is rounded to the cent first (half up) and totals are built from
    those amounts, so estimate, invoice and client page rows always add up to the total, and the
    tax line is never 1¢ off. Amounts show commas ($4,976.09).
  - **Invoice shows payments received and the balance due** (or Paid in Full / credit owed back).
  - Estimate PDF shows the client's address, phone and email; subcontracted work is its own line.
  - **Costs follow re-pricing**: the pricer's cost entries update when a job is re-priced (entries
    you changed by hand are kept, with a notice).
  - **Reports count a job's costs with its payments** (a 50% deposit brings half the costs into
    that month).
  - **Cancelled status**: owes nothing, keeps its payments in Reports, hidden from the main list
    (Cancelled filter shows it); the client page says it's cancelled and takes no approvals or
    payments. Jobs with payments can't be deleted anymore (cancel instead, or delete the
    mistaken payment first).
  - **Refunds**: Payment window → Type → Refund (recorded as money going back). Paying more than
    the balance asks first; a credit owed back shows in Sales, the job page and the invoice.
  - Save asks first when an item has no width/height or a discount takes the job to $0.
  - Install suggestion never says "0 min" (15 min minimum). Work order: "Katy, TX 77494"; plain
    boards (material "None…") don't list a media line.
- Settings checks (Oct 26): a markup below 1 or a negative rate is refused (nothing saved, says
  which box); a box left empty keeps its value instead of quietly going back to the built-in
  default; "No Laminate" and the "None" substrate can't be removed (removing them made every new
  item start with a laminate and a board), and they come back if an older save lost them.
- **21 new settings (Oct 26, from SETTINGS_REVIEW_2026-10-26.md).** Every one starts at today's
  behavior (0, off or the old fixed value), so no price changes until you fill them in. Jobs keep
  the rates they were priced with; jobs saved before these settings treat the new ones as off.
  - **Settings → Shop:**
    - Labor per sq ft: print & trim, cut & weed (added to each item).
    - Customer's own material: an item ticked "Customer's material" is priced at a print-only or
      cut-only rate per sq ft instead of the material.
    - Markup and waste % per material (in each material's row; blank = the shop markup / no waste).
    - Quantity breaks ("10=5, 50=10" = 10+ pieces 5% off, 50+ pieces 10% off).
    - Rush fee % (the pricer's "Rush" box), trip charge (base, per mile, free miles; the pricer's
      "Trip charge" box with the miles).
    - Card fee fixed part (Stripe's 30¢), and "charge the card fee only when the client pays by
      card" (then it's added at Stripe checkout as its own line, the estimate total leaves it out,
      cash/check pay no fee).
  - **Pricer, per job:** tax rate, payment schedule ("50/40/10"), 0% deposit (accept now, pay at
    completion).
  - **Settings → Business:**
    - New-estimate defaults: setup time, minimum charge (amount, on/off) and the card-fee box.
    - Invoices due (on receipt / Net 7–60) with a due date on the invoice, and a late payment note
      under the balance while one is left. The invoice is dated the day the job was marked Done
      (today until then). Overdue reminders for jobs on net terms wait until the due date.
    - Payment methods list for the payment window (e.g. add Venmo, Cash App, ACH).
    - Default payment schedule for big jobs.
    - Address and website (estimate header, invoice/receipt footer with the phone, client page
      with a map link).
    - Numbering: estimate and invoice prefixes and a starting number (e.g. continue CoreBridge's).
      Saved jobs keep their numbers; Projects sorts by the number across old and new prefixes.
    - Branding: logo (estimate PDF and client page) and the client page's button/link color.
  - **Client settings** (client form → "Pricing & billing for this client"): tax-exempt with the
    certificate #, discount %, deposit %, invoice terms and their own estimate terms. Filled into
    new estimates for that client with a notice ("Client settings applied: …"); switching the client
    on a new estimate undoes the previous one's. The certificate # shows on the estimate, invoice
    and client page. Needs **migration 012** (the clients function also adds the column itself if
    the migration hasn't run).
  - **Settings → Reminders:** install coming up (default 1 day before; 0 = off), proof waiting on the
    client (default 3 days; 0 = off), and sales tax filing monthly / quarterly / yearly for the
    due-date line.
  - Fix: reminder messages show client names as plain text.
- **Database can move to Neon (free)** to stop Netlify credits running out (Netlify's database costs
  10 credits per hour awake; ~30 hours a month on the free plan). With `INKABLE_DB_URL` set in
  Netlify, the app keeps using Netlify's database until Settings → Data → "Move my data" copies
  everything (all six tables, checked, undone on any problem), then switches. New database gets its
  tables set up automatically (same migrations, tracked). Steps in MOVE_TO_NEON.md.
- The Dashboard checks for updates every 30 minutes (was 5), only while on screen, and at most every
  2 minutes when you come back to it.
- **v2.39 — everything on the job page.** The old job window ("Status, proof & notes") is gone. The job
  page now has a **Send to client** box under the totals (get the link, Copy, Email link, whether the
  client viewed / accepted / approved), the estimate visual next to the proof, editable install date
  and time, Rush / On Hold tags, internal notes (Save notes), and calls & emails for the job (add and
  delete). Sales, Installs, notifications and a client's list open the job page, and "← Back" returns
  to where you came from. Created dates from older saves show as "Dec 19, 2026".
- **Customer's material never costs more than your own:** the print-only / cut-only rate is used, but
  capped at what the same item would cost with your material (it was $175 vs $133 with the starter rates).
- Version label v2.39.
- **Client page estimate looks like the PDF:** a white sheet with logo, ESTIMATE, number and dates,
  client details, the black item table, totals with the black TOTAL bar, notes, validity and terms,
  and a "Print / Save as PDF" button that prints just the sheet on letter paper. Always the current
  price; accept and pay stay right below it.
- **Fixes from the tester's list (Dec 20):**
  - Job description takes 200 characters (was cut at 80), with a counter.
  - Two minimum charges: pickup, and with installation (Settings → Business). A new estimate picks the
    right one by itself until you type your own.
  - Install suggestion: "minimum per item" and "extra time per piece" (Settings → Shop), rounded up.
  - Settings → Data → "Re-price open estimates at today's rates": shows each old → new total, then
    re-prices only estimates nobody accepted or paid (not Done/Cancelled).
  - Save first finishes the box you're typing in (the "missed value" report couldn't be reproduced;
    this is a safety net).
  - "Double-sided" per item: print, laminate and labor count twice, the board once; "(double-sided)"
    on the estimate, "(both sides)" on the job page.
  - Saved hardware list (Settings → Shop, "name | price | your cost"); "＋ Add hardware" in the pricer
    adds it as its own item with your cost.
  - Saving Settings shows a "Settings saved" message.
  - Opening a client link while logged in to the Dashboard on that device doesn't count as a client
    view (the page says so). Clients have a "Contact person"; the email greets them ("Hi Rachel"),
    a business with no contact gets "Hi there", a person's name still gets their first name.
- **Retest fixes (Dec 20):** "Copy as new" now uses today's new-estimate defaults (setup time,
  minimum charge, card-fee box, deposit, payment schedule, default terms) plus the client's own
  settings; items, notes, description, rush and trip are copied. Ticking the minimum charge on an old
  job shows today's minimum (not $25); a job saved with its own minimum keeps it. The description
  counter shows the right count when a job opens.
- **AI agent access (Dec 22):** an AI agent can price a job, save a new estimate (with the client, costs and client link),
  look jobs up, add an internal note, and move a job to "Awaiting Artwork" once the deposit is in, all without a browser.
  It uses its own limited key (Settings → Data → AI agent access). Prices always come from Settings; when something is
  missing it saves nothing and says what's missing and who can answer. Needs migration 013. See AGENT_API.md.
- **Laminating labor (Dec 22):** if an item has laminate, $0.15/sq ft is added for laminating, on top of the laminate itself;
  if it doesn't, nothing is added. Change it in Settings → Shop. Jobs already saved keep their price.
- **AI agent defaults (Dec 22):** the agent no longer stops when an email leaves these out. Not mentioned: artwork ready and pickup.
  Design asked for: 1 hour for the whole job. Design and install level: Standard. Every default used is listed in the job's internal
  notes as "CHECK (assumed)", never on the client's page. A missing size or quantity still stops it.

## Notifications overhaul (Dec 22)
- One list, the same on every device. "Needs you" (agent questions, changes a client asked for, reminders) stays until
  answered, handled or snoozed 3 days. "New" (paid, signed, proof approved) is read by opening the job and stays in a 60-day history.
- Projects: a small dot next to the client's name (orange = needs you, blue = news). Details and answers are at the top
  of the job page. "Needs you" filter above the list. The bell shows at most 4 + 3 rows, one per project for what needs you.
- One pop-up per sync at most.
- Reminders follow the workflow whiteboard: quote, artwork and proof after 3 days, counted from the last status change;
  a Done job still unpaid after 3 days. Before production a balance is no longer called late. On Hold jobs get no quote,
  artwork or proof reminders. "Prepare Proof" and "Send Proof" no longer get a "sitting" reminder (not on the whiteboard).
  New settings quoteWaitDays and balanceWaitDays replace staleEstimateDays, whose saved value is not used any more.
- Agent questions have an "I'll reply myself" button: closes the question, opens the email, and tells the agent not to draft.
- iPhone and iPad: "Open in Gmail" and "I'll reply myself" open the email in the Gmail app (its own googlegmail:// link; not documented by Google).
  A "Website" link stays next to it. Computers and other phones: as before.
- The AI agent can ask, tell and read answers (AGENT_API.md). Needs migration 014 (new tables notifications, notif_state).

## Client history, cancel reasons, on hold, % button (Dec 23)
- **Fix, "% → fill amount" when recording a payment:** the grey "50" in the box was only a hint, so pressing the button without typing
  put $0.00. Now the first payment has the job's deposit % really filled in, and an empty box asks for a number.
- **Cancelling a job asks why** (price, timing, another shop, we passed, other, plus optional details). The answer is added to the job's
  internal notes as "[Cancelled, Dec 23, 2026] Reason: …". No new status. Reopening the job takes that line off (whiteboard).
- **On hold for 8 months:** a "Needs you" reminder with a "Cancel the job" button. The app never cancels by itself.
  Settings → Reminders → "Job on hold too long". Needs migration 015 (`job_meta.hold_at`, when it was put on hold). Jobs already on hold
  count from their last change, so their first reminder can come late.
- **AI agent:** can open a client's page with all their jobs, sizes, materials, proofs and cancel reasons (AGENT_API.md). Look only.
- **Start without deposit:** a button in the job's Payments box while the deposit isn't in. The job moves to Awaiting Artwork, no payment is
  recorded, and the full balance is owed (Sales, Reports, late-payment reminders). The client page stops asking for the deposit. "Undo" in the
  same place. Kept as the tag `nodeposit`; to move the button, move `depositStartHtml(p)`.

## Refund button and deleting a job with payments (Dec 24)
- **↩ Refund** next to every card payment (job page and + Payment window), in full or in part, on cancelled jobs too. It asks to confirm, refunds
  through Stripe (`/api/refund-payment`, Dashboard login only) and adds a negative payment to the job, so Sales and Reports follow. Stripe keeps its
  original fee, so that expense stays. Pressing twice, or a lost answer, never refunds twice (the request's id is kept in Stripe with the refund).
  After refunding everything, the app offers to cancel the job. A refund made by hand in Stripe is not picked up: record it with + Payment → Refund.
- **Real card payments can't be deleted** any more, only refunded. A payment made in Stripe's test mode (`cs_test_…`) can: its fee and refunds go too,
  and the client page can take a payment again (before, it kept waiting for the deleted one).
- **Delete a job that has payments** (override, for tests): type DELETE to confirm. It refunds nobody, and says so when there is a real card payment.
  Also a "Delete job" button on the job page. Jobs without payments ask the same simple question as before.

## Questions stay inside their projects, one notification per email (Dec 24)
- Questions are not in the bell at all (list, number, pop-ups). "Needs you" shows the client and the dot, and tapping goes straight to the questions
  inside the project. The bell keeps payments, signatures, proof changes, reminders, and the agent's to-dos and updates. A changed answer: History inside the project.
- A client with no estimate yet is listed as "No estimate yet" and opens a small page with only their questions.
- All the questions from one client email count as one notification, and it stays until every one is answered. Two emails are two notifications.
  Questions already open are grouped by their email link; nothing already answered changes.
- AI agent: new `emailId`, and sending a question again with `estNo` moves it into the new project (AGENT_API.md). Needs migration 016 (`notifications.email_id`).

## Proof emails, approval check, proof opened (Dec 24)
- **Emails for the proof** in the job's "Send to client" box, following the whiteboard's Design Workflow: Send proof, Follow up, Extra revision ($20). Each opens in
  your email app already written; nothing is sent until you press Send there. Opening one is logged under Calls & emails ("opened", since the app can't see it was sent).
  Send proof and Follow up also restart the 3-day "no answer" wait. The reminder itself has a Follow up button.
  Wording, revisions included (2) and the price of an extra one ($20): Settings → Emails.
- The job shows how many times the client asked for changes on their page (counted from this update on; phone calls and emails don't count).
- **Approving a proof:** the client ticks spelling, sizes and colors first; the job shows that they did. The server refuses an approval without all three, or for an
  older version than the one that's up.
- **Proof opened:** the job shows when the proof that's up now was opened, and starts over with a new version. Loading the page no longer counts by itself, because email
  apps check links too: it takes a touch, a scroll, a key, or 8 seconds on screen. Devices logged in to the Dashboard don't count. It can't tell who opened it.
- Needs migration 017 (new columns on `proof_shares`).

## Google connection remembers the account (Dec 26)
- Pick the Google account once per device. It's remembered, shown in Settings → Proofs / Drive, and changed there with "Use a different account".
- Google closes the connection after about an hour. A refresh no longer drops it before that. After it runs out, pressing Upload (or changing an install
  date) reconnects to the same account; if Google opens another account, nothing is uploaded and the app says so.
- Upload buttons show even when not connected, and connect by themselves. A blocked sign-in says what to fix.
- The site's exact address must be in the Google Client ID's "Authorized JavaScript origins" (test and live are separate addresses).
- Staying connected with no Google window at all needs a server-side login (Client Secret in Netlify); not built.

## The proof shows on our own page (Dec 26)
- **Client page:** the proof is drawn right on the page, every page of a PDF, on phone and computer. No Google page, no "Open in a new tab". "See it bigger"
  (or tapping the proof) opens it over the whole screen with zoom. Same for the estimate visual. PNG, JPG, GIF and WEBP work too.
- Approve, Request Changes and "Proof opened" work as before.
- Files stay in Google Drive. The page gets them through a new function (`/api/proof-file`), because Google doesn't let another website read them
  directly. It only gives out the current files of the job the link belongs to. No migration.
- Other kinds of file (AI without PDF inside, SVG, HEIC, ZIP), files over 80 MB, and very old browsers: Google's preview shows inside the page, as before,
  but it can't open Google.
- `pdfjs/` is Mozilla's free PDF viewer code, kept with the app. Each viewing uses a little Netlify bandwidth, about the size of the file
  (Netlify's pricing page: 20 credits per GB, so about 0.1 credit for a 5 MB proof).

## Shorter client page: no name to write, no estimate once the proof is up (Dec 26)
- **No name box.** To accept the estimate the client ticks one box ("I accept this estimate … and agree to the terms above") and pays. The app records the
  date, the total and the client's name from the job.
- Once a job has a proof and is past Awaiting Artwork, the client page leaves out the estimate, its visual and the accept box. The total stays at the
  top, and so do the payment buttons.
- If the price changes after they accepted it online, the estimate and the accept box come back until they accept the new total.
- A job that was never accepted online can pay its deposit or balance at the proof step without accepting first.

## Terms closed behind a link, and paying is the acceptance (Dec 26)
- **Terms & Conditions** are closed on the client page and open from a link, on the estimate and in the line by the pay buttons. Open, they have bigger letters, a
  space between points and the title of each numbered point in bold: write each point on its own line in Settings → Default terms. Printing the page always
  prints them, small. The PDFs don't change.
- **No tick box.** By the buttons it says "By paying, you accept this estimate ($…) and our Terms & Conditions".
- The acceptance is recorded when the payment goes through (before: when they pressed the button, even if they never paid): client's name from the job, date,
  total, and the terms as they read that moment. The job page shows them under "Terms they accepted". Editing the terms later doesn't change what was accepted.
- **Without paying online:** "Accept now, pay later (cash or check)" asks for one more tap. Jobs with no deposit keep their Accept button.
- If the price or the terms change while the client has the page open, they see the new version before they can pay or accept.
- Needs migration 018 (`proof_shares`).

## Extra revisions, final invoice date, payment reminders (Dec 27)
- **Extra revision ($20) added by itself.** When the client asked for changes on their page beyond the included revisions, uploading the new version adds
  the $20 to the job's last payment. Asking alone adds nothing (they may keep the current proof). One per round. On the job page, under Price: "Take off", and
  "＋ Extra revision" for one asked by phone or email. The price is in Settings → Emails.
- It's kept apart from the estimate (`job_meta.charges`): the client isn't asked to accept again, the deposit and payment stages don't change, and only the last
  payment grows. It shows on the client page, the invoice, Sales and Reports; the estimate PDF stays as accepted.
- The $20 is what the client pays, with sales tax inside it ($18.48 + $1.52 at 8.25%), and the Tax report counts it that way.
- **Final invoice and Payment reminder emails** in "Send to client" once the job is In Production. Already written, with the balance and the link; nothing is
  sent until you press Send. Attach the photo and the invoice PDF yourself. Wording: Settings → Emails.
- **The date the final invoice was sent** is saved when that email is opened (`job_meta.pay_mails`), and can be picked or changed in the job's Payments box.
  The invoice PDF carries that date, and net terms count from it.
- **Late after 3 days** from the final invoice, and again 3 days after each reminder ("Send reminder" is in the notification). After 3 reminders it offers "Close
  the job" or waiting. Net terms wait for the due date. A job in production with no final invoice date still gets the old 14-day reminder, which now says so.
- Fix: a client link stopped with "Couldn't load your job" when the job was in production, done or cancelled and the client had never answered the proof on the
  page, so they couldn't pay there.
- Needs migration 019 (`job_meta.charges`, `job_meta.pay_mails`).

## Rush % on one job, and items made by other shops (Dec 27)
- **Rush %.** Ticking Rush shows a box that starts at the Settings % (25%). Changing it counts for that job only (`pricerData.rushPct`); other jobs, older estimates and
  Settings stay as they are. "Use today's rates" keeps a % you typed. A copied estimate starts at the Settings % again. Agent estimates start at the Settings %.
- **Items made by other shops.** In the pricer: Flat / Unit Price → "Other Shop's Cost". Type what they charge, shipping included, for the whole line or for each one.
  The price is that cost + 30%, and at least $30 per item line. Design time is separate and quantity breaks don't apply. Both numbers are in Settings → Shop.
- Each job keeps the % and minimum it was quoted with, like the other rates.
- The saved list (Settings → Shop → Saved hardware & extras) takes "Item name | other shop | cost". The cost can be left off until it's known. No costs were filled in.
- The agent uses a saved cost with the same rule. With no cost saved it asks the owner instead of pricing.
- The client page, PDFs and emails show only the description and the price. The app can't tell if a shop's name is typed into the description, so the pricer reminds you.

## Bug pass, section by section (Dec 27)
No price, tax or business rule changed.
- **Money.** Job page: the price box lists the rush fee and trip charge, so the rows add up to the total. Job costs and profit refresh right after an expense is added or deleted.
  Reports no longer count cancelled jobs as active or rush. Settings refuses a material cost below $0.
- **Client page.** The pay buttons are gone while a payment is being confirmed. The wait no longer wipes a message being typed or breaks when the connection drops.
  A double tap on Approve / Request changes sends one answer.
- **PDFs.** The estimate downloaded from the pricer lists the payment schedule, like the one from the job page. Long descriptions wrap instead of running off the paper. The totals never run into
  the footer. An item switched from material to flat price no longer keeps its old board in the description.
- **Link email.** It only invites the client to pay the deposit when one is really due.
- **Job page.** Notes and call notes being typed survive a background sync. Cancelling or reopening a job keeps them right too.
- **Status.** Sharing a cancelled job's link no longer reopens it. "Awaiting" isn't set when clearing the client's old answer failed on the server.
- **Reminders.** A paid or accepted job still at "Send Estimate" says so, instead of "no answer on the quote".
- **Work order.** Shows double-sided, customer's material, and NOT APPROVED YET. Long titles and addresses wrap.
- **Google.** A proof that couldn't be shared with "anyone with the link" isn't saved: the app says so. An install event deleted in Google is created again. An expired login asks to connect again.
- **Projects.** Refresh really gets the newest from the server.
- **Restore from backup.** Goes clients, jobs, then job details, so nothing is refused for coming too early.
- **Login.** A server error no longer shows "Create Password".
- **Odd characters** (&, <, quotes) in names, notes and addresses show as typed everywhere.
- **Tablet held sideways / small windows (821 to 1120px).** Projects, Sales and the pricer's Total fit the screen. Tags wrap instead of covering the date.
- Tests: `tests/pass/new-o.mjs`.

## Replacing a proof that's already approved (Dec 27)
- Uploading a new file on a job at Proof Approved, In Production or Done opens a pop-up after the file is picked: "This proof is already approved. Should the client approve the new version too?"
  - **Yes, ask them again**: the client's old approval is cleared and the job goes back to Awaiting Proof Approval. If the server can't be reached, the old proof stays up.
  - **No, keep it approved**: only the file changes. The status and the client's approval stay, so their page shows the new version as approved.
  - Closed without a choice: nothing is uploaded and the old proof stays.
- It also asks when the client approved and this device hadn't heard yet. Before, the approval was cleared while the job still said Proof Approved.
- Neither choice adds the $20 extra revision. If the client is asked again and then asks for changes, that counts as a revision like any other, and is added once.
- Every proof upload goes through `putProofOnJob`. Tests: `tests/pass/new-p.mjs`.

## The app's own pop-ups everywhere (Dec 27)
- Every message and yes/no question now opens in the app's own window instead of the browser's, on the Dashboard and on the client page. Same wording, and each choice does the same as before.
- The buttons say what they do (Delete, Save anyway, Keep editing…). Deleting and other steps you can't take back have a red button, and Cancel is the one ready for Enter.
- If something changed while the question was open (a payment from another device, for example), Yes checks everything again before doing it.
- The browser's own warning when closing or reloading the page with an unsaved estimate stays: browsers don't let it be replaced.
- In the code: `appAlert`, `appConfirm` and `askFirst` in `index.html`, `tell` in `proof.html`. Tests: `tests/pass/new-q.mjs`, which also fails if a browser pop-up comes back.

## Sales and Reports check (Dec 27)
Compared with numbers worked out by hand. The money, tax, cost and owed totals in Reports were right. Fixed:
- A **cancelled job** showed the profit of its full price on the Sales tab and the job page, even if nothing was paid. Now it shows what you kept and its share of the costs, like Reports.
- **Printed Sales list**: cancelled jobs said Estimate or Partial with a balance. Now they say Cancelled and owe nothing, and "Total collected" includes a deposit you kept, so it matches Reports.
- Reports: profit is written with commas like the other amounts. Top clients and lead sources include a card fee paid at checkout, so they add up to the revenue shown.
- Tests: `tests/pass/new-r.mjs`.

## Refunds, "Who owes me" and the payment list (Dec 27)
- **Refunding a paid job.** The refund windows have a box: "The client doesn't owe this again". It starts ticked when the job was paid in full, so a $50 refund no longer shows as $50 owed in Sales,
  Reports, the emails, the invoice, the receipt or the client page. Unticked, they owe it as before (for example to pay another way). It starts unticked when only a deposit was paid, or when everything
  goes back before the job is done. Refunds recorded before this change have no tick, so they work as before.
- **Costs after a refund.** While the job stands, its costs stay in the month they were counted: that money was spent. If the job is cancelled, they come back in the month of the refund. The months now add up to All Time.
- **Google Calendar.** The install comes off when the job is cancelled or deleted. The date stays on a cancelled job, and goes back on the calendar if it's reopened before that day. If Google doesn't answer, the app says the install is still there.
- **Sales → Who owes me.** Every job with money owed, with the total (the same one as in Reports). The ones to collect now come first, then the ones that aren't due yet, oldest first in each. Each says since when, with the client's phone. Print prints this view.
- **Reports → Payment List.** A spreadsheet file with every payment and refund in the period shown: client, job, price before tax, sales tax, card fee, total and taxable sales. Totals match Reports and the Tax Report, and each column is explained at the bottom.
- The job number on the Sales tab opens the job.
- Tests: `tests/pass/new-s.mjs`.

## Sales tax on the card fee (Dec 27, owner's decision; the owner will confirm the rule with the state)
- The card fee on a taxable job is taxed like the rest of the price ($400 job: fee $12.56, tax $34.04 instead of $33.00, total $446.60). Tax-exempt clients pay the fee without tax.
- Works both ways the fee can be charged: in the estimate total, or added at checkout when they pay by card. On documents a taxed fee is listed above the sales tax.
- Jobs already saved keep the price they were quoted. "Use today's rates" in the pricer, or Settings → Re-price open estimates, adds the tax. Payments already made don't change.
- Reports, the Tax Report and the payment list count a taxed fee as taxable sales. Fees charged before without tax stay out.
- To turn it off: Settings → Shop → Card fee → "Charge sales tax on the card fee".
- Tests: `tests/pass/new-t.mjs`.

## Minimum charge box has a label (Dec 27, found in the owner's made-up job)
- In the pricer's Tax & Charges, the dollar box under "Deposit to start" had no name, so it read as part of the deposit. It now says "Minimum charge … least, before rush and tax". Prices don't change.

## Rush on top of the minimum charge (Dec 29, owner's decision)
- A rush job under the minimum is now the minimum plus the rush %: $100 + 25% = $125 before card fee and tax. Before, the minimum swallowed the rush and the price was the same with or without it.
- Jobs already above the minimum without their rush don't change. Hardware, subcontractors and trips inside the minimum aren't rushed, as before.
- Jobs already saved keep the price they were quoted. "Use today's rates" or "Re-price open estimates" brings them to the new rule. The agent prices the same way.
- To turn it off: Settings → Shop → Rush, trips & quantity breaks → "Add rush on top of the minimum charge".
- Tests: `tests/pass/new-u.mjs`.

## Items marked done stay in the Items list (Dec 29, found in the owner's made-up job)
- Items ticked ✓ in the pricer go back to the Items list when the saved estimate is opened again. Before, all of them opened for editing. Estimates saved before this open as they used to until their items are ticked and saved once.
- Fix: the minimum charge "with installation" dropped to the pickup minimum once the item with installation was ticked ✓ (new estimates, when the two minimums differ in Settings).
- Tests: `tests/pass/new-v.mjs`.

## Emails open in Gmail on a computer (Dec 29, found in the owner's made-up job)
- The email buttons opened an empty tab on a computer with no email app set up. On a computer they now open a new Gmail message, already written, in a small window over the Dashboard, from the shop's account (the email in Settings → Business, when it's a Gmail address). Nothing is sent until you press Send.
- Phones keep using their own email app. To use a computer's email app instead: Settings → Emails → "Write emails in".
- Tests: `tests/pass/new-w.mjs`. The test setup now acts as a phone.
- The "Email link" message called the job by the client's own name when it had no job description ("For Test Client, you can…"). It now says "For your project".
- Gmail has no link that shows the inbox and a written email together (tried with the owner), so next to the email buttons "📥 Open my Gmail" opens the whole Gmail on the messages with that client.

## Checked against the workflow whiteboard (Dec 29)
- **The deposit moves the job.** When the deposit comes in, by card or added with + Payment, a job at Send Estimate goes to Awaiting Artwork by itself, as on the whiteboard. Jobs further along stay where they are. Before, only "Start without deposit" and the agent moved it.
- **Approving after asking for changes.** The client page showed no way to approve once the client had asked for changes, although the extra revision email offers "Keep the current proof as it is". Now it has "Approve as it is", with the same three checks. Not when they accepted a new price since: that job needs a new proof.
- **A new size, material or quantity isn't a revision.** When a job gets a new price after the client asks for changes, that request no longer uses up a revision, and uploading its proof no longer adds the $20.
- **"No answer on the quote"** counts from the last price or the last time "Email link" was opened, not from the day the estimate was made. The email is also noted in Calls & emails.
- **The agent's client page:** a refund the client doesn't owe again, and a cancelled job, no longer show as money owed.
- Tests: `tests/pass/new-x.mjs`. Two older tests now also set the day the quote was last priced.

## Two Production steps from the whiteboard (Dec 29, owner's OK)
- **Vended tag**, next to Rush and On Hold on the job page, for jobs another shop is making. It shows in the Projects list. The client never sees it.
- **Marking a job Done with money still owed asks first** and says how much. Yes is there for clients who pay later. No question when it's paid or the job is excluded.
- Tests: `tests/pass/new-y.mjs`.

## Refreshing stays where you are (Dec 29, owner's request; live since Dec 31)
- Refreshing the Dashboard went back to Projects every time. Now it stays on the same tab, job or client, at the same spot on the page, with the same search, filter, sorting and Reports period. "← Back" still goes where it did.
- An open estimate or Settings comes back too, right after the sync, so it opens with the latest from the server. Changes not saved are not kept: the browser asks before refreshing, as before.
- A newly opened Dashboard, or one you logged out of, still starts at Projects.
- Tests: `tests/pass/same-place.cjs`.
