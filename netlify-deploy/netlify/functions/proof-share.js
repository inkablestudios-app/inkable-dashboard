import { db } from "./_shared/db.js";
import { requireAuth } from "./_shared/auth.js";
import crypto from "node:crypto";


export default async (req) => {
  if (!(await requireAuth(req))) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    if (req.method === "GET") {
      const url = new URL(req.url);
      const projectId = url.searchParams.get("projectId");
      if (!projectId) return Response.json({ error: "projectId is required" }, { status: 400 });

      const rows = await db.sql`
        SELECT ps.*, COALESCE(jm.proof_link, '') <> '' AND jm.proof_link = ps.proof_open_link AS proof_opened
        FROM proof_shares ps LEFT JOIN job_meta jm ON jm.project_id = ps.project_id
        WHERE ps.project_id = ${projectId}`;
      if (!rows.length) return Response.json({ exists: false });
      const r = rows[0];
      return Response.json({
        exists: true, token: r.token,
        firstViewedAt: r.first_viewed_at, lastViewedAt: r.last_viewed_at, viewCount: r.view_count,
        response: r.response, responseNote: r.response_note, responseAt: r.response_at,
        approvalChecks: r.response === "approved" ? r.approval_checks || "" : "", changesCount: r.changes_count || 0,
        acceptedTerms: r.estimate_accepted_terms || "",
        // Opens of the proof that's up now (null = none recorded).
        proofOpens: r.proof_opened ? { first: r.proof_first_open_at, last: r.proof_last_open_at, count: r.proof_open_count } : null,
      });
    }

    if (req.method === "POST") {
      const { projectId, resetResponse, notRevision } = await req.json();
      if (!projectId) return Response.json({ error: "projectId is required" }, { status: 400 });

      // Idempotent — "same link always works" means re-clicking "Get
      // Client Link" on a job that already has one just hands back the
      // existing token instead of minting a second, orphaned one.
      const existing = await db.sql`SELECT token FROM proof_shares WHERE project_id = ${projectId}`;
      if (existing.length) {
        // resetResponse is explicit and opt-in — set specifically when a
        // proof gets replaced after changes were requested, so the client
        // sees fresh Approve/Request Changes options for the NEW version
        // instead of their old response blocking anything. A plain
        // re-fetch of the link (just to copy it again) never touches this.
        if (resetResponse) {
          await db.sql`
            UPDATE proof_shares SET
              -- They asked for a different job (it got a new price), not for a revision: that one isn't counted.
              changes_count = GREATEST(0, COALESCE(changes_count, 0) - CASE WHEN ${!!notRevision}::boolean AND response = 'changes' THEN 1 ELSE 0 END),
              response = NULL, response_note = '', response_at = NULL, approval_checks = ''
            WHERE project_id = ${projectId}
          `;
        }
        return Response.json({ token: existing[0].token });
      }

      const token = crypto.randomBytes(24).toString("base64url");
      await db.sql`INSERT INTO proof_shares (token, project_id) VALUES (${token}, ${projectId})`;
      return Response.json({ token });
    }

    return Response.json({ error: "Method not allowed" }, { status: 405 });
  } catch (err) {
    console.error("proof-share function error:", err);
    return Response.json({ error: err.message }, { status: 500 });
  }
};

export const config = { path: "/api/proof-share" };
