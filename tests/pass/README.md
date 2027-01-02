Test pass of Oct 25, 2026 (see TEST_PASS_2026-10-25.md in the repo root).

Not part of the website. To run: copy the `pass-*.mjs` files next to copies of
`netlify-deploy/netlify/functions/*.js` (with `_shared/auth.js` stubbed to allow every request), in a
folder whose node_modules has @electric-sql/pglite, jsdom and jspdf, then `node pass-run.mjs`
(or `node pass-run.mjs B01,C05` for some cases). `pass-layout.cjs` needs Playwright + Chromium.

Later tests, same setup:
- `fix-rates.mjs`, `fix-round.mjs`: the Oct 26 fix pass (each job keeps its rates; cents add up).
- `sim-settings.mjs`: every setting changed through the Settings screen and checked where it shows up.
- `new-a.mjs` … `new-e.mjs`: the 21 settings added on Oct 26 (A prices, B payments, C client
  settings, D documents, E reminders).
- `pass-layout.cjs` now also covers the Settings tabs, the client form, the payment window and the
  pricer's "client settings applied" notice.
- `move-db.mjs`, `move-db-fail.mjs`: moving to our own database (INKABLE_DB_URL). They need a stand-in
  for the `pg` driver that talks to a second PGlite (see the comment at the top of `move-db.mjs`).
- `new-f.mjs`: the job page does everything (send to client, install, tags, notes, calls & emails, Back).
- `new-g.mjs`: the tester's list (Dec 20).
- `new-h.mjs`: retest fixes (Copy as new defaults, minimum on old jobs, counter).
- `notifications.mjs`: the notifications (two devices, bell, project dot, reminders, the agent's questions and answers).
- `new-i.mjs`: cancel reasons, the on-hold reminder, the % button in the payment window, the agent's client lookup.
- `new-j.mjs`: refunding a card payment through Stripe, deleting test payments, and deleting a job that has payments.
- `agent-api.mjs`: the AI agent's address (set `REAL_AUTH=1` with the real `_shared/auth.js` to also check that its key opens nothing else).
- `new-k.mjs`: the proof emails, what the client confirms when approving, and when they opened the proof.
- `new-l.mjs`: the file the client page draws the proof from (which files a link can open, big files in pieces, what is refused), the estimate leaving the page once a proof is up, and paying as the acceptance.
- `new-m.mjs`: extra revisions on the last payment, the final invoice's date, and the payment reminders.
- `new-n.mjs`: the rush % on one job, items made by other shops (cost + %, minimum), what the client can see of them, and the agent with a saved cost.
- `new-o.mjs`: the Dec 27 bug pass (rows that add up, unsaved notes, the client page while a payment confirms, odd characters, cancelled jobs, Drive and Calendar errors, PDFs, restore).
- `new-p.mjs`: replacing a proof that's already approved (the pop-up, each answer, the $20 extra revision, no connection).
- `new-q.mjs`: the app's own pop-ups instead of the browser's (every question, yes and no). In the other tests `pass-lib.mjs` answers them right away.
- `new-r.mjs`: Sales, Reports and the printed list against numbers worked out by hand (payments on both sides of a month end, refunds, cancelled jobs, extra revision, rush, other shop, tax-exempt).
- `new-s.mjs`: refunds that aren't owed again (by hand, by card, client page), costs after a refund, the calendar on cancelled and deleted jobs, "Who owes me" and the payment list.
- `new-t.mjs`: sales tax on the card fee (in the estimate, at checkout, tax-exempt, jobs quoted before, refunds, Reports, the switch in Settings).
- `new-u.mjs`: rush on top of the minimum charge (amounts, saved jobs, the switch in Settings) and the name on the minimum charge box.
- `new-v.mjs`: items marked done stay in the Items list after saving, and the installation minimum counts them.
- `new-w.mjs`: on a computer the emails open in Gmail; phones and the switch in Settings.
- `new-x.mjs`: the whiteboard check of Dec 29 (the deposit moves the job to Awaiting Artwork, approving the current proof after asking for changes, a new size isn't a revision, the quote reminder counts from sending, what the agent sees as owed).
- `new-y.mjs`: the Vended tag, and the question before an unpaid job is marked Done.
- `new-z.mjs`: what the app sends to Stripe (cards only, no Link, one fixed Stripe version).
- `same-place.cjs`: refreshing keeps the same place, computer and phone (real Chromium, a stand-in server; needs only Playwright: `node same-place.cjs`).
- `attention.cjs`: the Attention page (list, calendar, reminders, old wraps, sales tax, Gmail with a stand-in Google), computer and phone. Only Playwright: `node attention.cjs`.
- `agent-run.mjs`: starting the email agent (who may, the times, the timer with daylight saving, errors, no database use by the timer). Needs the real `_shared/auth.js` and a stand-in
  `node_modules/@netlify/blobs` whose `getStore({name})` keeps text in `globalThis.__blobs[name]` (`get` with `type:'json'`, `setJSON`, `set` with `onlyIfNew` returning `{modified}`). The other tests need that stand-in too, since `agent.js` uses it.
- `agent-run.cjs`: the "Run agent" button and the run times, computer and phone. Only Playwright: `node agent-run.cjs`.
- `themes.cjs`: the themes, on every screen of the Dashboard and the client page (real Chromium, a stand-in server; needs only Playwright: `node themes.cjs`). Run it after adding a palette.
