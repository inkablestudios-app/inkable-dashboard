// Copies the SQL files in netlify/database/migrations into
// netlify/functions/_shared/migrations.js, so the server functions can set up
// our own database (INKABLE_DB_URL) the same way Netlify sets up its own.
// Run after adding a migration: node scripts/build-migrations.mjs
import fs from "node:fs";
import path from "node:path";

const dir = path.join(path.dirname(new URL(import.meta.url).pathname), "..", "netlify", "database", "migrations");
const list = fs.readdirSync(dir).sort().map(name => {
  const p = path.join(dir, name);
  const file = fs.statSync(p).isDirectory() ? path.join(p, "migration.sql") : p;
  return { name: name.replace(/\.sql$/, ""), sql: fs.readFileSync(file, "utf8") };
});
const out = "// Made by scripts/build-migrations.mjs from netlify/database/migrations — don't edit by hand.\n" +
  "export const MIGRATIONS = " + JSON.stringify(list, null, 2) + ";\n";
fs.writeFileSync(path.join(dir, "..", "..", "functions", "_shared", "migrations.js"), out);
console.log(list.length + " migrations");
