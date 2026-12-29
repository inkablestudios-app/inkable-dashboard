// What a client is asked to pay, worked out in one place so the client
// page shows exactly the amount Stripe will charge.

// Rounds to the cent the way people do (32.175 -> 32.18), not the way
// binary floating point does (32.17).
const toCents = n => Number(Math.round(Number(n) + "e2") + "e-2");

// This job's own deposit % if it has one, else the shop default, else 50%.
// 0 is a real choice: no deposit, the client pays when the job is done.
const pct = v => (v !== null && v !== undefined && v !== "" && Number(v) >= 0) ? Number(v) : null;
export function jobDepositPct(summary, settings) {
  return Math.min(100, pct(summary?.depositPct) ?? pct(settings?.depositPct) ?? 50);
}

// "Start without deposit" on the job page (the "nodeposit" tag): from then on
// the job works like one with no deposit, and what's owed is the whole balance.
export const depositWaived = tags => (Array.isArray(tags) ? tags : []).includes("nodeposit");
export const withWaiver = (summary, tags) => summary && depositWaived(tags) ? { ...summary, depositPct: 0, paySchedule: null } : summary;

// Extra revisions are added to the last payment, on top of the estimate the
// client accepted (baseTotal): the deposit and the acceptance stay on that one.
// The amount already has the job's sales tax in it.
export function withCharges(summary, charges) {
  if (typeof charges === "string") { try { charges = JSON.parse(charges); } catch { charges = []; } }
  const list = (Array.isArray(charges) ? charges : []).filter(c => Number(c?.amount) > 0);
  if (!summary || !list.length) return summary;
  const extraTotal = toCents(list.reduce((s, c) => s + Number(c.amount), 0)), baseTotal = Number(summary.total) || 0;
  return { ...summary, baseTotal, extraTotal, extraCount: list.length, total: toCents(baseTotal + extraTotal) };
}
export const baseTotalOf = summary => Number(summary?.baseTotal ?? summary?.total);

// A job paid in stages (e.g. 50/40/10): the stage percentages, else null.
export function paySchedule(summary) {
  const s = Array.isArray(summary?.paySchedule) ? summary.paySchedule.map(Number) : null;
  return s && s.length > 1 && s.every(n => n > 0) && Math.abs(s.reduce((a, b) => a + b, 0) - 100) < 0.001 ? s : null;
}

// The next amount to ask for: the next stage of a schedule, or the deposit
// before anything is paid, or what's left. null = nothing to ask for yet
// (no deposit, nothing paid: the client pays at completion).
export function nextPayment(summary, settings, paid) {
  const total = Number(summary.total) || 0, balance = Math.max(0, total - paid);
  if (balance <= 0.005) return null;
  const stages = paySchedule(summary);
  if (stages) {
    let target = 0;
    for (let i = 0; i < stages.length; i++) {
      target += stages[i];
      // The last stage takes whatever is left, extra revisions included.
      const due = toCents(i === stages.length - 1 ? balance : baseTotalOf(summary) * target / 100 - paid);
      if (due > 0.005) return { amount: Math.min(due, toCents(balance)), label: `Payment ${i + 1} of ${stages.length} (${stages[i]}%)`, stage: i + 1, stages: stages.length };
    }
    return { amount: toCents(balance), label: "Remaining balance" };
  }
  if (paid > 0.005) return { amount: toCents(balance), label: "Remaining balance" };
  const dep = jobDepositPct(summary, settings);
  if (dep <= 0) return null;
  return { amount: depositAmount(summary, dep), label: dep + "% deposit" };
}

// The sales tax rate on a card fee added at checkout (0 = not taxed). Jobs quoted
// before the fee was taxed don't have cardFeeTaxed and keep what they were quoted.
export const cardFeeTaxRate = summary => summary?.cardFeeTaxed && !summary.taxExempt ? Number(summary.taxRate) || 0 : 0;

// Card fee added at checkout, for jobs set to charge it only when paying by card:
// { tax, total }, where total is what the client pays on top, tax included.
export function cardFeeFor(summary, amount) {
  if (!summary?.cardFeeOnCard) return { tax: 0, total: 0 };
  const fee = toCents(amount * (Number(summary.cardFeePct) || 0) / 100 + (Number(summary.cardFeeFixed) || 0));
  const tax = toCents(fee * cardFeeTaxRate(summary) / 100);
  return { tax, total: toCents(fee + tax) };
}

export function depositAmount(summary, pct) {
  return toCents(baseTotalOf(summary) * pct / 100);
}

export function paidSoFar(payments) {
  return (payments || []).reduce((s, p) => s + (parseFloat(p.amount) || 0), 0);
}
// Refunds the client doesn't have to pay again come off the price (same rule as
// getNotOwed in index.html). What counts against the price is both together.
export const notOwed = payments => (payments || []).reduce((s, p) => s + (Number(p.notOwed) || 0), 0);
export const settledSoFar = payments => paidSoFar(payments) + notOwed(payments);

// The client must (re)accept before paying when nothing is paid yet, or
// when they accepted a different total (the job was re-priced since).
// Older jobs paid before online acceptance existed have no record and
// carry on as before. Once the proof is up, a job that never had an online
// acceptance isn't asked for one any more (it was agreed another way), but a
// new price after accepting still is.
export function needsAcceptance({ accepted, acceptedAt, paid, proofing }) {
  return !accepted && ((paid <= 0.005 && !proofing) || !!acceptedAt);
}

// The job has moved past the estimate: a proof is up for the client.
export const isProofing = (proofLink, status) => !!proofLink && !["send", "art", "cancelled"].includes(status || "send");

// The money that starts the job is in: the deposit (or the first stage), or the whole
// price on a job with no deposit. Same rule as startMoneyIn in index.html.
export function startMoneyIn(summary, settings, tags, payments) {
  const s = withWaiver(summary, tags), total = Number(s?.total) || 0;
  if (!(total > 0)) return false;
  const first = paySchedule(s)?.[0] ?? jobDepositPct(s, settings);
  return settledSoFar(payments) >= (first > 0 ? depositAmount(s, first) : total) - 0.005;
}

// Stripe won't take a card payment under 50 cents.
export const STRIPE_MIN = 0.5;

// Dates follow the shop's clock (Houston), not the server's (UTC), so the
// client page, the estimate PDF and this check all agree on the last day.
const SHOP_TZ = "America/Chicago";
function shopClock(ms) {
  const p = {};
  for (const x of new Intl.DateTimeFormat("en-US", { timeZone: SHOP_TZ, year: "numeric", month: "numeric",
    day: "numeric", hour: "numeric", minute: "numeric", second: "numeric", hourCycle: "h23" }).formatToParts(new Date(ms))) {
    p[x.type] = Number(x.value);
  }
  return p;
}
// The moment a shop-calendar day starts (midnight in Houston).
function shopMidnight(y, m, d) {
  const utcMidnight = Date.UTC(y, m - 1, d);
  let t = utcMidnight;
  for (let i = 0; i < 2; i++) {
    const c = shopClock(t);
    t = utcMidnight - (Date.UTC(c.year, c.month - 1, c.day, c.hour, c.minute, c.second) - t);
  }
  return t;
}

// When an estimate's price stops being valid: quoted date + N days (end of
// that day, shop time). Estimates saved before this existed have no expiry.
export function estimateValidity(summary) {
  const days = Number(summary?.validDays);
  const q = summary?.quotedAt ? new Date(summary.quotedAt) : null;
  if (!(days > 0) || !q || isNaN(q)) return { days: 0, expiresAt: 0 };
  const c = shopClock(q.getTime());
  return { days, expiresAt: shopMidnight(c.year, c.month, c.day + days + 1) };
}

// Who accepts: the client on the job (they don't type a name).
export const acceptName = (clientName, state) => String(clientName || state?.form?.billingName || "").trim().slice(0, 120) || "the client";

export { toCents };
