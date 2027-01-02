import crypto from "node:crypto";
import { db } from "./_shared/db.js";
import { isAgent } from "./_shared/agent-auth.js";
import { catalog, buildEstimate, numbersFrom, costEntries } from "./_shared/agent-estimate.js";
import * as P from "./_shared/pricing-core.js";
import { jobDepositPct, depositAmount, nextPayment, paidSoFar, settledSoFar, depositWaived, withWaiver, withCharges, baseTotalOf } from "./_shared/pay.js";
import { runStore, finishRun } from "./_shared/agent-run.js";

// The AI agent's door into the app: no browser needed. See AGENT_API.md.
// It can price a job, save a new estimate, look jobs up, add a note, and move
// a job to "Awaiting Artwork" once its deposit is in, and tell or ask the owner
// something in the Dashboard's notifications (and read the answer). It can't set a price,
// change or delete a job, record money, touch Settings or contact a client.

const reply = (data, status = 200) => Response.json(data, { status });
const clean = (v, max) => (typeof v === "string" || typeof v === "number") ? String(v).trim().slice(0, max) : "";
const shortHash = s => crypto.createHash("sha256").update(s).digest("hex").slice(0, 24);
const parse = s => { try { return typeof s === "string" ? JSON.parse(s) : (s || {}); } catch { return {}; } };
const shopDate = () => new Date().toLocaleDateString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric", year: "numeric" });
const linkFor = (req, token) => token ? new URL(req.url).origin + "/proof.html?token=" + token : null;

async function getSettings() {
  const [row] = await db.sql`SELECT data FROM pricing_settings WHERE id = 1`;
  return row?.data || {};
}
const priceOut = b => ({
  total: b.summary.total, deposit: depositAmount(b.summary, (b.summary.paySchedule || [])[0] ?? b.summary.depositPct), depositPct: (b.summary.paySchedule || [])[0] ?? b.summary.depositPct,
  breakdown: { items: b.summary.lineItems, setup: b.summary.setupTotal, design: b.summary.designTotal, install: b.summary.totalInstall, rush: b.summary.rushTotal,
    discount: b.summary.disc, minimumChargeAdjustment: b.summary.minChargeAdj, tax: b.summary.tax, cardFee: b.summary.processingFee },
  internal: { yourCost: b.cost, marginPct: b.marginPct, note: "For Nick only. Never put this in an email to the client." },
  warnings: b.warnings, assumptions: b.assumptions,
});

// The client's contact details: from their profile, else from the request.
async function findClient(c) {
  const missing = [], ask = (field, message, who = "client") => missing.push({ who, field: "client." + field, message });
  const src = c && typeof c === "object" ? c : {};
  const given = { name: clean(src.name, 120), contact: clean(src.contact, 80), email: clean(src.email, 200).toLowerCase(), phone: clean(src.phone, 40),
    addr: clean(src.addr, 200), city: clean(src.city, 80), state: clean(src.state, 40), zip: clean(src.zip, 12) };
  if (!/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(given.email)) { ask("email", "The client's email address."); return { missing, given }; }
  const rows = await db.sql`SELECT * FROM clients WHERE LOWER(TRIM(email)) = ${given.email}`;
  if (rows.length > 1) ask("email", `${rows.length} clients in the app share ${given.email}. Nick has to pick one.`, "owner");
  const found = rows.length === 1 ? rows[0] : null;
  const names = { name: "name", phone: "phone number", addr: "street address", city: "city" };
  for (const k of Object.keys(names)) if (!given[k] && !String(found?.[k] || "").trim()) ask(k, `The client's ${names[k]}.`);
  return { missing, given, found };
}

async function saveClient({ given, found }) {
  if (found) {
    // Only fills blanks: an email never overwrites what's on file.
    await db.sql`
      UPDATE clients SET phone = CASE WHEN COALESCE(phone, '') = '' THEN ${given.phone} ELSE phone END,
        addr = CASE WHEN COALESCE(addr, '') = '' THEN ${given.addr} ELSE addr END, city = CASE WHEN COALESCE(city, '') = '' THEN ${given.city} ELSE city END,
        state = CASE WHEN COALESCE(state, '') = '' THEN ${given.state} ELSE state END, zip = CASE WHEN COALESCE(zip, '') = '' THEN ${given.zip} ELSE zip END,
        updated_at = NOW()
      WHERE id = ${found.id}`;
    return { id: found.id, name: found.name, isNew: false };
  }
  const id = "cl_ai_" + shortHash(given.email);
  await db.sql`
    INSERT INTO clients (id, name, phone, email, addr, city, state, zip, notes, log, prefs, updated_at)
    VALUES (${id}, ${given.name}, ${given.phone}, ${given.email}, ${given.addr}, ${given.city}, ${given.state}, ${given.zip}, '', '[]'::jsonb,
            ${JSON.stringify(given.contact ? { contact: given.contact } : {})}::jsonb, NOW())
    ON CONFLICT (id) DO NOTHING`;
  return { id, name: given.name, isNew: true };
}

async function createEstimate(req, body) {
  const requestId = clean(body.requestId, 300);
  if (requestId.length < 6) return reply({ error: "requestId is required: use the email's message id, so a retry can't make a second estimate." }, 400);
  const id = "proj_ai_" + shortHash(requestId);
  const settings = await getSettings();
  let [job] = await db.sql`SELECT id, est_no, client_id, state FROM projects WHERE id = ${id}`;
  const already = !!job;
  let b = null, client = null;
  if (!job) {
    const who = await findClient(body.client);
    b = buildEstimate(settings, body.job, who.found?.prefs);
    const missing = [...who.missing, ...b.missing];
    if (missing.length) return reply({ status: "needs_info", saved: false, missing, warnings: b.warnings }, 422);
    client = await saveClient(who);
    const desc = clean(body.job.description, 200);
    const deadline = clean(body.job.deadline, 200), extra = clean(body.internalNote, 2000);
    const day = /^\d{4}-\d{2}-\d{2}$/.test(deadline) && !isNaN(new Date(deadline + "T12:00:00Z")) ? deadline : ""; // a real date also goes on the calendar
    const notes = [`[AI agent, ${shopDate()}] Made this estimate. Not sent to the client.`, ...b.assumptions.map(a => "CHECK (assumed): " + a), deadline && "Client's deadline: " + deadline, ...b.warnings, extra].filter(Boolean).join("\n");
    // Take the next number; if someone takes it in between, try the one after.
    for (let i = 0; i < 5 && !job; i++) {
      const nums = numbersFrom(settings, await db.sql`SELECT est_no, project_num FROM projects`);
      const state = { form: { jobName: client.name, ...nums, clientId: client.id, billingName: client.name, notes: b.notes, terms: b.terms, jobDesc: desc,
        pricerData: b.pricerData, estimateSummary: b.summary } };
      // One statement: the job, its details and its client link are saved together or not at all.
      [job] = await db.sql`
        WITH p AS (
          INSERT INTO projects (id, name, est_no, project_num, client_id, saved_at, doc_type, state, exported_pdfs, updated_at)
          SELECT ${id}, ${client.name}, ${nums.estNo}, ${nums.projectNum}, ${client.id}, ${shopDate()}, 'estimate', ${JSON.stringify(state)}::jsonb, '{}'::jsonb, NOW()
          WHERE NOT EXISTS (SELECT 1 FROM projects WHERE est_no = ${nums.estNo})
          ON CONFLICT (id) DO NOTHING
          RETURNING id, est_no, client_id, state
        ), m AS (
          INSERT INTO job_meta (project_id, status, tags, notes, deadline, payments, expenses, updated_at)
          SELECT p.id, 'send', ${JSON.stringify(b.rush ? ["rush"] : [])}::jsonb, ${notes}, ${day}, '[]'::jsonb, ${JSON.stringify(costEntries(b.costs, shopDate(), id))}::jsonb, NOW() FROM p
        ), l AS (
          INSERT INTO proof_shares (token, project_id) SELECT ${crypto.randomBytes(24).toString("base64url")}, p.id FROM p
        )
        SELECT * FROM p`;
      if (!job) [job] = await db.sql`SELECT id, est_no, client_id, state FROM projects WHERE id = ${id}`;
    }
    if (!job) return reply({ error: "Couldn't get a free estimate number. Try again." }, 503);
  }
  const [share] = await db.sql`SELECT token FROM proof_shares WHERE project_id = ${id}`;
  const summary = parse(job.state)?.form?.estimateSummary || {};
  return reply({ status: "created", saved: true, alreadyExisted: already, estNo: job.est_no, clientLink: linkFor(req, share?.token),
    ...(b ? { clientIsNew: client.isNew, ...priceOut(b) } : { total: summary.total }) }, already ? 200 : 201);
}

async function jobRows(where, value) {
  const email = where === "email" ? value : null, est = where === "estNo" ? value : null, client = where === "client" ? value : null;
  return db.sql`
    SELECT p.id, p.est_no, p.saved_at, p.state, c.name AS client_name, c.email AS client_email, jm.status, jm.tags, jm.payments, jm.charges,
      jm.notes, jm.install_date, jm.proof_link, jm.estimate_visual_link, jm.is_excluded,
      ps.token, ps.response, ps.response_note, ps.first_viewed_at, ps.estimate_accepted_at, ps.estimate_accepted_total
    FROM projects p LEFT JOIN clients c ON c.id = p.client_id LEFT JOIN job_meta jm ON jm.project_id = p.id LEFT JOIN proof_shares ps ON ps.project_id = p.id
    WHERE (COALESCE(jm.is_excluded, FALSE) = FALSE OR ${where}::text = 'client')
      AND (CASE WHEN ${where}::text = 'client' THEN p.client_id = ${client}::text WHEN ${where}::text = 'email' THEN LOWER(TRIM(c.email)) = ${email}::text WHEN ${where}::text = 'estNo' THEN LOWER(p.est_no) = ${est}::text
           ELSE COALESCE(jm.status, 'send') NOT IN ('done', 'cancelled') END)
    ORDER BY p.updated_at DESC LIMIT 200`;
}
// Same as the Dashboard: a refund they don't owe again isn't owed, and a cancelled job owes nothing.
const owedOn = (r, total) => r.status === "cancelled" ? 0 : Math.max(0, Math.round((total - settledSoFar(r.payments)) * 100) / 100);
function jobOut(req, settings, r) {
  const form = parse(r.state)?.form || {}, waived = depositWaived(r.tags), s = withWaiver(withCharges(form.estimateSummary || null, r.charges), r.tags), total = Number(s?.total) || null;
  const paid = Math.round(paidSoFar(r.payments) * 100) / 100, settled = Math.round(settledSoFar(r.payments) * 100) / 100; // settled: refunds not owed again count too
  const stage = s ? (s.paySchedule?.length > 1 ? Number(s.paySchedule[0]) : jobDepositPct(s, settings)) : null;
  const accepted = !!(r.estimate_accepted_at && total && Math.abs(Number(r.estimate_accepted_total) - baseTotalOf(s)) < 0.005);
  return { estNo: r.est_no, client: r.client_name || form.billingName || "", clientEmail: r.client_email || "", description: form.jobDesc || "", date: r.saved_at,
    status: r.status || "send", tags: (r.tags || []).filter(t => t !== "nodeposit"), total, paid, balance: total ? owedOn(r, total) : null,
    accepted, depositWaived: waived, depositReceived: waived || !!total && (stage > 0 ? settled >= depositAmount(s, stage) - 0.005 : accepted),
    extraRevisions: { count: s?.extraCount || 0, amount: s?.extraTotal || 0 }, // already in total and balance
    nextPayment: s && r.status !== "cancelled" ? nextPayment(s, settings, settled)?.amount ?? null : null,
    clientOpenedLink: !!r.first_viewed_at, proofAnswer: r.response || null, proofNote: r.response_note || "", clientLink: linkFor(req, r.token) };
}

// ── A client's page (the Clients tab): who they are and every job, with sizes, materials and proofs ──
const COMMITTED = ["approved", "prod", "done"]; // same rule as isJobCommitted in index.html
const CANCEL_LINE = /^\[Cancelled, [A-Z][a-z]{2} \d{1,2}, \d{4}\] Reason: (.*)$/; // written by the Dashboard when a job is cancelled
const cent = n => Math.round(n * 100) / 100;

function itemOut(l, price) {
  const text = v => String(v ?? "").trim(), num = v => Math.round((parseFloat(v) || 0) * 1000) / 1000;
  const hours = (h, m) => Math.round(((parseFloat(h) || 0) + (parseFloat(m) || 0) / 60) * 100) / 100;
  // Feet when both sides were typed in feet, else inches.
  const size = (w, wFt, h, hFt) => { const ft = !!wFt && !!hFt, k = f => !ft && f ? 12 : 1; return { width: num((parseFloat(w) || 0) * k(wFt)), height: num((parseFloat(h) || 0) * k(hFt)), unit: ft ? "ft" : "in" }; };
  const out = { description: text(l.desc), qty: P.lineQty(l.qty), price: Number.isFinite(price) ? cent(price) : null };
  if (text(l.vehicleInfo)) out.vehicle = text(l.vehicleInfo);
  if (l.pricingMode === "flat") out.type = "flat"; // a set price: no size or material in the app
  else {
    const printed = l.printed !== undefined ? !!l.printed : l.vinyl !== "Oracal 651 Intermediate Cal" && l.vinyl !== "Fellers Black Label Banner";
    Object.assign(out, { type: "made", ...size(l.w, l.wFt, l.h, l.hFt), production: printed ? "print" : "cut", material: text(l.vinyl) });
    if (l.lam && l.lam !== "No Laminate") out.laminate = l.lam;
    if (l.sub && l.sub !== "None") {
      out.substrate = l.sub;
      if (text(l.subThickness)) out.substrateThickness = text(l.subThickness);
      if (l.subSameSize === false) out.substrateSize = size(l.subW, l.subWFt, l.subH, l.subHFt);
    }
    if (l.doubleSided) out.doubleSided = true;
    if (l.custMat) out.customerMaterial = true;
  }
  if (l.designChk) out.design = { hours: hours(l.designHrs, l.designMins), level: l.designLevel || "standard" };
  if (l.installChk) out.install = l.installMode === "flat" ? { flat: true } : { hours: hours(l.installHrs, l.installMins), level: l.installLevel || "standard" };
  return out;
}
// The total as the Dashboard shows it: the saved one, or worked out again for older jobs.
function totalOf(settings, r, form) {
  const frozen = parseFloat(form.estimateSummary?.total);
  const extra = t => t > 0 ? withCharges({ total: t }, r.charges).total : t;
  if (frozen > 0 || !form.pricerData) return frozen > 0 ? extra(frozen) : null;
  try { return extra(P.withSettings(settings, () => P.gatherPricerPDFDataFromSaved({ state: { form }, savedAt: r.saved_at }).total)); } catch { return null; }
}
function historyOut(req, settings, r) {
  const form = parse(r.state)?.form || {}, base = jobOut(req, settings, r), lines = parse(form.pricerData).lines || [];
  const total = totalOf(settings, r, form), frozen = form.estimateSummary?.lineItems || [];
  const reason = String(r.notes || "").split("\n").map(l => CANCEL_LINE.exec(l)?.[1]).filter(Boolean).pop();
  const ordered = base.status !== "cancelled" && (base.paid > 0.005 || COMMITTED.includes(base.status) || base.accepted || base.depositWaived);
  const { client, clientEmail, ...job } = base;
  return { ...job, total, balance: total ? owedOn(r, total) : null, ordered, excluded: !!r.is_excluded,
    items: lines.map((l, i) => itemOut(l, frozen.length === lines.length ? parseFloat(frozen[i]?.matTotal) : NaN)),
    estimateNotes: form.notes || "", installDate: r.install_date || "", proofLink: r.proof_link || "", estimateVisualLink: r.estimate_visual_link || "",
    internal: { notes: r.notes || "", ...(base.status === "cancelled" ? { cancelReason: reason || "" } : {}) } };
}
async function clientHistory(req, settings, asked) {
  const byEmail = asked.includes("@");
  const found = byEmail
    ? await db.sql`SELECT * FROM clients WHERE LOWER(TRIM(email)) = ${asked} ORDER BY name LIMIT 20`
    : await db.sql`SELECT * FROM clients WHERE POSITION(${asked}::text IN LOWER(name)) > 0 OR POSITION(${asked}::text IN LOWER(COALESCE(prefs->>'contact', ''))) > 0 ORDER BY name LIMIT 20`;
  const matchedBy = byEmail ? "email" : "name";
  if (found.length !== 1) return { matchedBy, client: null, matches: found.map(c => ({ name: c.name, email: c.email || "", city: c.city || "" })) };
  const c = found[0], prefs = c.prefs || {}, day = v => new Date(v).getTime() || 0;
  const jobs = (await jobRows("client", c.id)).sort((a, b) => day(b.saved_at) - day(a.saved_at)).map(r => historyOut(req, settings, r));
  return { matchedBy, client: {
    name: c.name, contact: prefs.contact || "", email: c.email || "", phone: c.phone || "", addr: c.addr || "", city: c.city || "", state: c.state || "", zip: c.zip || "",
    hasOrderedBefore: jobs.some(j => j.ordered), jobCount: jobs.length, paidToDate: cent(jobs.reduce((s, j) => s + j.paid, 0)),
    owedNow: cent(jobs.reduce((s, j) => s + (j.ordered && !j.excluded ? j.balance || 0 : 0), 0)),
    settings: { taxExempt: !!prefs.taxExempt, discountPct: Number(prefs.discountPct) || 0, depositPct: prefs.depositPct != null && prefs.depositPct !== "" ? Number(prefs.depositPct) : null },
    internal: { notes: c.notes || "", callsAndEmails: (Array.isArray(c.log) ? c.log : []).slice(0, 50).map(e => ({ date: e.date || "", type: e.type || "", note: e.note || "" })) },
    jobs } };
}

// ── Notifications: what the agent tells or asks Nick ──
const REPLY_MYSELF = "I'll reply myself"; // the Dashboard's button saves exactly this (index.html)
const noteOut = n => ({ id: n.id, kind: n.kind, estNo: n.est_no || null, client: n.client, text: n.body, options: n.options || [], link: n.link, emailId: n.email_id || null,
  createdAt: n.created_at, answer: n.answer || null, ownerReplies: n.answer === REPLY_MYSELF, answeredAt: n.answered_at || null });
async function noteRows(which) {
  return db.sql`
    SELECT n.*, p.est_no FROM notifications n LEFT JOIN projects p ON p.id = n.project_id LEFT JOIN notif_state s ON s.key = 'ag|' || n.id
    WHERE n.closed_at IS NULL AND n.kind <> 'news'
      AND (CASE WHEN ${which}::text = 'answered' THEN n.answer IS NOT NULL AND n.agent_seen_at IS NULL
           ELSE n.answer IS NULL AND COALESCE(s.done_at, 0) = 0 END)
    ORDER BY n.created_at LIMIT 200`;
}
async function notify(body) {
  const requestId = clean(body.requestId, 300);
  if (requestId.length < 6) return reply({ error: "requestId is required: the email's message id plus what it's about, so a retry can't ask twice." }, 400);
  const kind = clean(body.kind, 20), said = clean(body.text, 600);
  // Nick wants only what the client asks for, without "What should I tell them?" after it.
  const text = said.replace(/(^|[.!?]\s+)(so,?\s+)?(what|how) (should|do|can) (i|we) (tell|say|answer|reply|respond)\b[^.!?]*\?\s*$/i, "$1").trim() || said;
  if (!["question", "todo", "news"].includes(kind)) return reply({ error: "kind must be question, todo or news." }, 400);
  if (!text) return reply({ error: "text is required." }, 400);
  if (body.options !== undefined && !Array.isArray(body.options)) return reply({ error: "options must be a list of short answers." }, 400);
  const options = kind === "question" ? [...new Set((body.options || []).map(o => clean(o, 40)).filter(Boolean))].slice(0, 4) : [];
  const link = clean(body.link, 500);
  if (link && !/^https:\/\/mail\.google\.com\/[^\s"'<>]*$/.test(link)) return reply({ error: "link can only be a Gmail address (https://mail.google.com/…)." }, 400);
  let projectId = null;
  const estNo = clean(body.estNo, 40).toLowerCase();
  if (estNo) {
    const [p] = await db.sql`SELECT id FROM projects WHERE LOWER(est_no) = ${estNo}`;
    if (!p) return reply({ error: "No job with that estimate number. Leave estNo out if it isn't a job yet." }, 404);
    projectId = p.id;
  }
  // Everything with the same emailId is one notification for Nick.
  const id = shortHash("note:" + requestId), emailId = clean(body.emailId, 200);
  const made = await db.sql`
    INSERT INTO notifications (id, project_id, kind, client, body, options, link, email_id)
    SELECT ${id}, ${projectId}, ${kind}, ${clean(body.client, 120)}, ${text}, ${JSON.stringify(options)}::jsonb, ${link}, ${emailId}
    WHERE (SELECT COUNT(*) FROM notifications n LEFT JOIN notif_state s ON s.key = 'ag|' || n.id
           WHERE n.closed_at IS NULL AND n.kind <> 'news' AND n.answer IS NULL AND COALESCE(s.done_at, 0) = 0) < 100
    ON CONFLICT (id) DO NOTHING RETURNING id`;
  // Asked before the client had an estimate: sending it again with estNo moves it into the project.
  if (!made.length && projectId) await db.sql`UPDATE notifications SET project_id = ${projectId} WHERE id = ${id} AND project_id IS NULL`;
  const [n] = await db.sql`SELECT n.*, p.est_no FROM notifications n LEFT JOIN projects p ON p.id = n.project_id WHERE n.id = ${id}`;
  if (!n) return reply({ error: "Nick already has 100 open notifications. Stop and tell Nick another way." }, 429);
  return reply({ status: "notified", alreadyExisted: !made.length, ...noteOut(n) }, made.length ? 201 : 200);
}

export default async (req, context) => {
  try {
    if (!(await isAgent(req))) return reply({ error: "Unauthorized" }, 401);
    if (req.method === "GET") {
      const q = new URL(req.url).searchParams, settings = await getSettings();
      const email = clean(q.get("email"), 200).toLowerCase(), est = clean(q.get("estNo"), 40).toLowerCase();
      if (email || est || q.get("jobs") === "open") {
        const rows = await jobRows(email ? "email" : est ? "estNo" : "open", email || est);
        return reply({ jobs: rows.map(r => jobOut(req, settings, r)) });
      }
      if (q.has("client")) {
        const asked = clean(q.get("client"), 200).toLowerCase();
        if (asked.length < 3) return reply({ error: "client is an email address, or at least 3 letters of the name." }, 400);
        return reply(await clientHistory(req, settings, asked));
      }
      const notes = q.get("notifications");
      if (notes === "answered" || notes === "open") return reply({ notifications: (await noteRows(notes)).map(noteOut) });
      return reply({ catalog: catalog(settings) });
    }
    if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);
    const raw = await req.text();
    if (raw.length > 200000) return reply({ error: "Request too large." }, 413);
    let body; try { body = JSON.parse(raw); } catch { body = null; }
    if (!body || typeof body !== "object") return reply({ error: "Send JSON." }, 400);

    if (body.action === "price") {
      const email = clean(body.client?.email, 200).toLowerCase();
      const rows = email ? await db.sql`SELECT prefs FROM clients WHERE LOWER(TRIM(email)) = ${email}` : [];
      const b = buildEstimate(await getSettings(), body.job, rows.length === 1 ? rows[0].prefs : null);
      return b.missing.length ? reply({ status: "needs_info", saved: false, missing: b.missing, warnings: b.warnings }, 422)
        : reply({ status: "priced", saved: false, ...priceOut(b) });
    }
    if (body.action === "create-estimate") return await createEstimate(req, body);

    if (body.action === "run-finished") {
      await finishRun(runStore(context), clean(body.summary, 200));
      return reply({ status: "finished" });
    }
    if (body.action === "notify") return await notify(body);
    if (body.action === "answers-read" || body.action === "close-notification") {
      const ids = (Array.isArray(body.ids) ? body.ids : [body.id]).map(x => clean(x, 60)).filter(Boolean).slice(0, 200);
      if (!ids.length) return reply({ error: "ids is required." }, 400);
      const list = JSON.stringify(ids);
      const rows = body.action === "answers-read"
        ? await db.sql`UPDATE notifications SET agent_seen_at = NOW() WHERE jsonb_exists(${list}::jsonb, id) AND answer IS NOT NULL RETURNING id`
        : await db.sql`UPDATE notifications SET closed_at = NOW() WHERE jsonb_exists(${list}::jsonb, id) AND answer IS NULL RETURNING id`;
      return reply({ status: body.action === "answers-read" ? "read" : "closed", ids: rows.map(r => r.id) });
    }

    if (body.action === "add-note" || body.action === "awaiting-artwork") {
      const [r] = await jobRows("estNo", clean(body.estNo, 40).toLowerCase());
      if (!r) return reply({ error: "No job with that estimate number." }, 404);
      if (body.action === "add-note") {
        const note = clean(body.note, 2000);
        if (!note) return reply({ error: "note is required." }, 400);
        const text = `[AI agent, ${shopDate()}] ${note}`;
        await db.sql`
          INSERT INTO job_meta (project_id, notes, updated_at) VALUES (${r.id}, ${text}, NOW())
          ON CONFLICT (project_id) DO UPDATE SET updated_at = NOW(),
            notes = CASE WHEN COALESCE(job_meta.notes, '') = '' THEN EXCLUDED.notes ELSE job_meta.notes || E'\n' || EXCLUDED.notes END`;
        return reply({ status: "noted", estNo: r.est_no });
      }
      if (r.status === "art") return reply({ status: "art", estNo: r.est_no });
      if ((r.status || "send") !== "send") return reply({ error: `This job is already at "${r.status}". Only Nick can change it.` }, 409);
      if (!jobOut(req, await getSettings(), r).depositReceived) return reply({ error: "The deposit isn't in yet, so the status can't move." }, 409);
      const now = Date.now();
      const done = await db.sql`
        INSERT INTO job_meta (project_id, status, status_at, updated_at) VALUES (${r.id}, 'art', ${now}, NOW())
        ON CONFLICT (project_id) DO UPDATE SET status = 'art', status_at = ${now}, updated_at = NOW()
        WHERE COALESCE(job_meta.status, 'send') = 'send'
        RETURNING project_id`;
      return done.length ? reply({ status: "art", estNo: r.est_no }) : reply({ error: "The status changed meanwhile. Look the job up again." }, 409);
    }
    return reply({ error: "Unknown action. Use price, create-estimate, add-note, awaiting-artwork, notify, answers-read, close-notification or run-finished." }, 400);
  } catch (err) {
    console.error("agent function error:", err);
    return reply({ error: "Something went wrong in the app. Nothing was sent to anyone; it's safe to try again with the same requestId." }, 500);
  }
};

export const config = { path: "/api/agent" };
