import { db } from "./_shared/db.js";
import { requireAuth } from "./_shared/auth.js";


// Same stripping as projects.js's bulk listing — the PDF bytes are the
// heaviest thing in this whole payload, and this endpoint runs on every
// login. Keeping them out here is what actually fixes the local storage
// quota problem, not just the try/catch that handles it gracefully.
function stripPdfBytes(exportedPdfs) {
  if (!exportedPdfs) return {};
  const out = {};
  for (const [type, snap] of Object.entries(exportedPdfs)) {
    out[type] = { savedAt: snap.savedAt, storedInCloud: true };
  }
  return out;
}

// One round-trip for the "pull the latest before showing anything" step on
// app load, instead of four separate requests. Read-only — writes still go
// through the individual endpoints (clients.js, projects.js, job-meta.js,
// pricing.js) so each save stays a small, precise operation, not a full
// re-upload of everything.
export default async (req) => {
  if (!(await requireAuth(req))) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (req.method !== "GET") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }
  try {
    const [clientRows, projectRows, metaRows, pricingRows, proofRows, noteRows, stateRows] = await Promise.all([
      db.sql`SELECT * FROM clients ORDER BY name`,
      db.sql`SELECT * FROM projects ORDER BY saved_at DESC`,
      db.sql`SELECT * FROM job_meta`,
      db.sql`SELECT data FROM pricing_settings WHERE id = 1`,
      // Only rows with an actual response — this powers the "client
      // responded while you were away" notification, so jobs no one's
      // replied to yet don't need to come along for the ride.
      db.sql`SELECT project_id, response, response_note, response_at, estimate_accepted_at, estimate_accepted_name, estimate_accepted_total
             FROM proof_shares WHERE response IS NOT NULL OR estimate_accepted_at IS NOT NULL`,
      // From the AI agent: everything still open, plus two months of history.
      db.sql`SELECT n.* FROM notifications n LEFT JOIN notif_state s ON s.key = 'ag|' || n.id
             WHERE n.closed_at IS NULL AND (n.created_at > NOW() - INTERVAL '60 days'
               OR (n.kind <> 'news' AND n.answer IS NULL AND COALESCE(s.done_at, 0) = 0))
             ORDER BY n.created_at DESC LIMIT 500`,
      // A wrap already followed up stays that way for good.
      db.sql`SELECT key, read_at, snooze_until, done_at FROM notif_state WHERE updated_at > NOW() - INTERVAL '120 days' OR key LIKE 'wrap|%'`,
    ]);

    const clients = clientRows.map(r => ({
      id: r.id, name: r.name, phone: r.phone, email: r.email || "", addr: r.addr, city: r.city,
      state: r.state, zip: r.zip, notes: r.notes, log: r.log,
      leadSource: r.lead_source, prefs: r.prefs || {},
    }));

    const projects = projectRows.map(r => ({
      id: r.id, name: r.name, estNo: r.est_no, projectNum: r.project_num,
      clientId: r.client_id, savedAt: r.saved_at, docType: r.doc_type,
      state: r.state, exportedPdfs: stripPdfBytes(r.exported_pdfs),
    }));

    const jobMeta = {};
    metaRows.forEach(r => {
      jobMeta[r.project_id] = {
        status: r.status, tags: r.tags, notes: r.notes,
        installDate: r.install_date, installTime: r.install_time, proofLink: r.proof_link, estimateVisualLink: r.estimate_visual_link, statusAt: Number(r.status_at) || 0, payments: r.payments,
        expenses: r.expenses, charges: r.charges || [], payMails: r.pay_mails || [], excluded: r.is_excluded, calendarEventId: r.calendar_event_id, holdAt: Number(r.hold_at) || 0, deadline: r.deadline || "",
      };
    });

    const proofResponses = {};
    const estimateAcceptances = {};
    proofRows.forEach(r => {
      if (r.estimate_accepted_at) {
        estimateAcceptances[r.project_id] = {
          name: r.estimate_accepted_name, at: r.estimate_accepted_at, total: Number(r.estimate_accepted_total),
        };
      }
      if (!r.response) return;
      proofResponses[r.project_id] = {
        response: r.response, responseNote: r.response_note, responseAt: r.response_at,
      };
    });

    return Response.json({
      clients,
      projects,
      jobMeta,
      pricing: pricingRows[0]?.data || {},
      proofResponses,
      estimateAcceptances,
      agentNotifications: noteRows.map(n => ({
        id: n.id, projectId: n.project_id || "", kind: n.kind, client: n.client, body: n.body, options: n.options || [], link: n.link, emailId: n.email_id || "",
        at: new Date(n.created_at).getTime(), answer: n.answer || "", answeredAt: n.answered_at ? new Date(n.answered_at).getTime() : 0, agentSeen: !!n.agent_seen_at,
      })),
      notifStates: Object.fromEntries(stateRows.map(s => [s.key, { readAt: Number(s.read_at), snoozeUntil: Number(s.snooze_until), doneAt: Number(s.done_at) }])),
    });
  } catch (err) {
    console.error("sync-all function error:", err);
    return Response.json({ error: err.message }, { status: 500 });
  }
};

export const config = { path: "/api/sync-all" };
