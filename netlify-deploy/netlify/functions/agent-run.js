import { requireAuth, verifyToken } from "./_shared/auth.js";
import { runStore, notReady, getSchedule, cleanSchedule, nextRun, startRun } from "./_shared/agent-run.js";

// The "Run agent" button (Attention page) and its run times (Settings → Data).
// GET: how the last run went, the times, the next one. POST: start it now.
// PUT: save the times.
async function status(store, context) {
  const [schedule, last] = await Promise.all([getSchedule(store), store.get("last", { type: "json" })]), why = notReady(context);
  return { ready: !why, why, schedule, last: last || null, next: why ? null : nextRun(schedule, Date.now()) };
}

export default async (req, context) => {
  try {
    // Looking only checks the login's signature and date, so opening the page doesn't wake the database.
    // Starting a run and changing the times need the full check (also signed out after a password change).
    const ok = req.method === "GET" ? !!verifyToken((req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "")) : await requireAuth(req);
    if (!ok) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const store = runStore(context);
    if (req.method === "GET") return Response.json(await status(store, context));
    if (req.method === "PUT") {
      const schedule = cleanSchedule(await req.json().catch(() => null));
      if (!schedule) return Response.json({ error: "Pick 1 to 6 times and at least one day." }, { status: 400 });
      await store.setJSON("schedule", schedule);
      return Response.json(await status(store, context));
    }
    if (req.method === "POST") {
      if (notReady(context)) return Response.json({ error: "The agent can't be started from here yet.", ...(await status(store, context)) }, { status: 409 });
      const r = await startRun(store, "button"), now = await status(store, context);
      if (r.busy) return Response.json({ error: "The agent was started a few minutes ago and is still working.", ...now }, { status: 409 });
      return r.ok ? Response.json(now) : Response.json({ error: r.error, ...now }, { status: 502 });
    }
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  } catch (err) {
    console.error("agent-run function error:", err);
    return Response.json({ error: "Something went wrong." }, { status: 500 });
  }
};

export const config = { path: "/api/agent-run" };
