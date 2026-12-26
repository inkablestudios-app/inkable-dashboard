import { db } from "./_shared/db.js";

// The proof (or estimate visual) file itself, for the client page to draw.
// Google doesn't let another website's page read a Drive file, so it comes
// through here. Only the files on the job this link belongs to, and only while
// they're the current ones. In pieces, because a function's answer has a size
// limit (6 MB on Netlify).
const PART = 4 * 1024 * 1024;
const MAX = 80 * 1024 * 1024;

const driveId = url => (/\/file\/d\/([\w-]+)/.exec(url || "") || [])[1] || "";
const refuse = (status, error) => Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });

// PDFs and pictures only (the page can't draw anything else). Told by the
// first bytes: Drive doesn't always say what a file is.
function canBeDrawn(bytes) {
  const head = Buffer.from(bytes.subarray(0, 1024)).toString("latin1");
  return head.includes("%PDF-") || head.startsWith("\x89PNG") || head.startsWith("\xff\xd8\xff") || head.startsWith("GIF8") || /^RIFF[^]{4}WEBP/.test(head);
}

export default async (req) => {
  if (req.method !== "GET") return refuse(405, "Method not allowed");
  const q = new URL(req.url).searchParams, part = Number(q.get("part") || 0);
  if (!q.get("token") || !Number.isInteger(part) || part < 0 || part * PART >= MAX) return refuse(400, "Bad request");
  try {
    const rows = await db.sql`
      SELECT jm.proof_link, jm.estimate_visual_link FROM proof_shares ps
      LEFT JOIN job_meta jm ON jm.project_id = ps.project_id WHERE ps.token = ${q.get("token")}`;
    if (!rows.length) return refuse(404, "This link isn't valid.");
    const asked = q.get("id") || "", current = [rows[0].proof_link, rows[0].estimate_visual_link].map(driveId);
    if (!asked || !current.includes(asked)) return refuse(409, "This file was just replaced by a newer one.");

    const from = part * PART;
    const res = await fetch(`https://drive.usercontent.google.com/download?id=${asked}&export=download&confirm=t`, {
      headers: { Range: `bytes=${from}-${from + PART - 1}` },
    });
    const size = Number((/\/(\d+)$/.exec(res.headers.get("content-range") || "") || [])[1] || (part ? 0 : res.headers.get("content-length")));
    // A 200 instead of a 206 is the whole file, which is fine if it's a small one.
    const whole = res.status === 200 && !part && size > 0 && size <= PART;
    if (!(res.status === 206 || whole) || size > MAX) {
      await res.body?.cancel();
      if (size > MAX) return refuse(413, "This file is too big to show here.");
      console.error("proof-file: Drive answered", res.status);
      return refuse(502, "The file couldn't be read.");
    }
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (!part && !canBeDrawn(bytes)) return refuse(415, "This kind of file can't be shown here.");
    return new Response(bytes, {
      headers: {
        "Content-Type": "application/octet-stream", "X-Content-Type-Options": "nosniff", "X-File-Size": String(size || bytes.length),
        // A new proof is a new file with a new id, so a copy never goes stale.
        "Cache-Control": "private, max-age=604800, immutable",
      },
    });
  } catch (err) {
    console.error("proof-file function error:", err);
    return refuse(500, "Something went wrong on our end.");
  }
};

export const config = { path: "/api/proof-file" };
