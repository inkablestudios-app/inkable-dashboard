import { runStore, notReady, getSchedule, dueSlot, startRun } from "./_shared/agent-run.js";

// Every half hour: is this one of the run times picked in Settings? If so, start
// the agent. Netlify only runs it on the live site. It must never touch the
// database (no import of db.js or auth.js here): that is what keeps it nearly free.
export default async (req, context) => {
  if (notReady(context)) return;
  const store = runStore(context), slot = dueSlot(await getSchedule(store), Date.now());
  if (!slot) return;
  // Netlify can call a timer twice: only the first one to write this slot goes on.
  const { modified } = await store.set("slot/" + slot, "1", { onlyIfNew: true });
  if (!modified) return;
  const r = await startRun(store, "schedule");
  console.log("agent run", slot, r.ok ? "started" : r.busy ? "skipped: one is still working" : "not started: " + r.error);
  const { blobs } = await store.list({ prefix: "slot/" });
  await Promise.all(blobs.filter(b => b.key !== "slot/" + slot).map(b => store.delete(b.key)));
};

export const config = { schedule: "*/30 * * * *" };
