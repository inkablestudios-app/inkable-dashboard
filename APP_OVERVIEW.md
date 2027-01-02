# How the Inkable Dashboard fits together (plain-language notes)

Written after a read-through of v2.38 on 2026-10-16. Keep this updated when the structure changes.

## The pieces
- **Dashboard** (`netlify-deploy/index.html`, one big file): login, Projects, Sales, Clients, Reports tabs,
  the pricer (estimates), PDF estimates/invoices/receipts, Settings, Google Drive proof uploads,
  Google Calendar sync (parked).
  Phones and tablets (up to 820px wide) get their own layout from one `@media (max-width:820px)` block
  in the first `<style>`: bottom tab bar, cards, windows that slide up, pricer with a fixed Total + Save
  bar. Change the computer layout outside that block; check both sizes after a layout change.
  Tablets held sideways and small windows (821 to 1120px) use the computer layout, tightened by the block just above it.
  A job's "name" is always the client's name (filled in automatically); jobs also have an optional short description (jobDesc). Clicking a job opens the job page (tab-job-page, renderJobPage), where everything about the job is edited: status, client link (send to client), proof and estimate visual, install date/time, tags, internal notes, calls & emails, payments, expenses (items in the pricer). openJobModal now just opens the job page; the old job window is no longer shown.
- **Client page** (`netlify-deploy/proof.html`): opened by a client from a private link. Shows the proof,
  approve / request changes, estimate details, and the Stripe pay buttons.
- **Themes** (`netlify-deploy/themes.js`): the list of palettes, used by both pages. Each has a few colors; the rest is worked out so text stays readable.
  In the pages, use the color names (`var(--text)`, `var(--btn)` with `var(--on-btn)`, `var(--blue)` for links…), never a fixed color, or it will be wrong in
  some theme. Saved in the settings as `dashTheme` and `clientTheme`. After adding a palette or a screen, run `tests/pass/themes.cjs`.
- **Server** (`netlify-deploy/netlify/functions/`): small functions that read/write the Postgres database.
  All of them go through `_shared/db.js`: Netlify Database, or our own Postgres (Neon) when
  `INKABLE_DB_URL` is set and the data has been moved (`/api/db-transfer`, see MOVE_TO_NEON.md).
  Our own database gets the migrations from `_shared/migrations.js` (rebuild it with
  `node scripts/build-migrations.mjs` after adding a migration).
  Everything except the client page and the Stripe webhook requires the Dashboard login.
  The AI agent's address (`/api/agent`) uses its own limited key instead (AGENT_API.md). It prices with
  `_shared/pricing-core.js`, a copy of the pricing routines in `index.html`: after changing one, run
  `node scripts/build-pricing-core.mjs`.

## Where data lives
- The **database** is the real copy: clients, projects (estimates), job_meta (status, notes, payments,
  expenses, install date), pricing settings, proof links and client responses.
- The **browser** keeps a fast local copy. On load, every 5 minutes, and when you come back to the tab,
  the Dashboard pulls everything from `/api/sync-all`. Each edit is saved locally AND sent to the
  server as a "patch" (only the fields that changed; payments, expenses and call-log entries by id),
  so two devices can't undo each other. Edits that couldn't be sent wait in an outbox (combined per
  record) and are re-applied on top of every pull until the server has them.
- Logins last 30 days and carry a fingerprint of the password: changing the password signs out
  every other device.
- Local copies are per browser AND per web address (the test address has its own; that's why
  Google Drive settings are blank there).
- PDF files (estimate/invoice) are stored only in the database; the browser just remembers they exist.

- **Notifications** (`buildNotifs` in `index.html`): payments, accepted estimates, proof answers and reminders are worked out from
  the jobs; the AI agent's messages are in the `notifications` table; what the owner did with each one (read, snoozed,
  done, by key) is in `notif_state`, so every device agrees. The bell shows a short list, a project's row shows a dot
  (orange = needs you, blue = news), and the details and answers are only on the job page. The
  agent's questions never show in the bell or a pop-up (`bellGroups`), only as the dot. A client with no estimate yet gets a small page of their own (`drawLoosePage`).
  "Needs you" holds only projects (`projectNeeds`). Late payments, clients with no estimate, unanswered emails, tax, events, reminders and
  old wraps are on the **Attention** page (`attentionData`, `renderAttention`), whose calendar also has deadlines and installs (`calendarItems`).
  Everything from one client email is one notification (`group`, from the agent's `emailId`).

- **Starting the email agent** (`_shared/agent-run.js`): the button on Attention and the times in Settings → Data start one scheduled task in Claude
  (`AGENT_RUN_URL`, `AGENT_RUN_TOKEN`). The times and the last run are in Netlify Blobs, never the database: `agent-timer.js` runs every 30 minutes and must not wake it.

## Money
- Job total = items + setup + hardware - discount, + 8.25% tax (unless tax-exempt),
  + card processing fee if that box is ticked. On taxable jobs the fee is taxed too (`taxCardFee`, Settings → Shop, on by default; jobs saved before Dec 27, 2026 keep it off). One routine (`priceJob`) does this for the pricer,
  saved jobs, PDFs and the client page: each amount is rounded to the cent first (half up), then
  totals are built from the rounded amounts.
- Each job keeps the rates it was priced with (`pricerData.rates`) and each item its material
  prices (`vinylCost/lamCost/subCost`). Settings changes only affect new estimates or jobs where
  "Use today's rates" is pressed.
- Pricer cost entries (Materials, Design Labor…) follow re-pricing unless edited by hand
  (`seedAmount` remembers what the pricer last put there). Reports count a job's costs in
  proportion to the money received in each period.
- What a job owes is its estimate plus `job_meta.charges` (extra revisions): `getProjectAmount` in the Dashboard, `withCharges` in `_shared/pay.js`. Acceptance
  and deposits use the estimate alone. `job_meta.pay_mails` holds when the final invoice and each payment reminder were sent.
- Status "Cancelled": not owed, payments still count. Refunds are negative payments. Card refunds go through Stripe
  (`refund-payment.js`) and carry `refundOf` (the payment's id) and `stripeRefundId`. `notOwed` on a refund is the part the client
  doesn't have to pay again: it comes off the price. Use `getAmountOwed` / `getSettled` (index.html) and `settledSoFar` (pay.js) for what's owed, never total minus paid.
- Settings added Oct 26 (labor per sq ft, customer's material, markup/waste per material, quantity
  breaks, rush, trip, card fee fixed part / card-only, numbering, invoice terms, reminders…) live in
  one table, `EXTRA_SETTINGS`, read with `setting(key)`; Settings draws them from that table. The ones
  that change prices are saved in each job's rates (`rateSnapshot`); `RATES_ADDED_OFF` makes jobs saved
  before they existed treat them as off. Per-client settings are `client.prefs` (database column
  `clients.prefs`, migration 012) and are copied into a new estimate when it's opened
  (`applyClientDefaults`); the job then keeps its own values (`pd.taxCert`, `pd.payTerms`…).
- Invoices: dated the day the job was marked Done (today until then), due per the job's terms
  (client) or Settings → Invoices due (`invoiceTermsFor`, `prepInvoice`).
- The client page and Stripe charge from a snapshot of the estimate frozen when the job was saved.
  The Dashboard recalculates totals from current rates (see "Known gaps").
- Stripe: the server works out the amount itself (client can't change it), Stripe hosts the card form,
  and the webhook records the payment on the job.

## Fixed during this read (on wip-v2.38)
1. Saving a job could wipe a Stripe payment (server now merges payment lists).
2. Re-saving a job, or exporting an invoice, wiped the stored PDF of earlier documents on the server
   (same overwrite pattern). "View Estimate" then silently rebuilt it from current rates, so it might
   not match what the client was sent. Server now keeps stored PDFs.
3. Sales/Reports totals left out the card processing fee, so a job paid in full through Stripe would
   look over-paid / not match the client's total. Now included.
4. If browser storage was full, saving an estimate threw an error BEFORE sending it to the server, so the
   save was lost silently. Now it saves to the server first and shows a red notice if the local copy fails.
   (Likely related to the `inkable_saved_estimates` storage error in the old screenshot; older versions
   kept PDF bytes in the browser. Not fully confirmed.)

## Decisions made
- Money owed = committed jobs only (paid something, or Proof Approved / In Production / Done).
- Stripe's fee is recorded as a job expense automatically.
- Same price for every payment method; Processing Fee box ON by default.

## Known gaps / decisions for the owner
- DONE: client page works before a proof; estimate visual slot; card payment alerts; one open
  checkout per job; frozen totals. (See CHANGELOG_PENDING.md.)
- Card payment alerts only appear when the Dashboard is open/synced. For alerts while away, turn on
  Stripe's own email: Stripe Settings > Notifications > Successful payments.
- **Client approval vs. Dashboard save**: approving on the client page sets the status on the server;
  a Dashboard tab with an older copy can set it back when saving that job (v2.37 reduced but did not
  remove this).
- Decided: same price for all payment methods; Processing Fee box ON by default (Settings can now
  charge the card fee only at card checkout instead). Payment method is recorded per payment (the
  list is in Settings → Business; Stripe = "Card (Stripe)").
- Login has no limit on wrong-password attempts (low risk for now; use a strong password).

## Parked for later (owner's choice)
- Owner's real rates: send a screenshot of Settings (pricing + materials) so tests can judge prices
  with real numbers instead of the built-in defaults. (Parked Oct 25.)
- Real past jobs (sizes, materials, what was charged) to compare against the pricer: the owner will
  collect them from the tool later. (Parked Oct 25.)
- DONE Oct 26: "Customer's material" per item with print-only / cut-only rates in Settings.
- Multi-piece signs (e.g. clear acrylic face + vinyl + backer): enter each piece as its own item
  ("＋ Add Item"). For a plain piece with no vinyl, add a material "None (substrate only)" at $0 in
  Settings and untick "Printed on our printer". (A per-item "layers" feature was built and removed
  on Oct 25 because items already cover this.)
- The old Inkatool's ready-made item list (DEFAULT_QQ_PRESETS: yard sign, DOT decal, banners,
  partner-shop print items) is still in the code but nothing uses it. Owner doesn't need it now.
- Far future: monuments and channel letters (see the Oct 25 test report for what that would take).
