import { db } from "./_shared/db.js";
import { jobDepositPct, depositAmount, paidSoFar, settledSoFar, notOwed, needsAcceptance, isProofing, nextPayment, cardFeeTaxRate, STRIPE_MIN, depositWaived, withWaiver, withCharges, baseTotalOf, estimateValidity, acceptName } from "./_shared/pay.js";


// Converts a Google Drive "view" link into the embeddable "preview" format
// — same conversion the main Dashboard uses, needed here too since this
// page also has to display the proof inline.
function getDriveEmbedUrl(url) {
  const match = url && url.match(/\/file\/d\/([^/]+)/);
  return match ? `https://drive.google.com/file/d/${match[1]}/preview` : url;
}

// What the client confirms when approving a proof.
const APPROVAL_CHECKS = ["spelling", "sizes", "colors"];

// Email apps and chat apps fetch links by themselves, for previews and virus
// checks. Most never run the page, so they never get as far as reporting an
// open; this catches the ones that do and say what they are.
const AUTOMATIC_VISIT = /bot\b|crawl|spider|slurp|headless|phantom|preview|scanner|urlscan|safelinks|proofpoint|mimecast|barracuda|facebookexternalhit|curl|wget|python|node-fetch|axios|go-http/i;

// Someone opened the client page. Reloads within 30 minutes are the same visit.
// `seen` is the proof that was on their screen: an open only counts for the
// current proof if that's the one they saw.
async function recordOpen(token, seen) {
  const rows = await db.sql`
    SELECT jm.proof_link FROM proof_shares ps LEFT JOIN job_meta jm ON jm.project_id = ps.project_id WHERE ps.token = ${token}`;
  if (!rows.length) return;
  await db.sql`
    UPDATE proof_shares SET
      view_count = COALESCE(view_count, 0) + CASE WHEN last_viewed_at > NOW() - INTERVAL '30 minutes' THEN 0 ELSE 1 END,
      first_viewed_at = COALESCE(first_viewed_at, NOW()),
      last_viewed_at = NOW()
    WHERE token = ${token}`;
  const link = rows[0].proof_link;
  if (!link || getDriveEmbedUrl(link) !== seen) return;
  await db.sql`
    UPDATE proof_shares SET
      proof_open_count = CASE WHEN proof_open_link IS DISTINCT FROM ${link} THEN 1
        WHEN proof_last_open_at > NOW() - INTERVAL '30 minutes' THEN proof_open_count ELSE proof_open_count + 1 END,
      proof_first_open_at = CASE WHEN proof_open_link IS DISTINCT FROM ${link} THEN NOW() ELSE COALESCE(proof_first_open_at, NOW()) END,
      proof_last_open_at = NOW(),
      proof_open_link = ${link}
    WHERE token = ${token}`;
}

export default async (req) => {
  const url = new URL(req.url);
  const token = url.searchParams.get("token");
  if (!token) return Response.json({ error: "Missing token" }, { status: 400 });

  try {
    if (req.method === "GET") {
      const rows = await db.sql`
        SELECT ps.*, p.name AS job_name, p.est_no, p.state, p.saved_at, p.client_id,
               jm.proof_link, jm.estimate_visual_link, jm.status, jm.install_date, jm.payments, jm.charges, jm.tags,
               c.name AS client_name, c.addr AS client_addr, c.city AS client_city, c.state AS client_state,
               c.zip AS client_zip, c.phone AS client_phone, c.email AS client_email
        FROM proof_shares ps
        JOIN projects p ON p.id = ps.project_id
        LEFT JOIN job_meta jm ON jm.project_id = ps.project_id
        LEFT JOIN clients c ON c.id = p.client_id
        WHERE ps.token = ${token}
      `;
      if (!rows.length) return Response.json({ error: "This link isn't valid — it may have been removed." }, { status: 404 });
      const r = rows[0];

      // Loading the page isn't counted as the client opening it: link checkers
      // do that too. The page reports an open once someone is really there
      // (see "opened" below), and never for the shop's own devices.

      // state may come back as a JSON string or an already-parsed object
      // depending on the driver — handle both rather than assume.
      let state = r.state;
      if (typeof state === "string") {
        try { state = JSON.parse(state); } catch { state = {}; }
      }
      const estimateSummary = withWaiver(withCharges(state?.form?.estimateSummary || null, r.charges), r.tags);

      let payments = r.payments;
      if (typeof payments === "string") {
        try { payments = JSON.parse(payments); } catch { payments = []; }
      }
      // Shop settings the client page needs (deposit %, contact details).
      const settingsRows = await db.sql`SELECT data FROM pricing_settings WHERE id = 1`;
      let settings = settingsRows[0]?.data || {};
      if (typeof settings === "string") { try { settings = JSON.parse(settings); } catch { settings = {}; } }

      const paid = paidSoFar(payments), settled = settledSoFar(payments);
      const balance = estimateSummary ? Math.max(0, estimateSummary.total - settled) : 0;
      // Back from Stripe: has that checkout's payment been recorded yet?
      const session = url.searchParams.get("session");
      const paymentConfirmed = !!session && (payments || []).some(p => p.stripeSessionId === session);
      const accepted = !!(r.estimate_accepted_at && estimateSummary &&
        Math.abs(Number(r.estimate_accepted_total) - baseTotalOf(estimateSummary)) < 0.005);
      const proofing = isProofing(r.proof_link, r.status);
      const mustAccept = !!estimateSummary && needsAcceptance({ accepted, acceptedAt: r.estimate_accepted_at, paid: settled, proofing });
      const validity = estimateValidity(estimateSummary);
      // Expiry only matters while the client still has to accept this price.
      const expired = !!(validity.expiresAt && Date.now() > validity.expiresAt && mustAccept);
      const depositPct = jobDepositPct(estimateSummary, settings);

      return Response.json({
        jobName: state?.form?.jobName || r.job_name || "Your job",
        estNo: r.est_no || "",
        jobDesc: state?.form?.jobDesc || "",
        clientName: r.client_name || "",
        // For the estimate sheet (the client's own details, like on the PDF).
        clientAddr: r.client_addr || "",
        clientCityLine: [[r.client_city, r.client_state].filter(Boolean).join(", "), r.client_zip].filter(Boolean).join(" "),
        clientPhone: r.client_phone || "",
        clientEmail: r.client_email || "",
        notes: state?.form?.notes || "",
        // the job's tax rate (older saves don't have it in the summary)
        taxRate: (() => { try { const r = JSON.parse(state?.form?.pricerData || "{}").taxRate; return r != null ? Number(r) : null; } catch { return null; } })(),
        status: r.status || "send",
        requestedDate: r.saved_at || "",
        installDate: r.install_date || "",
        // Both can be empty: the page still shows the estimate and payment
        // (a deposit usually comes before any design work).
        proofEmbedUrl: r.proof_link ? getDriveEmbedUrl(r.proof_link) : null,
        estimateVisualEmbedUrl: r.estimate_visual_link ? getDriveEmbedUrl(r.estimate_visual_link) : null,
        response: r.response,
        // After asking for changes they can still approve the proof as it is, unless they accepted a new price since: that job needs a new proof.
        canApproveAsIs: r.response === "changes" && !!r.proof_link && !["approved", "prod", "done", "cancelled"].includes(r.status) && !(accepted && new Date(r.estimate_accepted_at) > new Date(r.response_at)),
        responseNote: r.response_note,
        estimateSummary,
        // Once accepted, the terms they accepted, even if the job's were edited since.
        terms: (accepted && r.estimate_accepted_terms) || state?.form?.terms || "",
        validDays: validity.days || null,
        validUntil: validity.expiresAt ? new Date(validity.expiresAt - 1).toISOString() : null,
        expired,
        // Accepted only counts for the total that was actually accepted.
        estimateAccepted: accepted ? { name: r.estimate_accepted_name, at: r.estimate_accepted_at } : null,
        estimateChangedSinceAccepted: !!(r.estimate_accepted_at && estimateSummary &&
          Math.abs(Number(r.estimate_accepted_total) - baseTotalOf(estimateSummary)) >= 0.005),
        paid,
        refundOff: notOwed(payments), // refunded and not owed again
        balance,
        paymentConfirmed,
        // Accept box shown (first payment, or re-priced since accepting).
        needsAcceptance: mustAccept,
        // With a proof up, the page leaves the estimate out (the total and the
        // payment stay), unless there's a new price to accept.
        hideEstimate: proofing && !mustAccept,
        // This job's own deposit % if it has one, else the shop default, and
        // the exact amount Stripe would charge for it.
        depositPct,
        depositWaived: depositWaived(r.tags),
        depositAmount: estimateSummary ? depositAmount(estimateSummary, depositPct) : 0,
        // What the next payment button asks for (a schedule's next stage, the
        // deposit, or what's left); null = nothing due until completion.
        nextPayment: estimateSummary ? nextPayment(estimateSummary, settings, settled) : null,
        paySchedule: estimateSummary?.paySchedule || null,
        // Jobs set to add the card fee only when paying by card.
        cardFee: estimateSummary?.cardFeeOnCard ? { pct: Number(estimateSummary.cardFeePct) || 0, fixed: Number(estimateSummary.cardFeeFixed) || 0, taxRate: cardFeeTaxRate(estimateSummary) } : null,
        minCardAmount: STRIPE_MIN,
        business: {
          email: settings.bizEmail ?? "inkablestudios@gmail.com",
          phone: settings.bizPhone ?? "",
          instagram: settings.bizInstagram ?? "@inkablehtx",
          address: String(settings.bizAddress || "").slice(0, 200),
          website: String(settings.bizWebsite || "").slice(0, 200),
          // Settings → Themes (blank = the page picks its usual one)
          theme: /^[a-z0-9-]{1,30}$/.test(settings.clientTheme || "") ? settings.clientTheme : "",
          // Settings → Branding (blank = the built-in look)
          accent: /^#[0-9a-f]{6}$/i.test(settings.accentColor || "") ? settings.accentColor : "",
          logo: /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(settings.bizLogo || "") ? settings.bizLogo : "",
        },
      });
    }

    if (req.method === "POST") {
      const body = await req.json();

      // Client accepts without paying online (cash, check, or no deposit; paying
      // by card accepts by itself, see create-checkout-session): the exact total
      // they saw, recorded with the date, the terms and the client's name. Doesn't change the job status (that stays yours);
      // it marks the job as committed and alerts you on the Dashboard.
      if (body.action === "accept-estimate") {
        const rows = await db.sql`
          SELECT ps.project_id, p.state, jm.status, jm.charges, c.name AS client_name FROM proof_shares ps JOIN projects p ON p.id = ps.project_id
          LEFT JOIN clients c ON c.id = p.client_id
          LEFT JOIN job_meta jm ON jm.project_id = ps.project_id
          WHERE ps.token = ${token}`;
        if (!rows.length) return Response.json({ error: "This link isn't valid." }, { status: 404 });
        if (rows[0].status === "cancelled") return Response.json({ error: "This job was cancelled." }, { status: 400 });
        let st = rows[0].state;
        if (typeof st === "string") { try { st = JSON.parse(st); } catch { st = {}; } }
        const name = acceptName(rows[0].client_name, st), terms = st?.form?.terms || "";
        const total = Number(st?.form?.estimateSummary?.total);
        if (!(total > 0)) return Response.json({ error: "There's no estimate to accept yet." }, { status: 400 });
        const shown = Number(withCharges(st.form.estimateSummary, rows[0].charges).total);
        // Record only the price the client was looking at. If the job was
        // re-priced after their page loaded, they must see the new total first.
        if (!(Math.abs(Number(body.total) - shown) < 0.005) || (body.terms != null && body.terms !== terms)) {
          return Response.json({ error: "This estimate was just updated. Please review it and accept again.", changed: true }, { status: 409 });
        }
        const v = estimateValidity(st?.form?.estimateSummary);
        if (v.expiresAt && Date.now() > v.expiresAt) {
          return Response.json({ error: "This estimate has expired. Please contact us for an updated quote." }, { status: 400 });
        }
        await db.sql`
          UPDATE proof_shares SET estimate_accepted_at = NOW(), estimate_accepted_name = ${name},
            estimate_accepted_total = ${total}, estimate_accepted_terms = ${terms}
          WHERE token = ${token}`;
        return Response.json({ ok: true });
      }

      if (body.action === "opened") {
        if (!AUTOMATIC_VISIT.test(req.headers.get("user-agent") || "")) await recordOpen(token, String(body.proof || ""));
        return Response.json({ ok: true });
      }

      const response = body.response;
      const note = (body.note || "").slice(0, 2000); // sane cap, this is unauthenticated input
      if (!["approved", "changes"].includes(response)) {
        return Response.json({ error: "Invalid response" }, { status: 400 });
      }

      const rows = await db.sql`
        SELECT ps.project_id, jm.status, jm.proof_link FROM proof_shares ps
        LEFT JOIN job_meta jm ON jm.project_id = ps.project_id
        WHERE ps.token = ${token}`;
      if (!rows.length) return Response.json({ error: "This link isn't valid." }, { status: 404 });
      const projectId = rows[0].project_id;
      // An answer is about the proof the client was looking at. If a newer one
      // went up after their page loaded, they need to see that one first.
      const current = rows[0].proof_link ? getDriveEmbedUrl(rows[0].proof_link) : "";
      if (body.proof != null && body.proof !== current) {
        return Response.json({ error: "A newer version of your proof was just uploaded. Please refresh this page to see it.", changed: true }, { status: 409 });
      }
      const approved = response === "approved";
      if (approved && !current) return Response.json({ error: "There's no proof to approve yet." }, { status: 400 });
      if (approved && !APPROVAL_CHECKS.every(k => body.checks?.[k] === true)) {
        return Response.json({ error: "Please refresh the page, then confirm the spelling, sizes and colors to approve." }, { status: 400 });
      }

      await db.sql`
        UPDATE proof_shares SET
          changes_count = COALESCE(changes_count, 0) + CASE WHEN ${!approved}::boolean AND response IS DISTINCT FROM 'changes' THEN 1 ELSE 0 END,
          response = ${response}, response_note = ${note}, response_at = NOW(),
          approval_checks = ${approved ? APPROVAL_CHECKS.join(",") : ""}
        WHERE token = ${token}
      `;

      // The only write this public, unauthenticated endpoint is allowed to
      // make to job_meta — and only for the ONE project this specific
      // token is tied to, never anything else. Upsert rather than a plain
      // UPDATE, since a job_meta row might not exist yet for this project
      // in the rare case a proof was uploaded before any other job_meta
      // field was ever synced.
      // Still recorded (and shown to you) when the job is already in
      // production or done, but a late click doesn't move it backwards.
      if (["prod", "done", "cancelled"].includes(rows[0].status)) return Response.json({ ok: true });
      const newStatus = approved ? "approved" : "revision";
      await db.sql`
        INSERT INTO job_meta (project_id, status, status_at, updated_at)
        VALUES (${projectId}, ${newStatus}, ${Date.now()}, NOW())
        ON CONFLICT (project_id) DO UPDATE SET status = ${newStatus}, status_at = ${Date.now()}, updated_at = NOW()
      `;

      return Response.json({ ok: true });
    }

    return Response.json({ error: "Method not allowed" }, { status: 405 });
  } catch (err) {
    console.error("proof-public function error:", err);
    return Response.json({ error: "Something went wrong on our end." }, { status: 500 });
  }
};

export const config = { path: "/api/proof-public" };
