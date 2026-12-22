import { db } from "./_shared/db.js";
import { requireAuth } from "./_shared/auth.js";

// What the owner did with notifications: read, snoozed, done, or answered (a
// question from the AI agent). Kept on the server so every device agrees.
// The list itself comes with /api/sync-all.
const time = v => { const n = Math.floor(Number(v)); return n > 0 && n < 1e14 ? n : 0; };

export default async (req) => {
  if (!(await requireAuth(req))) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (req.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405 });
  try {
    const body = await req.json().catch(() => null);
    const states = body && body.states && typeof body.states === "object" ? Object.entries(body.states) : [];
    if (!states.length || states.length > 500 || states.some(([k, s]) => !k || k.length > 300 || !s || typeof s !== "object")) {
      return Response.json({ error: "states is required" }, { status: 400 });
    }
    const rows = states.map(([key, s]) => ({ key, r: time(s.readAt), z: time(s.snoozeUntil), d: time(s.doneAt) })).filter(x => x.r || x.z || x.d);
    if (rows.length) {
      // Only what was sent changes: 0 means "not part of this change".
      await db.sql`
        INSERT INTO notif_state (key, read_at, snooze_until, done_at, updated_at)
        SELECT x.key, x.r, x.z, x.d, NOW() FROM jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) AS x(key TEXT, r BIGINT, z BIGINT, d BIGINT)
        ON CONFLICT (key) DO UPDATE SET updated_at = NOW(),
          read_at = CASE WHEN EXCLUDED.read_at > 0 THEN EXCLUDED.read_at ELSE notif_state.read_at END,
          snooze_until = CASE WHEN EXCLUDED.snooze_until > 0 THEN EXCLUDED.snooze_until ELSE notif_state.snooze_until END,
          done_at = CASE WHEN EXCLUDED.done_at > 0 THEN EXCLUDED.done_at ELSE notif_state.done_at END`;
    }
    for (const [key, s] of states) {
      const answer = typeof s.answer === "string" ? s.answer.trim().slice(0, 2000) : "";
      if (!answer || !key.startsWith("ag|")) continue;
      // Can be changed until the agent has read it.
      await db.sql`
        UPDATE notifications SET answer = ${answer}, answered_at = NOW()
        WHERE id = ${key.slice(3)} AND kind = 'question' AND agent_seen_at IS NULL AND closed_at IS NULL`;
    }
    return Response.json({ ok: true });
  } catch (err) {
    console.error("notifications function error:", err);
    return Response.json({ error: "Something went wrong." }, { status: 500 });
  }
};

export const config = { path: "/api/notifications" };
