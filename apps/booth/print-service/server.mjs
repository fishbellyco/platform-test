#!/usr/bin/env node
// Fishbelly booth local service: serves the built kiosk app and prints cards through
// CUPS (`lp`). It only reports a job as completed when CUPS does. No dependencies.
//
//   pnpm --filter @fishbelly/booth build && pnpm --filter @fishbelly/booth kiosk
//
// Env: PORT (4545), HOST (127.0.0.1), FISHBELLY_PRINTER (default printer name),
//      FISHBELLY_JOB_DIR (temp files, removed once a job finishes).

import { createServer } from "node:http";
import { execFile } from "node:child_process";
import { mkdirSync, readFileSync, statSync, unlink, writeFileSync, existsSync } from "node:fs";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";

const here = dirname(fileURLToPath(import.meta.url));
const DIST = join(here, "..", "dist");
const PORT = Number(process.env.PORT ?? 4545);
const HOST = process.env.HOST ?? "127.0.0.1";
const JOB_DIR = process.env.FISHBELLY_JOB_DIR ?? join(tmpdir(), "fishbelly-booth-jobs");
mkdirSync(JOB_DIR, { recursive: true });

/** jobKey (card id) -> job. Duplicate submissions of the same card are refused. */
const jobs = new Map();
const byId = new Map();

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".wasm": "application/wasm",
  ".task": "application/octet-stream",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};

function run(cmd, args) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: 15000 }, (err, stdout, stderr) => resolve({ err, stdout: String(stdout), stderr: String(stderr) }));
  });
}

function send(res, status, body) {
  res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
  res.end(JSON.stringify(body));
}

function readBody(req, limit = 40 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error("too large"));
        req.destroy();
      } else chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

async function cupsAvailable() {
  const r = await run("lpstat", ["-r"]);
  return !r.err && /running/i.test(r.stdout) && !/not running/i.test(r.stdout);
}

function cleanup(job) {
  if (job.file) unlink(job.file, () => undefined); // customer artwork never lingers on disk
  job.file = null;
}

async function refresh(job) {
  if (job.status !== "printing") return job;
  const open = await run("lpstat", ["-W", "not-completed", "-o"]);
  if (!open.err && open.stdout.split("\n").some((l) => l.startsWith(job.cupsId + " "))) {
    // still queued/printing; surface printer errors (out of paper, offline...)
    const p = await run("lpstat", ["-p", job.printer ?? ""].filter(Boolean));
    if (/disabled|stopped/i.test(p.stdout) && Date.now() - job.at > 20000) {
      job.status = "failed";
      job.error = (p.stdout.split("\n").find((l) => l.trim() && !l.startsWith("printer")) ?? "Printer stopped").trim();
      cleanup(job);
    }
    return job;
  }
  const done = await run("lpstat", ["-W", "completed", "-o"]);
  if (!done.err && done.stdout.split("\n").some((l) => l.startsWith(job.cupsId + " "))) {
    job.status = "completed";
    cleanup(job);
    return job;
  }
  // Not listed anywhere: CUPS cancelled or purged it. Do not claim success.
  if (Date.now() - job.at > 5000) {
    job.status = "failed";
    job.error = "The print job disappeared from the queue (cancelled?)";
    cleanup(job);
  }
  return job;
}

async function handlePrint(req, res) {
  let body;
  try {
    body = JSON.parse(await readBody(req));
  } catch {
    return send(res, 400, { error: "Invalid request" });
  }
  const { jobKey, attempt = 1, image, printer, media, widthMm, heightMm } = body ?? {};
  if (!jobKey || typeof image !== "string" || !image.startsWith("data:image/")) return send(res, 400, { error: "Missing card image" });

  const existing = jobs.get(jobKey);
  if (existing) {
    await refresh(existing);
    if (existing.status === "completed") return send(res, 409, { jobId: existing.id, status: "completed" });
    if (existing.status === "printing") return send(res, 409, { jobId: existing.id, status: "printing" });
    if (existing.status === "failed" && attempt <= existing.attempt)
      return send(res, 409, { jobId: existing.id, status: "failed", error: "Retry must be a new authorised attempt" });
  }
  if (!(await cupsAvailable())) return send(res, 503, { error: "Printing system (CUPS) is not available on this machine" });

  const m = /^data:image\/(png|jpeg);base64,(.+)$/.exec(image);
  if (!m) return send(res, 400, { error: "Unsupported image" });
  const id = randomUUID();
  const file = join(JOB_DIR, `${id}.${m[1] === "png" ? "png" : "jpg"}`);
  writeFileSync(file, Buffer.from(m[2], "base64"));
  const dest = printer || process.env.FISHBELLY_PRINTER;
  const args = [];
  if (dest) args.push("-d", dest);
  args.push("-n", "1", "-t", `Fishbelly ${jobKey}`);
  args.push("-o", `media=${media || `Custom.${Number(widthMm).toFixed(1)}x${Number(heightMm).toFixed(1)}mm`}`);
  args.push("-o", "fit-to-page", file);
  const r = await run("lp", args);
  const cupsId = /request id is (\S+)/.exec(r.stdout)?.[1];
  if (r.err || !cupsId) {
    unlink(file, () => undefined);
    return send(res, 502, { error: (r.stderr || r.err?.message || "lp failed").trim() });
  }
  const job = { id, jobKey, attempt, cupsId, printer: dest, file, status: "printing", error: null, at: Date.now() };
  jobs.set(jobKey, job);
  byId.set(id, job);
  console.log(`[print] ${jobKey} attempt ${attempt} -> ${cupsId}`);
  send(res, 202, { jobId: id, status: "printing" });
}

async function handlePrinters(res) {
  const list = await run("lpstat", ["-e"]);
  const def = await run("lpstat", ["-d"]);
  if (list.err) return send(res, 503, { error: "CUPS not available" });
  send(res, 200, {
    printers: list.stdout.split("\n").map((s) => s.trim()).filter(Boolean),
    default: /destination: (\S+)/.exec(def.stdout)?.[1],
  });
}

function serveStatic(req, res) {
  const url = new URL(req.url, "http://x");
  let p = normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, "");
  let file = join(DIST, p);
  if (!file.startsWith(DIST)) return send(res, 403, { error: "forbidden" });
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(DIST, "index.html");
  if (!existsSync(file)) return send(res, 404, { error: "Build the app first: pnpm --filter @fishbelly/booth build" });
  const type = MIME[extname(file)] ?? "application/octet-stream";
  const cache = file.includes(`${join(DIST, "assets")}`) ? "public, max-age=31536000, immutable" : "no-cache";
  res.writeHead(200, { "content-type": type, "cache-control": cache });
  res.end(readFileSync(file));
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://x");
    if (req.method === "GET" && url.pathname === "/api/health") return send(res, 200, { ok: true, cups: await cupsAvailable() });
    if (req.method === "GET" && url.pathname === "/api/printers") return handlePrinters(res);
    if (req.method === "POST" && url.pathname === "/api/print") return handlePrint(req, res);
    const jm = /^\/api\/jobs\/([\w-]+)$/.exec(url.pathname);
    if (req.method === "GET" && jm) {
      const job = byId.get(jm[1]);
      if (!job) return send(res, 404, { error: "Unknown job" });
      await refresh(job);
      return send(res, 200, { jobId: job.id, status: job.status, error: job.error });
    }
    if (url.pathname.startsWith("/api/")) return send(res, 404, { error: "Not found" });
    serveStatic(req, res);
  } catch (e) {
    console.error(e);
    send(res, 500, { error: "Internal error" });
  }
});

server.listen(PORT, HOST, () => console.log(`[booth] http://${HOST}:${PORT}  (print jobs in ${JOB_DIR})`));
