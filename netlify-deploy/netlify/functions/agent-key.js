import { db } from "./_shared/db.js";
import { requireAuth } from "./_shared/auth.js";
import { hashKey, newKey } from "./_shared/agent-auth.js";

// Settings → Data → "AI agent access": make, replace or turn off the agent's
// key. Needs the Dashboard login; the agent's own key can't do this.
export default async (req) => {
  if (!(await requireAuth(req))) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    if (req.method === "GET") {
      const [row] = await db.sql`SELECT created_at, last_used_at FROM agent_key WHERE id = 1`;
      return Response.json({ on: !!row, createdAt: row?.created_at || null, lastUsedAt: row?.last_used_at || null });
    }
    if (req.method === "POST") {
      const key = newKey();
      await db.sql`
        INSERT INTO agent_key (id, key_hash, created_at, last_used_at) VALUES (1, ${hashKey(key)}, NOW(), NULL)
        ON CONFLICT (id) DO UPDATE SET key_hash = EXCLUDED.key_hash, created_at = NOW(), last_used_at = NULL`;
      return Response.json({ key }); // the only time it is ever shown
    }
    if (req.method === "DELETE") {
      await db.sql`DELETE FROM agent_key WHERE id = 1`;
      return Response.json({ on: false });
    }
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  } catch (err) {
    console.error("agent-key function error:", err);
    return Response.json({ error: "Something went wrong." }, { status: 500 });
  }
};

export const config = { path: "/api/agent-key" };
