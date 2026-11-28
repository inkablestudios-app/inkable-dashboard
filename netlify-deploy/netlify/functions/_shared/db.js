// One database handle for every server function.
//
// Normally this is Netlify Database. When INKABLE_DB_URL is set (our own
// Postgres, e.g. Neon's free plan), the functions keep using Netlify Database
// until the data has been copied over (Settings → Data → "Move my data", which
// calls /api/db-transfer), then use the new database from then on. The copy
// leaves a marker in the new database, so every function switches at once.
import { getDatabase } from "@netlify/database";
import pg from "pg";
import { MIGRATIONS } from "./migrations.js";

const OWN_URL = process.env.INKABLE_DB_URL || "";

let netlifyDb = null;
export const netlify = () => (netlifyDb ||= getDatabase());

let pool = null;
const ownPool = () => (pool ||= new pg.Pool({ connectionString: OWN_URL, max: 3 }));
export const ownConfigured = () => !!OWN_URL;

// sql`… ${value} …` → "… $1 …", [value]: the same placeholders Netlify's client uses.
function toQuery(strings, vals) {
  let text = strings[0];
  vals.forEach((v, i) => { text += "$" + (i + 1) + strings[i + 1]; });
  return text;
}
export async function ownQuery(text, params = []) {
  return (await ownPool().query(text, params)).rows;
}

// Netlify applies the migrations to its own database on every deploy; ours
// gets them here instead, once per function start, in order, each only once.
let schemaReady = false;
export async function ensureOwnSchema() {
  if (schemaReady) return;
  const c = await ownPool().connect();
  try {
    await c.query("BEGIN");
    await c.query("SELECT pg_advisory_xact_lock(727274)"); // two functions starting together wait for each other
    await c.query("CREATE TABLE IF NOT EXISTS inkable_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ DEFAULT NOW())");
    await c.query("CREATE TABLE IF NOT EXISTS inkable_meta (key TEXT PRIMARY KEY, value TEXT, updated_at TIMESTAMPTZ DEFAULT NOW())");
    const done = new Set((await c.query("SELECT name FROM inkable_migrations")).rows.map(r => r.name));
    for (const m of MIGRATIONS) {
      if (done.has(m.name)) continue;
      await c.query(m.sql);
      await c.query("INSERT INTO inkable_migrations (name) VALUES ($1)", [m.name]);
    }
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
  schemaReady = true;
}

// Has the data been copied to our own database yet? Once yes, it stays yes.
let moved = false;
export async function usingOwnDb() {
  if (!OWN_URL) return false;
  if (moved) return true;
  await ensureOwnSchema();
  moved = (await ownQuery("SELECT 1 FROM inkable_meta WHERE key = 'moved_at'")).length > 0;
  return moved;
}

export const db = {
  async sql(strings, ...vals) {
    if (await usingOwnDb()) return ownQuery(toQuery(strings, vals), vals);
    return await netlify().sql(strings, ...vals);
  },
};
