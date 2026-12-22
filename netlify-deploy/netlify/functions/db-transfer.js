import { requireAuth } from "./_shared/auth.js";
import { netlify, ownConfigured, ownQuery, ensureOwnSchema, usingOwnDb } from "./_shared/db.js";

// Copies everything from Netlify Database to our own database (INKABLE_DB_URL)
// in one go: clients, jobs, job details and payments, settings, the login
// password, the client links the AI agent's key, and the notifications. Netlify Database is only read, never changed,
// so it stays as a fallback. Refused if the new database already has data.
const TABLES = ["clients", "projects", "job_meta", "pricing_settings", "app_auth", "proof_shares", "agent_key", "notifications", "notif_state"]; // parents first
const CHUNK = 25; // rows per insert (jobs can carry stored PDFs)

async function counts(query) {
  const out = {};
  for (const t of TABLES) out[t] = Number((await query(`SELECT COUNT(*)::int AS n FROM ${t}`))[0].n);
  return out;
}
const fromNetlify = text => netlify().sql(Object.assign([text], { raw: [text] }));

export default async (req) => {
  if (!(await requireAuth(req))) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    if (!ownConfigured()) return Response.json({ configured: false });
    await ensureOwnSchema();
    const moved = await usingOwnDb();

    if (req.method === "GET") {
      const [movedAt] = await ownQuery("SELECT value FROM inkable_meta WHERE key = 'moved_at'");
      return Response.json({ configured: true, moved, movedAt: movedAt?.value || null,
        newCounts: await counts(ownQuery), oldCounts: moved ? null : await counts(fromNetlify) });
    }

    if (req.method === "POST") {
      if (moved) return Response.json({ error: "Your data was already moved." }, { status: 409 });
      const before = await counts(ownQuery);
      if (Object.values(before).some(n => n > 0)) {
        return Response.json({ error: "The new database already has data in it, so nothing was copied." }, { status: 409 });
      }
      const copied = {};
      try {
        for (const t of TABLES) {
          const rows = await fromNetlify(`SELECT * FROM ${t}`);
          if (rows.length) {
            const dest = new Set((await ownQuery(
              "SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1", [t]))
              .map(r => r.column_name));
            const cols = Object.keys(rows[0]).filter(c => dest.has(c));
            for (let i = 0; i < rows.length; i += CHUNK) {
              const part = rows.slice(i, i + CHUNK).map(r => Object.fromEntries(cols.map(c => [c, r[c]])));
              // Postgres turns the JSON back into each column's own type.
              await ownQuery(`INSERT INTO ${t} (${cols.join(",")}) SELECT ${cols.join(",")} FROM json_populate_recordset(NULL::${t}, $1::json)`,
                [JSON.stringify(part)]);
            }
          }
          copied[t] = rows.length;
        }
        const after = await counts(ownQuery);
        const bad = TABLES.filter(t => after[t] !== copied[t]);
        if (bad.length) throw new Error("The copy didn't match (" + bad.join(", ") + ")");
      } catch (e) {
        // Undo a half-finished copy, so it can simply be tried again.
        for (const t of [...TABLES].reverse()) await ownQuery(`DELETE FROM ${t}`).catch(() => {});
        console.error("db-transfer copy failed:", e);
        return Response.json({ error: e.message + ". The copy was undone; nothing changed." }, { status: 500 });
      }
      // From now on every function uses the new database.
      await ownQuery("INSERT INTO inkable_meta (key, value) VALUES ('moved_at', $1)", [new Date().toISOString()]);
      return Response.json({ moved: true, copied });
    }
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  } catch (err) {
    console.error("db-transfer error:", err);
    return Response.json({ error: err.message }, { status: 500 });
  }
};

export const config = { path: "/api/db-transfer" };
