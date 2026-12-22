import crypto from "node:crypto";
import { db } from "./db.js";

// The AI agent's key. It only opens /api/agent: it is not a Dashboard login,
// so it can't reach settings, payments, backups or anything else.
const SHAPE = /^ink_agent_[A-Za-z0-9_-]{43}$/;
export const hashKey = key => crypto.createHash("sha256").update(key).digest("hex");
export const newKey = () => "ink_agent_" + crypto.randomBytes(32).toString("base64url");

export async function isAgent(req) {
  const key = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!SHAPE.test(key)) return false; // wrong shape: don't even wake the database
  const [row] = await db.sql`SELECT key_hash FROM agent_key WHERE id = 1`;
  if (!row) return false;
  const a = Buffer.from(hashKey(key)), b = Buffer.from(String(row.key_hash));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  await db.sql`UPDATE agent_key SET last_used_at = NOW() WHERE id = 1`;
  return true;
}
