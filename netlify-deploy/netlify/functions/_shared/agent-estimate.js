// Turns the job details an AI agent sends into the same saved estimate the
// pricer makes. The agent describes the job; every price comes from Settings.
import * as P from "./pricing-core.js";

const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const str = (v, max) => (typeof v === "string" || typeof v === "number") ? String(v).trim().slice(0, max) : "";
const isObj = v => !!v && typeof v === "object" && !Array.isArray(v);
const LEVELS = ["basic", "standard", "advanced"];
// What Nick lets the agent assume when the email doesn't say (Dec 22). Each one used is listed for Nick to check.
const DEFAULT_LEVEL = "standard", DEFAULT_DESIGN_MINUTES = 60;
const JOB_KEYS = ["description", "items", "designNeeded", "installNeeded", "rush", "deadline"];
const MADE_KEYS = ["type", "description", "production", "material", "laminate", "substrate", "width", "height", "unit", "qty",
  "doubleSided", "vehicle", "vehicleJob", "designMinutes", "designLevel", "install", "installLevel"];
const SAVED_KEYS = ["type", "name", "description", "qty", "designMinutes", "designLevel"];

// What the agent can choose from. No costs or rates: it doesn't need them.
export function catalog(settings) {
  return P.withSettings(settings, () => ({
    materials: Object.keys(P.getVinyl()), laminates: Object.keys(P.getLaminate()), substrates: Object.keys(P.getSubstrate()),
    savedItems: (P.setting("hardwareList") || []).map(h => h.name),
    levels: LEVELS, rushAvailable: Number(P.setting("rushPct")) > 0,
  }));
}

// The pricer's own install-time suggestion (rounded up to 15 minutes).
function installMinutes(sqft, qty, level, rates) {
  const hrs = sqft / (rates.installLevels[level].sqftPerHr || 100) + qty * Math.max(0, Number(P.setting("installPerPieceMins")) || 0) / 60;
  return Math.max(Math.max(15, Math.ceil((Number(P.setting("installMinMins")) || 15) / 15) * 15), Math.ceil(hrs * 60 / 15 - 1e-9) * 15);
}

// → { missing: [...] } (nothing can be priced yet) or { pricerData, summary, costs, ... }
// missing entries say who can answer: "client", "owner" (Nick) or "agent" (fix the request).
// assumptions: the defaults that were used, in words for Nick. Never shown to the client.
export function buildEstimate(settings, job, prefs, now = new Date()) {
  return P.withSettings(settings, () => build(job, prefs || {}, now));
}

function build(job, prefs, now) {
  const missing = [], warnings = [], assumptions = [];
  const need = (who, field, message) => missing.push({ who, field, message });
  if (!isObj(job)) { need("agent", "job", "Send the job details in \"job\"."); return { missing, warnings, assumptions }; }
  const unknown = (o, keys, at) => Object.keys(o).filter(k => !keys.includes(k)).forEach(k =>
    need("agent", at + k, `"${k}" isn't something the agent can set.` + (/price|cost|discount|total|deposit|rate/i.test(k) ? " Prices come only from the app's Settings." : "")));
  unknown(job, JOB_KEYS, "job.");
  for (const [k, text] of [["designNeeded", "Design wasn't mentioned: priced with artwork ready, no design time."], ["installNeeded", "Installation wasn't mentioned: priced as pickup, no install."]]) {
    if (job[k] == null) assumptions.push(text);
    else if (typeof job[k] !== "boolean") need("agent", "job." + k, `${k} is true or false. Leave it out if the client didn't say.`);
  }
  if (has(job, "rush") && typeof job.rush !== "boolean") need("agent", "job.rush", "rush is true or false.");
  const rates = P.getRates();
  if (job.rush === true && !(rates.rushPct > 0)) need("owner", "job.rush", "This is a rush job, but no rush fee is set in Settings → Shop.");

  const lists = { material: P.getVinyl(), laminate: P.getLaminate(), substrate: P.getSubstrate() };
  const pick = (kind, value, at) => {
    const v = str(value, 200), name = Object.keys(lists[kind]).find(n => n.toLowerCase() === v.toLowerCase());
    if (!name) need("agent", at + kind, v ? `"${v}" isn't in the app's ${kind} list. Use a name from the list, or ask Nick.` : `Which ${kind}?`);
    return name || "";
  };
  const items = Array.isArray(job.items) ? job.items : [];
  if (!items.length || items.length > 50) need(items.length ? "agent" : "client", "job.items", items.length ? "At most 50 items per estimate." : "What do they need made?");
  const lines = [];
  let installSeen = false;
  // Design time on an item: what was sent, or the standard hour on one item when none was sent.
  const objs = items.slice(0, 50).filter(isObj);
  const designItem = job.designNeeded === true && !objs.some(it => has(it, "designMinutes"))
    ? objs.find(it => has(it, "designLevel")) || objs.find(it => it.type === "made") || objs[0] : null;
  const design = (it, at, nice) => {
    const assumed = it === designItem;
    if (!assumed && !has(it, "designMinutes")) {
      if (has(it, "designLevel")) need("agent", at + "designLevel", `${nice}: has a design level but no design time.`);
      return {};
    }
    const m = assumed ? DEFAULT_DESIGN_MINUTES : Number(it.designMinutes), level = has(it, "designLevel") ? it.designLevel : DEFAULT_LEVEL;
    if (job.designNeeded !== true) need("agent", at + "designMinutes", `${nice}: has design time, but designNeeded isn't true.`);
    // The pricer keeps time in 15-minute steps; anything else would change price when Nick opens the job.
    if (!(Number.isInteger(m) && m > 0 && m <= 6000 && m % 15 === 0)) need("agent", at + "designMinutes", `${nice}: design time in minutes, in steps of 15.`);
    if (!LEVELS.includes(level)) need("agent", at + "designLevel", `${nice}: design level is basic, standard or advanced.`);
    if (assumed) assumptions.push(`${nice}: design time set to 1 hour, ${level} level, for the whole job.`);
    else if (!has(it, "designLevel")) assumptions.push(`${nice}: design level set to Standard.`);
    return { designChk: true, designLevel: level, designHrs: String(Math.floor(m / 60)), designMins: String(m % 60) };
  };
  items.slice(0, 50).forEach((it, i) => {
    const at = `job.items[${i}].`, nice = `Item ${i + 1}`;
    if (!isObj(it)) return need("agent", `job.items[${i}]`, `${nice} must be an object.`);
    const saved = it.type === "saved";
    if (!saved && it.type !== "made") return need("agent", at + "type", `${nice}: type is "made" (sign, banner, vinyl...) or "saved" (from the app's saved list).`);
    unknown(it, saved ? SAVED_KEYS : MADE_KEYS, at);
    const qty = Number(it.qty);
    if (!(Number.isInteger(qty) && qty >= 1 && qty <= 100000)) need("client", at + "qty", `${nice}: how many?`);
    if (saved) {
      const v = str(it.name, 200), h = (P.setting("hardwareList") || []).find(x => x.name.toLowerCase() === v.toLowerCase());
      if (!h) return need("owner", at + "name", `"${v}" has no saved price in the app (Settings → Shop → Saved hardware & extras).`);
      // Made by another shop: priced from Nick's saved cost with his % and minimum.
      if (h.vendor && !(h.cost > 0)) return need("owner", at + "name", `"${h.name}" has no cost saved yet in the app (Settings → Shop → Saved hardware & extras).`);
      if (h.vendor) return lines.push(line({ desc: str(it.description, 200) || h.name, pricingMode: "flat", flatSubMode: "vendor", vendorCost: String(h.cost), vendorEach: true, qty: String(qty), printed: false, ...design(it, at, nice) }, rates));
      return lines.push(line({ desc: str(it.description, 200) || h.name, pricingMode: "flat", flatSubMode: "unit", unitPrice: String(h.price), unitCost: String(h.cost || 0), qty: String(qty), printed: false, ...design(it, at, nice) }, rates));
    }
    const desc = str(it.description, 200);
    if (!desc) need("agent", at + "description", `${nice}: a short description for the estimate.`);
    if (!["print", "cut"].includes(it.production)) need("agent", at + "production", `${nice}: production is "print" or "cut".`);
    const vinyl = pick("material", it.material, at), lam = has(it, "laminate") ? pick("laminate", it.laminate, at) : "No Laminate";
    const sub = has(it, "substrate") ? pick("substrate", it.substrate, at) : "None";
    if (it.production === "print" && lam === "No Laminate") warnings.push(`${nice}: priced without laminate.`);
    if (!["in", "ft"].includes(it.unit)) need("agent", at + "unit", `${nice}: unit is "in" or "ft".`);
    const w = Number(it.width), h = Number(it.height), ft = it.unit === "ft";
    for (const [k, v] of [["width", w], ["height", h]]) if (!(typeof it[k] === "number" && v > 0 && v <= (ft ? 1000 : 12000))) need("client", at + k, `${nice}: what ${k}?`);
    const vehicle = str(it.vehicle, 120);
    if (it.vehicleJob === true && !vehicle) need("client", at + "vehicle", `${nice}: which vehicle (year, make, model)?`);
    for (const k of ["doubleSided", "vehicleJob", "install"]) if (has(it, k) && typeof it[k] !== "boolean") need("agent", at + k, `${nice}: ${k} is true or false.`);
    const extra = design(it, at, nice);
    if (job.installNeeded == null && has(it, "installLevel")) need("agent", "job.installNeeded", `${nice}: has an install level, but installNeeded isn't set.`);
    if (job.installNeeded === true && it.install !== false) {
      installSeen = true;
      const level = has(it, "installLevel") ? it.installLevel : DEFAULT_LEVEL;
      if (!LEVELS.includes(level)) need("agent", at + "installLevel", `${nice}: install level is basic, standard or advanced.`);
      else {
        if (!has(it, "installLevel")) assumptions.push(`${nice}: install level set to Standard.`);
        const k = ft ? 144 : 1, m = installMinutes(w * h * k / 144 * qty, qty, level, rates);
        Object.assign(extra, { installChk: true, installLevel: level, installHrs: String(Math.floor(m / 60)), installMins: String(m % 60) });
      }
    }
    lines.push(line({ desc, vehicleInfo: vehicle, vinyl, lam, sub, w: String(w), h: String(h), wFt: ft, hFt: ft, qty: String(qty),
      printed: it.production === "print", doubleSided: it.doubleSided === true, ...extra }, rates));
  });
  if (job.installNeeded === true && items.length && !installSeen) need("agent", "job.installNeeded", "Installation is needed, but no item has it.");
  if (missing.length) return { missing, warnings, assumptions };

  // Job-level values: the same defaults (and client settings) a new estimate gets in the pricer.
  const setup = Number(P.setting("defaultSetupMins")) || 0, minInstall = Number(P.setting("minChargeInstall"));
  const ownDeposit = prefs.depositPct != null && prefs.depositPct !== "";
  const pd = {
    lines, rush: job.rush === true, trip: false, tripMiles: "", rates: P.rateSnapshot(),
    setupHrs: String(Math.floor(setup / 60)), setupMins: String(setup % 60), hardware: "0", hardwareCost: "0", subs: "0", subsCost: "0",
    discType: prefs.discountPct > 0 ? "pct" : "none", discVal: prefs.discountPct > 0 ? String(prefs.discountPct) : "0",
    taxExempt: !!prefs.taxExempt, minCharge: !!P.setting("minChargeOn"),
    minChargeVal: String(installSeen && minInstall > 0 ? minInstall : P.setting("minChargeDefault")),
    processingFeeOn: !!P.setting("feeBoxDefault"), taxRate: rates.taxRate,
    depositPct: Math.min(100, ownDeposit ? Number(prefs.depositPct) : Number(rates.depositPct)),
    paySchedule: ownDeposit ? [] : (P.parseSchedule(P.setting("paySchedule")) || []),
    taxCert: prefs.taxExempt ? (prefs.taxCert || "") : "", payTerms: prefs.payTerms || "", feeMode: P.setting("feeMode"),
    quotedAt: now.toISOString(), validDays: rates.estimateValidDays,
  };
  const pricerData = JSON.stringify(pd);
  const d = P.gatherPricerPDFDataFromSaved({ state: { form: { pricerData } } });
  const summary = {
    lineItems: d.lineData.map(l => ({ desc: l.desc, sqft: l.sqft, matTotal: l.matTotal })),
    setupTotal: d.setupTotal, designTotal: d.designTotal, totalInstall: d.totalInstall, hardwareTotal: d.hardwareTotal, hardwareOnly: d.hardwareOnly,
    subsTotal: d.subsTotal, rushTotal: d.rushTotal, rushPct: d.rushPct, tripTotal: d.tripTotal, disc: d.disc, dtype: d.dtype, dval: d.dval,
    sub: d.sub, taxable: d.taxable, tax: d.tax, taxRate: d.taxRate, total: d.total, taxExempt: d.taxExempt,
    processingFee: d.processingFee, processingFeeOn: d.processingFeeOn, minChargeAdj: d.minChargeAdj || 0,
    depositPct: pd.depositPct, paySchedule: pd.paySchedule, cardFeeOnCard: !!d.cardFeeOnCard, cardFeePct: d.cardFeePct, cardFeeFixed: d.cardFeeFixed, cardFeeTaxed: !!d.cardFeeTaxed,
    taxCert: d.taxCert || "", quotedAt: pd.quotedAt, validDays: pd.validDays,
  };
  if (!(d.total > 0)) return { missing: [{ who: "owner", field: "job", message: "This job prices at $0.00. Check the materials in Settings." }], warnings, assumptions };
  const costs = P.pricerCosts(pd), cost = P.cents(Object.values(costs).reduce((a, b) => a + b, 0)), base = d.total - d.tax;
  const marginPct = Math.round((base - cost) / base * 1000) / 10;
  if (marginPct < 15) warnings.push(`Low margin: ${marginPct}% after your costs.`);
  return { missing, warnings, assumptions, pricerData, summary, costs, cost, marginPct, terms: prefs.terms || P.getBusinessInfo().defaultTerms || "",
    notes: P.getBusinessInfo().defaultNotes || "", rush: pd.rush };
}

// One item in the shape the pricer saves, with today's material prices on it.
function line(o, rates) {
  const l = { desc: "", vehicleInfo: "", pricingMode: "material", flatSubMode: "total", totalPrice: "0", totalCost: "0", unitPrice: "0", unitCost: "0",
    printed: true, vinyl: Object.keys(P.getVinyl())[0] || "", lam: "No Laminate", sub: "None", w: "0", h: "0", qty: "1", wFt: false, hFt: false,
    designChk: false, designLevel: "standard", designHrs: "0", designMins: "0",
    installChk: false, installLevel: "standard", installMode: "hourly", installHrs: "0", installMins: "0", installFlatPrice: "0", installFlatCost: "0",
    subSameSize: true, subW: "0", subH: "0", subWFt: false, subHFt: false, subThickness: "", custMat: false, doubleSided: false, ...o };
  return { ...l,
    vinylCost: Number(P.getVinyl()[l.vinyl]) || 0, lamCost: Number(P.getLaminate()[l.lam]) || 0, subCost: l.sub === "None" ? 0 : Number(P.getSubstrate()[l.sub]) || 0,
    vinylMk: P.matMarkupOf("vinyl", l.vinyl) ?? rates.markup, lamMk: P.matMarkupOf("laminate", l.lam) ?? rates.markup, subMk: P.matMarkupOf("substrate", l.sub) ?? rates.markup,
    vinylWaste: P.matWasteOf("vinyl", l.vinyl) ?? 0, subWaste: P.matWasteOf("substrate", l.sub) ?? 0 };
}

// The next free number, prefixes and "next number at least" from Settings.
export function numbersFrom(settings, rows) {
  return P.withSettings(settings, () => {
    let hi = 0;
    for (const r of rows) hi = Math.max(hi, parseInt(r.project_num) || 0, P.estDigits(r.est_no));
    const n = Math.max(hi ? hi + 1 : 1000, Math.floor(Number(P.setting("startNumber")) || 0));
    return { projectNum: String(n), estNo: P.estNoFor(n), invNo: P.invNoFor(n) };
  });
}
export const costEntries = (costs, date, id) => [["materials", "Materials"], ["design", "Design Labor"], ["install", "Install Labor"], ["setup", "Setup"], ["hardware", "Hardware"]]
  .filter(([k]) => costs[k] > 0.005)
  .map(([k, label]) => ({ id: `exp_${id}_${k}`, description: label, amount: costs[k], seedAmount: costs[k], date, source: "pricer", category: k }));
