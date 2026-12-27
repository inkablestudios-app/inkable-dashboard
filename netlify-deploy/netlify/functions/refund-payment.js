import { db } from "./_shared/db.js";
import { requireAuth } from "./_shared/auth.js";
import { toCents } from "./_shared/pay.js";

// Sends money back to the client's card through Stripe and records it on the
// job as a negative payment. Needs the Dashboard login: the AI agent's key and
// the client's link can't reach it.
//
// Money only moves once per request: the Dashboard sends a requestId, kept in
// Stripe with the refund. If the answer got lost or the job couldn't be saved,
// trying again finds that refund and only finishes recording it.
const STRIPE_API = "https://api.stripe.com/v1";

async function stripe(path, params, idempotencyKey) {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY is not configured");
  const res = await fetch(STRIPE_API + path, {
    ...(params ? { method: "POST", body: new URLSearchParams(params).toString() } : {}),
    headers: {
      Authorization: "Basic " + Buffer.from(key + ":").toString("base64"),
      ...(params ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
  });
  const data = await res.json();
  if (!res.ok) {
    const err = new Error(data?.error?.message || `Stripe returned ${res.status}`);
    err.stripeStatus = res.status;
    throw err;
  }
  return data;
}

const refuse = (error, status = 400) => Response.json({ error }, { status });
const money = cents => "$" + (cents / 100).toFixed(2);
const went = r => r && r.status !== "failed" && r.status !== "canceled";

export default async (req) => {
  if (!(await requireAuth(req))) return refuse("Unauthorized", 401);
  if (req.method !== "POST") return refuse("Method not allowed", 405);

  try {
    const { projectId, paymentId, amount, requestId, notOwed } = await req.json();
    const cents = Math.round(Number(amount) * 100);
    if (!projectId || !paymentId || !/^[\w-]{8,80}$/.test(String(requestId || ""))) return refuse("Something is missing. Close this window and try again.");
    if (!(cents > 0)) return refuse("Enter an amount greater than $0.");

    const [row] = await db.sql`SELECT payments FROM job_meta WHERE project_id = ${projectId}`;
    const payments = Array.isArray(row?.payments) ? row.payments : [];
    const pm = payments.find(p => p && p.id === paymentId);
    if (!pm) return refuse("That payment is no longer on this job. Refresh and check again.", 404);
    if (!pm.stripeSessionId) return refuse("That payment wasn't made by card through Stripe, so it can't be refunded from here.");

    let session;
    try {
      session = await stripe(`/checkout/sessions/${encodeURIComponent(pm.stripeSessionId)}`);
    } catch (err) {
      if (err.stripeStatus === 404) return refuse("Stripe doesn't know this payment. It was probably made in the other Stripe mode (test or live).");
      throw err;
    }
    const intent = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
    if (!intent || session.payment_status !== "paid") return refuse("Stripe has no completed payment to refund here.");

    const done = (await stripe(`/refunds?payment_intent=${encodeURIComponent(intent)}&limit=100`)).data || [];
    let refund = done.find(r => went(r) && r.metadata?.request_id === requestId);
    if (!refund) {
      const left = (Number(session.amount_total) || 0) - done.filter(went).reduce((s, r) => s + r.amount, 0);
      if (cents > left) {
        return refuse(left > 0
          ? `Stripe can refund at most ${money(left)} on this payment.`
          : "Stripe shows this payment as already refunded in full. If the job doesn't show it, add it with + Payment → Refund.");
      }
      refund = await stripe("/refunds", {
        payment_intent: intent,
        amount: String(cents),
        reason: "requested_by_customer",
        "metadata[project_id]": projectId,
        "metadata[payment_id]": paymentId,
        "metadata[request_id]": requestId,
      }, `refund_${requestId}_${cents}`);
      if (!went(refund)) return refuse("Stripe could not send this refund. Nothing was refunded.");
    }

    // The job's price goes back first, then the card fee the client paid on
    // top (it is kept apart on the payment, so it is on the refund too).
    const recorded = p => p && p.refundOf === paymentId && p.stripeRefundId !== refund.id;
    const priceBack = payments.filter(recorded).reduce((s, p) => s - (Number(p.amount) || 0), 0);
    const total = refund.amount / 100;
    const fee = Number(pm.cardFee) > 0 ? toCents(Math.max(0, total - Math.max(0, pm.amount - priceBack))) : 0;
    // The sales tax inside that fee goes back with it, in proportion (to the cent over all refunds).
    const feeBack = payments.filter(recorded).reduce((s, p) => s - (Number(p.cardFee) || 0), 0);
    const feeTaxAt = f => toCents(f * (Number(pm.cardFeeTax) || 0) / Number(pm.cardFee));
    const feeTax = fee > 0 ? toCents(feeTaxAt(feeBack + fee) - feeTaxAt(feeBack)) : 0;
    // The part of the price the client doesn't have to pay again.
    const off = Math.min(Math.max(0, toCents(Number(notOwed) || 0)), toCents(total - fee));
    const entry = {
      // same form as other payments' ids: they carry the moment they were made
      id: `pmt_${(refund.created || Math.floor(Date.now() / 1000)) * 1000}_${refund.id}`,
      amount: -toCents(total - fee),
      method: "Refund — Card (Stripe)",
      date: new Date().toLocaleDateString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric", year: "numeric" }),
      stripeRefundId: refund.id,
      refundOf: paymentId,
      ...(off > 0 ? { notOwed: off } : {}),
      ...(fee > 0 ? { cardFee: -fee } : {}),
      ...(feeTax > 0 ? { cardFeeTax: -feeTax } : {}),
    };

    // The money is already on its way: whatever happens from here, say so.
    try {
      // One atomic statement, and only if this refund isn't on the job yet.
      const [saved] = await db.sql`
        UPDATE job_meta SET
          payments = CASE WHEN payments @> ${JSON.stringify([{ stripeRefundId: refund.id }])}::jsonb THEN payments
                     ELSE (CASE WHEN jsonb_typeof(payments) = 'array' THEN payments ELSE '[]'::jsonb END) || ${JSON.stringify([entry])}::jsonb END,
          updated_at = NOW()
        WHERE project_id = ${projectId}
        RETURNING payments
      `;
      if (saved) {
        const mine = saved.payments.find(p => p.stripeRefundId === refund.id);
        return Response.json({ refunded: total, status: refund.status, recorded: true, payment: mine });
      }
    } catch (err) {
      console.error("refund-payment: refunded, but not recorded:", refund.id, err);
    }
    return Response.json({ refunded: total, status: refund.status, recorded: false });
  } catch (err) {
    console.error("refund-payment function error:", err);
    // Stripe said no (4xx): nothing was refunded. Anything else is unknown.
    if (err.stripeStatus >= 400 && err.stripeStatus < 500 && err.stripeStatus !== 409) return refuse("Stripe refused the refund: " + err.message);
    return refuse("Couldn't confirm the refund with Stripe. Press Refund again: it won't be sent twice.", 502);
  }
};

export const config = { path: "/api/refund-payment" };
