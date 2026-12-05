// Contour's Worker: serves the built app (t-shaped/dist) and one endpoint,
// POST /api/send-shape-email, which emails a user their chart files.
//
// The browser builds the files (PNG, JPEG, SVG) and zips them; this only checks the request and
// sends it with Cloudflare Email Service. Nothing is stored. Scoring never reaches the server: the
// only data sent is what the user asks to have emailed (address, first name, shape, the zip).
import {
  SHAPE_GUIDE,
  buildHtmlBody,
  guideFieldPlain,
  guideMeaningParagraphs,
} from "./emailContent.js";

const FROM = { email: "contour@daneoleary.com", name: "Contour Skill Visualizer" };
const REPLY_TO = "hello@daneoleary.com";
const FEEDBACK_URL =
  "https://docs.google.com/forms/d/e/1FAIpQLSeXdR-MvBi27FW1wgWyVv-dp7XgWqyS6I495NGsp_C4PuRoYA/viewform?usp=header";
const MAX_ZIP_BYTES = 5 * 1024 * 1024;
const ALLOWED_ORIGINS = [
  "https://contour.daneoleary.com",
  "https://contour-sv.danger-oleary.workers.dev",
];

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/send-shape-email") return sendShapeEmail(request, env);
    return env.ASSETS.fetch(request);
  },
};

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function isAllowedOrigin(origin) {
  if (!origin) return false;
  if (ALLOWED_ORIGINS.includes(origin)) return true;
  // Preview versions (<version>-contour-sv.…workers.dev) and local `wrangler dev`.
  return /^https:\/\/[a-z0-9-]+-contour-sv\.danger-oleary\.workers\.dev$/.test(origin)
    || /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin);
}

function isLikelyEmail(value) {
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function parseFirstName(raw) {
  const first = String(raw || "").trim().split(/\s+/)[0] || "";
  if (!first) return "";
  // Letters, marks, apostrophes and hyphens only: the name goes into the email body.
  const clean = first.replace(/[^\p{L}\p{M}'-]/gu, "").slice(0, 40);
  return clean ? clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase() : "";
}

function sanitizeBaseName(input, fallback) {
  const v = String(input || "").toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/-+/g, "-");
  return v.replace(/^-|-$/g, "").slice(0, 80) || fallback;
}

async function sendShapeEmail(request, env) {
  if (request.method !== "POST") return json(405, { error: "Method not allowed." });
  if (!isAllowedOrigin(request.headers.get("Origin"))) return json(403, { error: "Forbidden." });

  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const { success } = await env.EMAIL_LIMIT.limit({ key: ip });
  if (!success) return json(429, { error: "Too many emails from this connection. Try again in a minute." });

  let form;
  try {
    form = await request.formData();
  } catch {
    return json(400, { error: "Invalid request." });
  }

  const toEmail = String(form.get("toEmail") || "").trim();
  if (!isLikelyEmail(toEmail)) return json(400, { error: "Invalid email address." });

  const shapeKey = String(form.get("shapeKey") || "").trim();
  const guide = SHAPE_GUIDE[shapeKey];
  if (!guide) return json(400, { error: "Unknown shape." });

  const zip = form.get("zip");
  if (!(zip instanceof File)) return json(400, { error: "Missing files." });
  if (zip.size === 0 || zip.size > MAX_ZIP_BYTES) return json(413, { error: "Files are too large to email." });
  const zipBytes = await zip.arrayBuffer();
  const magic = new Uint8Array(zipBytes.slice(0, 4));
  if (magic.length < 4 || magic[0] !== 0x50 || magic[1] !== 0x4b || magic[2] !== 0x03 || magic[3] !== 0x04) {
    return json(400, { error: "Files must be a zip." });
  }

  const baseName = sanitizeBaseName(form.get("baseName"), `contour-${shapeKey.toLowerCase()}-designer`);
  const firstName = parseFirstName(form.get("userName"));

  const text = [
    firstName ? `Hi ${firstName},` : "Hello,",
    "",
    "Thanks for using Contour Skill Visualizer, a tool that gives designers a high-level, big-picture view of their skills and competencies.",
    "",
    `Since you're a ${shapeKey}-shaped designer, here's some info you may find interesting:`,
    "",
    "What is this shape?",
    ...guideMeaningParagraphs(guide.meaning),
    "",
    `Where this shape thrives: ${guideFieldPlain(guide.roles)}`,
    `Strengths: ${guideFieldPlain(guide.strengths)}`,
    `Blind spots: ${guideFieldPlain(guide.weaknesses)}`,
    "",
    "Your files are attached to this email as a zip file.",
    "",
    `If you have any questions or issues, reach out to Dane at hello@daneoleary.com. Want to provide feedback? ${FEEDBACK_URL}`,
    "",
    "Warmly,",
    "Dane O'Leary",
    "https://linkedin.com/in/daneoleary",
    "https://daneoleary.com",
  ].join("\n");

  try {
    await env.EMAIL.send({
      to: toEmail,
      from: FROM,
      replyTo: REPLY_TO,
      subject: `Your ${shapeKey}-shaped skill map`,
      text,
      html: buildHtmlBody({ firstName, shapeKey, feedbackUrl: FEEDBACK_URL, guide }),
      attachments: [{
        content: zipBytes,
        filename: `${baseName}-files.zip`,
        type: "application/zip",
        disposition: "attachment",
      }],
    });
  } catch (err) {
    console.error("send failed", err instanceof Error ? err.message : String(err));
    return json(502, { error: "The email couldn't be sent. Please try again later." });
  }
  return json(200, { ok: true });
}
