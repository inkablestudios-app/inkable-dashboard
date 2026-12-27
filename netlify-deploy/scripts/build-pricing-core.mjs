// Copies the pricing routines out of index.html into
// netlify/functions/_shared/pricing-core.js, so the server prices a job with
// exactly the same code as the Dashboard (index.html stays the only original).
// Run after changing any pricing routine: node scripts/build-pricing-core.mjs
// Check only (fails if the copy is out of date): add --check
import fs from "node:fs";
import path from "node:path";

const root = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
const out = path.join(root, "netlify", "functions", "_shared", "pricing-core.js");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8").split("\n");

const CONSTS = ["DEFAULT_VINYL", "DEFAULT_LAMINATE", "DEFAULT_SUBSTRATE", "PROOF_MAILS", "PAY_MAILS", "EXTRA_SETTINGS", "RATES_ADDED_OFF", "DEFAULT_BUSINESS", "PRICER_COST_CATS"];
const FUNCS = ["getRates", "setting", "parseSchedule", "getBusinessInfo", "rateSnapshot", "jobRates", "matMarkupOf", "matWasteOf",
  "vendorPrice", "qtyBreakPct", "itemMaterialPrice", "cents", "nonNeg", "lineQty", "discountAmount", "shownDiscountVal", "priceJob", "calcSavedLine",
  "getVinyl", "getLaminate", "getSubstrate", "estimateValidUntil", "gatherPricerPDFDataFromSaved", "pricerCosts",
  "estDigits", "estNoFor", "invNoFor", "invNoForEst"];

// A top-level declaration: one line, or up to the closing bracket in column 1.
function take(start, name) {
  const at = html.map((l, i) => l.startsWith(start) ? i : -1).filter(i => i >= 0);
  if (at.length !== 1) throw new Error(`${name}: found ${at.length} times in index.html`);
  for (let end = at[0]; end < Math.min(html.length, at[0] + 200); end++) {
    if (end > at[0] && !/^[}\]]/.test(html[end])) continue;
    const text = html.slice(at[0], end + 1).join("\n");
    try { new Function(text); return text; } catch { /* not complete yet */ }
  }
  throw new Error(`${name}: could not find where it ends`);
}

const text = `// Made by scripts/build-pricing-core.mjs from index.html — don't edit by hand.
// The Dashboard's own pricing routines, run on the server for the AI agent.
let pricingData = {};
const getPricingData = () => pricingData;
const getClients = () => []; // client details aren't needed for prices

${CONSTS.map(n => take(`const ${n}=`, n)).join("\n")}
${FUNCS.map(n => take(`function ${n}(`, n)).join("\n")}

// Runs fn with these shop settings. fn must not be async: the settings are
// only in place while it runs.
export function withSettings(data, fn) {
  pricingData = data || {};
  try { return fn(); } finally { pricingData = {}; }
}
export { ${FUNCS.join(", ")} };
`;
if (process.argv.includes("--check")) {
  if (!fs.existsSync(out) || fs.readFileSync(out, "utf8") !== text) { console.error("pricing-core.js is out of date: run node scripts/build-pricing-core.mjs"); process.exit(1); }
  console.log("pricing-core.js is up to date");
} else { fs.writeFileSync(out, text); console.log("pricing-core.js written"); }
