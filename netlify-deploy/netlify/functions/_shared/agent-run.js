import { getStore } from "@netlify/blobs";

// Starting the email agent in Claude: from the button (agent-run.js) or at the
// times picked in Settings (agent-timer.js). The times and the last run are in
// Netlify Blobs, NOT in the database: the timer looks at them every half hour,
// and doing that in the database would keep it awake (10 credits an hour).
//
// Needs two values in Netlify, both from the agent's task in Claude (API trigger):
//   AGENT_RUN_URL    https://api.anthropic.com/v1/claude_code/routines/trig_…/fire
//   AGENT_RUN_TOKEN  sk-ant-oat01-…   (can only start that one task, reads nothing)
const ZONE = "America/Chicago"; // the shop's clock
const HALF_HOUR = 30 * 60 * 1000;
const BUSY_MS = 10 * 60 * 1000; // no second start while one this recent hasn't reported back
const MAX_TIMES = 6;
export const DEFAULT_SCHEDULE = { on: false, times: ["08:00", "14:30"], days: [0, 1, 2, 3, 4, 5, 6] };

const isLive = context => context?.deploy?.context === "production";
// A site's blobs are shared by all its addresses, so the test address gets its own.
export const runStore = context => getStore({ name: "agent-run-" + (context?.deploy?.context || "dev"), consistency: "strong" });

// Why the agent can't be started from here, or "" when it can.
export function notReady(context) {
  if (!isLive(context)) return "test"; // the agent works on the live app and the real inbox
  const url = process.env.AGENT_RUN_URL || "", token = process.env.AGENT_RUN_TOKEN || "";
  if (!url || !token) return "setup";
  // The key only ever goes to Claude's own address.
  return /^https:\/\/api\.anthropic\.com\/v1\/claude_code\/routines\/[\w-]+\/fire$/.test(url.trim()) ? "" : "address";
}

// The key as Claude gives it, without what a paste can add: spaces, line breaks, quotes, "Bearer".
// "" when it can't be a whole key, e.g. the shortened one Claude keeps showing (sk-ant-oat01-abc...xyz).
function agentKey() {
  const key = (process.env.AGENT_RUN_TOKEN || "").replace(/["'`\s]/g, "").replace(/^Bearer:?/i, "");
  return /^sk-ant-oat01-[\w-]{40,}$/.test(key) ? key : "";
}

export async function getSchedule(store) {
  return { ...DEFAULT_SCHEDULE, ...(await store.get("schedule", { type: "json" })) };
}
// The schedule as it may be saved, or null if it makes no sense.
export function cleanSchedule(s) {
  if (!s || typeof s.on !== "boolean" || !Array.isArray(s.times) || !Array.isArray(s.days)) return null;
  const times = [...new Set(s.times)].sort(), days = [...new Set(s.days)].sort();
  if (times.length > MAX_TIMES || times.some(t => !/^([01]\d|2[0-3]):(00|30)$/.test(t)) || days.some(d => !Number.isInteger(d) || d < 0 || d > 6)) return null;
  if (s.on && (!times.length || !days.length)) return null;
  return { on: s.on, times, days };
}

const clock = new Intl.DateTimeFormat("en-US", { timeZone: ZONE, hourCycle: "h23", weekday: "short", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
// The half hour a moment falls in, on the shop's clock.
function slotOf(ms) {
  const at = Math.floor(ms / HALF_HOUR) * HALF_HOUR, p = Object.fromEntries(clock.formatToParts(at).map(x => [x.type, x.value]));
  return { at, date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}`, day: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday) };
}
const matches = (s, slot) => s.on && s.times.includes(slot.time) && s.days.includes(slot.day);
// The schedule's slot for this moment ("2027-01-04T08:00"), or "".
export function dueSlot(schedule, ms) {
  const slot = slotOf(ms);
  return matches(schedule, slot) ? `${slot.date}T${slot.time}` : "";
}
export function nextRun(schedule, ms) {
  if (!schedule.on) return null;
  for (let i = 1; i <= 8 * 48; i++) {
    const slot = slotOf(ms + i * HALF_HOUR);
    if (matches(schedule, slot)) return slot.at;
  }
  return null;
}

// Starts one run. by: "button" or "schedule".
export async function startRun(store, by) {
  const now = Date.now(), last = await store.get("last", { type: "json" });
  if (last?.startedAt && !last.finishedAt && !last.error && now - last.startedAt < BUSY_MS) return { ok: false, busy: true, last };
  let error = "", url = "";
  const key = agentKey();
  if (!key) error = "The key saved in Netlify isn't a whole Claude key. Make a new one in Claude and copy it with its copy button.";
  else try {
    const res = await fetch(process.env.AGENT_RUN_URL.trim(), {
      method: "POST", signal: AbortSignal.timeout(20000),
      headers: { Authorization: "Bearer " + key, "anthropic-version": "2023-06-01", "Content-Type": "application/json" }, body: "{}",
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) url = /^https:\/\/claude\.ai\/[\w\-./]+$/.test(data.claude_code_session_url || "") ? data.claude_code_session_url : "";
    else {
      console.error("agent start refused:", res.status, data?.error?.type || "");
      error = res.status === 401 || res.status === 403 ? "Claude didn't accept the key. Make a new one in Claude and save it in Netlify."
        : res.status === 404 ? "The agent's task isn't in Claude any more."
        : res.status === 400 ? "The agent's task is paused in Claude. Turn it back on there."
        : res.status === 429 ? "Claude's limit is reached for now. Try again later."
        : "Claude isn't answering right now. Try again in a few minutes.";
    }
  } catch (err) {
    console.error("agent start failed:", err?.name || err);
    error = "No answer from Claude, so it may or may not have started. Look in Claude before you press it again.";
  }
  const run = { startedAt: now, by, ...(error ? { error } : { url }) };
  await store.setJSON("last", run);
  return { ok: !error, error, last: run };
}

// The agent says it's done (agent.js, "run-finished").
export async function finishRun(store, summary) {
  const last = await store.get("last", { type: "json" }), open = last?.startedAt && !last.finishedAt && !last.error;
  await store.setJSON("last", { ...(open ? last : { by: "chat" }), finishedAt: Date.now(), summary });
}
