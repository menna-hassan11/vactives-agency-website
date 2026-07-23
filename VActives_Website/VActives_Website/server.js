"use strict";

const http = require("node:http");
const crypto = require("node:crypto");
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const path = require("node:path");
const { URL } = require("node:url");

const ROOT = __dirname;
loadEnv(path.join(ROOT, ".env"));

const PORT = Number(process.env.PORT || 3000);
const SUBMISSIONS_DIR = path.resolve(ROOT, process.env.SUBMISSIONS_DIR || "submissions");
const STORE_SUBMISSIONS = String(process.env.STORE_SUBMISSIONS || "true").toLowerCase() === "true";
const MAX_BODY_BYTES = 100 * 1024;
const RATE_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT = 10;
const rateBuckets = new Map();

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".webmanifest": "application/manifest+json; charset=utf-8",
};

function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  const content = fs.readFileSync(file, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const index = line.indexOf("=");
    if (index < 1) continue;
    const key = line.slice(0, index).trim();
    let value = line.slice(index + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

function setSecurityHeaders(res) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
  res.setHeader("Content-Security-Policy", [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
  ].join("; "));
}

function json(res, status, payload, extraHeaders = {}) {
  setSecurityHeaders(res);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...extraHeaders });
  res.end(JSON.stringify(payload));
}

function cleanString(value, maxLength = 3000) {
  if (typeof value !== "string") return "";
  return value.replace(/\u0000/g, "").trim().slice(0, maxLength);
}

function normalizeArray(value, maxItems = 12) {
  const items = Array.isArray(value) ? value : value ? [value] : [];
  return items.slice(0, maxItems).map((item) => cleanString(item, 120)).filter(Boolean);
}

function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function isHttpUrl(value) {
  if (!value) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function getClientIp(req) {
  const forwarded = req.headers["x-forwarded-for"];
  if (forwarded && String(process.env.TRUST_PROXY).toLowerCase() === "true") {
    return String(forwarded).split(",")[0].trim();
  }
  return req.socket.remoteAddress || "unknown";
}

function checkRateLimit(req) {
  const now = Date.now();
  const ip = getClientIp(req);
  const current = rateBuckets.get(ip);
  if (!current || now - current.startedAt >= RATE_WINDOW_MS) {
    rateBuckets.set(ip, { startedAt: now, count: 1 });
    return { allowed: true, remaining: RATE_LIMIT - 1 };
  }
  current.count += 1;
  if (current.count > RATE_LIMIT) {
    return { allowed: false, retryAfter: Math.ceil((RATE_WINDOW_MS - (now - current.startedAt)) / 1000) };
  }
  return { allowed: true, remaining: RATE_LIMIT - current.count };
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error("Request body is too large"), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const text = Buffer.concat(chunks).toString("utf8");
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(Object.assign(new Error("Invalid JSON"), { statusCode: 400 }));
      }
    });
    req.on("error", reject);
  });
}

function validateHiring(body) {
  const errors = [];
  const required = ["fullName", "workEmail", "companyName", "country", "industry", "schedule", "timezone", "budget", "businessProblem", "contactMethod", "consent"];
  for (const field of required) if (!cleanString(body[field])) errors.push(`${field} is required`);
  if (!isEmail(cleanString(body.workEmail))) errors.push("workEmail is invalid");
  if (!isHttpUrl(cleanString(body.companyWebsite))) errors.push("companyWebsite is invalid");
  if (!normalizeArray(body.roles).length) errors.push("At least one role is required");
  if (cleanString(body.businessProblem).length < 20) errors.push("businessProblem is too short");
  if (cleanString(body.consent).toLowerCase() !== "yes") errors.push("Consent is required");
  return errors;
}

function validateReferral(body) {
  const errors = [];
  const required = ["referrerName", "referrerEmail", "relationship", "referredName", "referredCompany", "country", "consent"];
  for (const field of required) if (!cleanString(body[field])) errors.push(`${field} is required`);
  if (!isEmail(cleanString(body.referrerEmail))) errors.push("referrerEmail is invalid");
  const referredEmail = cleanString(body.referredEmail);
  const referredPhone = cleanString(body.referredPhone);
  if (!referredEmail && !referredPhone) errors.push("A referred email or phone is required");
  if (referredEmail && !isEmail(referredEmail)) errors.push("referredEmail is invalid");
  if (cleanString(body.consent).toLowerCase() !== "yes") errors.push("Consent is required");
  return errors;
}

function safeRecord(body, type, req) {
  const allowed = {};
  for (const [key, value] of Object.entries(body || {})) {
    if (key === "websiteConfirm") continue;
    allowed[key] = Array.isArray(value) ? normalizeArray(value) : cleanString(value);
  }
  return {
    id: crypto.randomUUID(),
    type,
    createdAt: new Date().toISOString(),
    ipHash: crypto.createHash("sha256").update(getClientIp(req)).digest("hex").slice(0, 20),
    userAgent: cleanString(req.headers["user-agent"] || "", 500),
    ...allowed,
  };
}

async function storeSubmission(record) {
  if (!STORE_SUBMISSIONS) return false;
  await fsp.mkdir(SUBMISSIONS_DIR, { recursive: true, mode: 0o700 });
  const file = path.join(SUBMISSIONS_DIR, `${record.type}.jsonl`);
  await fsp.appendFile(file, `${JSON.stringify(record)}\n`, { encoding: "utf8", mode: 0o600 });
  return true;
}

async function sendNotifications(record) {
  const smtpReady = process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS && process.env.CONTACT_INBOX;
  if (!smtpReady) return { sent: false, reason: "SMTP not configured" };

  let nodemailer;
  try {
    nodemailer = require("nodemailer");
  } catch {
    return { sent: false, reason: "Optional nodemailer package is not installed" };
  }

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: String(process.env.SMTP_SECURE || "false").toLowerCase() === "true",
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });

  const from = process.env.FROM_EMAIL || process.env.SMTP_USER;
  const subject = record.type === "hiring_inquiry"
    ? `New VActives hiring inquiry — ${record.companyName || "Company"}`
    : `New VActives referral — ${record.referredCompany || "Company"}`;
  const text = Object.entries(record)
    .filter(([key]) => !["ipHash", "userAgent"].includes(key))
    .map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join(", ") : value}`)
    .join("\n");

  await transporter.sendMail({ from, to: process.env.CONTACT_INBOX, subject, text });
  const prospectEmail = record.workEmail || record.referrerEmail;
  if (prospectEmail && isEmail(prospectEmail)) {
    await transporter.sendMail({
      from,
      to: prospectEmail,
      subject: "VActives received your submission",
      text: "Thank you for contacting VActives. We received your submission and will review it before following up through your preferred contact method.\n\nVActives",
    });
  }
  return { sent: true };
}

async function handleForm(req, res, type, validator) {
  const limit = checkRateLimit(req);
  if (!limit.allowed) return json(res, 429, { message: "Too many submission attempts. Please wait a few minutes and try again." }, { "Retry-After": String(limit.retryAfter) });

  try {
    const body = await readJsonBody(req);
    if (cleanString(body.websiteConfirm)) return json(res, 200, { message: "Thank you. Your submission has been received." });

    const errors = validator(body);
    if (errors.length) return json(res, 422, { message: "Please review the required fields and try again.", errors });

    const record = safeRecord(body, type, req);
    const stored = await storeSubmission(record);
    const email = await sendNotifications(record).catch((error) => ({ sent: false, reason: error.message }));
    console.info(JSON.stringify({ event: "form_submission", type, id: record.id, stored, emailSent: email.sent }));
    return json(res, 201, { message: "Thank you. Your submission has been received and the VActives team will contact you shortly.", reference: record.id });
  } catch (error) {
    const status = error.statusCode || 500;
    console.error("Submission error:", error.message);
    return json(res, status, { message: status === 500 ? "We could not process the submission. Please try again or use a direct contact option." : error.message });
  }
}

async function serveStatic(req, res, pathname) {
  let requested = pathname === "/" ? "index.html" : decodeURIComponent(pathname).replace(/^\/+/, "");
  if (!path.extname(requested)) requested += ".html";
  const filePath = path.resolve(ROOT, requested);
  const relative = path.relative(ROOT, filePath);
  if (relative.startsWith("..") || path.isAbsolute(relative)) return serve404(res);
  if (["server.js", ".env", ".env.example", "package.json"].includes(requested) || requested.startsWith("submissions/")) return serve404(res);

  try {
    const stat = await fsp.stat(filePath);
    if (!stat.isFile()) return serve404(res);
    const extension = path.extname(filePath).toLowerCase();
    const headers = {
      "Content-Type": MIME_TYPES[extension] || "application/octet-stream",
      "Cache-Control": extension === ".html" ? "no-cache" : "public, max-age=604800, immutable",
    };
    setSecurityHeaders(res);
    res.writeHead(200, headers);
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(filePath).pipe(res);
  } catch {
    return serve404(res);
  }
}

async function serve404(res) {
  try {
    const content = await fsp.readFile(path.join(ROOT, "404.html"));
    setSecurityHeaders(res);
    res.writeHead(404, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" });
    res.end(content);
  } catch {
    json(res, 404, { message: "Not found" });
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const pathname = url.pathname;

  if (req.method === "GET" && pathname === "/api/health") return json(res, 200, { status: "ok", service: "vactives-website" });
  if (req.method === "POST" && pathname === "/api/hiring-inquiry") return handleForm(req, res, "hiring_inquiry", validateHiring);
  if (req.method === "POST" && pathname === "/api/referral") return handleForm(req, res, "referral", validateReferral);
  if (req.method === "GET" || req.method === "HEAD") return serveStatic(req, res, pathname);

  res.setHeader("Allow", "GET, HEAD, POST");
  return json(res, 405, { message: "Method not allowed" });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`VActives website running at http://localhost:${PORT}`);
  if (!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS)) {
    console.log("SMTP is not configured: valid submissions will be stored locally only.");
  }
});

process.on("SIGINT", () => server.close(() => process.exit(0)));
process.on("SIGTERM", () => server.close(() => process.exit(0)));
