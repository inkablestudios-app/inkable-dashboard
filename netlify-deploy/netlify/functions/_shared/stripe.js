// The headers every call to Stripe needs. The version is fixed: without it Stripe
// uses the account's own default, and from 2026-09-30 on it refuses the
// "payment_method_types" that keeps checkout to cards. A live account can have a
// newer default than the test one. Change it only together with a test payment.
export const STRIPE_VERSION = "2026-02-25.clover";
export const stripeHeaders = (key, more = {}) => ({
  Authorization: "Basic " + Buffer.from(key + ":").toString("base64"),
  "Stripe-Version": STRIPE_VERSION,
  ...more,
});
