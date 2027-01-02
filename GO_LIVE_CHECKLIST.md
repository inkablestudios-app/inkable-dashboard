# Before switching Stripe to the real (live) account

The app went live on Dec 29, 2026, and card payments on Dec 31 (real $5.60 payment and refund checked on EST-1005).
The live key is a restricted one (`rk_live_`). Unticked items below are still open.

Do NOT skip these. Tick each one off before taking real payments.

- [x] In Stripe, switch to Live mode and copy the live secret key (`sk_live_...`).
- [x] In Netlify (Project configuration > Environment variables), edit `STRIPE_SECRET_KEY`:
      choose a different value for each deploy context, paste the key in **Production** only (Branch deploys keeps the
      test key, for the test address), and tick
      **"Contains secret values"** so it is hidden. (The test key had to be stored
      as a normal, visible value because Netlify's tools would not save it as secret.)
- [x] Create a NEW webhook in Stripe Live mode pointing at
      `https://inkable-dashboard.netlify.app/api/stripe-webhook` (events: `checkout.session.completed` and `checkout.session.async_payment_succeeded`;
      payload format **Snapshot**, not Thin),
      and put its own `whsec_...` signing secret in `STRIPE_WEBHOOK_SECRET`, Production only, also marked secret.
- [x] Done in the code Dec 30 (`_shared/stripe.js`: fixed Stripe version; Link hidden, so cards only). Try it with the test key on the test
      address BEFORE it goes live: one checkout, one payment, one refund.
- [x] Redeploy so Netlify picks up the new values.
- [x] One real small payment (e.g. $1), check it lands in the Dashboard, then refund it with the ↩ Refund button and check it in Stripe.
- [ ] Everything under "Before going live" in the handoff is done (payment overwrite fix: done;
      localStorage storage error; owner notification; cash/check "remove fee" option decided).
- [x] (Dec 29, live) Database migrations 008 to 019 (estimate visual, checkout, status time, client email, estimate acceptance, client settings columns, agent key, notifications, on-hold date, notification emails, proof opens, acceptance by paying, final payment) applied: on the test address, saving a
      job, saving a client and opening a client link all work. If job saves fail with a server error, the migration
      didn't run. (012 is also added by the clients function on its own if it hasn't run.)
- [ ] Settings → Shop / Business / Reminders: the new settings (labor per sq ft, customer's material,
      card fee 30¢ and "only when paying by card", numbering, invoice terms, address/website, logo)
      filled in with your real numbers, or left at 0/off on purpose.
- [ ] Database moved to Neon (MOVE_TO_NEON.md) — or a paid Netlify plan chosen. Netlify's own database
      costs 10 credits per hour awake, more than the free 300 credits cover for daily use.
- [ ] "Run agent" button: `AGENT_RUN_URL` and `AGENT_RUN_TOKEN` in Netlify, Production only, the token marked secret (CHANGELOG_PENDING.md).
- [ ] Turn on Stripe email for successful payments (Settings > Notifications).
- [ ] Settings → Business: check email, phone, Instagram, deposit %, estimate valid days, tax rate,
      default terms.
- [ ] After this update goes live, every device (computer, phone) has to log in again once.
- Note: checkouts are card-only (Apple Pay / Google Pay included) — this is set in the app, so
  Stripe's payment-method settings don't change it.
