"use strict";

const crypto = require("crypto");
const express = require("express");

const PORT = Number(process.env.PORT) || 3000;
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || "";
const DEFAULT_SLOW_DELAY_MS = Number(process.env.DEFAULT_SLOW_DELAY_MS) || 3000;
const MAX_SLOW_DELAY_MS = Number(process.env.MAX_SLOW_DELAY_MS) || 30000;

// In-memory switch. Resets to "working" whenever the service restarts.
let flakyFailing = false;

const app = express();
app.disable("x-powered-by");
app.use((_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

// GET (and HEAD, which Express answers automatically) -> always 200.
app.get("/healthy", (_req, res) => {
  res.status(200).json({ status: "ok" });
});

// 200 after a delay. Default 3s, override with ?delay=<ms>, capped.
app.get("/slow", (req, res) => {
  const requested = Number.parseInt(req.query.delay, 10);
  const delay =
    Number.isFinite(requested) && requested >= 0
      ? Math.min(requested, MAX_SLOW_DELAY_MS)
      : DEFAULT_SLOW_DELAY_MS;
  setTimeout(() => {
    if (!res.writableEnded) res.status(200).json({ status: "ok", delayMs: delay });
  }, delay);
});

// 200 when working, 503 when failing.
app.get("/flaky", (_req, res) => {
  if (flakyFailing) {
    return res.status(503).json({ status: "unavailable" });
  }
  res.status(200).json({ status: "ok" });
});

// Current state (read-only, no secrets).
app.get("/flaky/state", (_req, res) => {
  res.json({ mode: flakyFailing ? "failing" : "working" });
});

function requireToken(req, res, next) {
  if (!ADMIN_TOKEN) {
    return res.status(503).json({ error: "ADMIN_TOKEN is not configured on the server" });
  }
  const header = req.get("authorization") || "";
  const provided = header.startsWith("Bearer ") ? header.slice(7) : "";
  const a = crypto.createHash("sha256").update(provided).digest();
  const b = crypto.createHash("sha256").update(ADMIN_TOKEN).digest();
  if (!crypto.timingSafeEqual(a, b)) {
    return res.status(401).json({ error: "invalid or missing token" });
  }
  next();
}

app.post("/flaky/fail", requireToken, (_req, res) => {
  flakyFailing = true;
  res.json({ mode: "failing" });
});

app.post("/flaky/recover", requireToken, (_req, res) => {
  flakyFailing = false;
  res.json({ mode: "working" });
});

app.get("/", (_req, res) => {
  res.json({
    service: "monitor-test-api",
    endpoints: ["/healthy", "/slow", "/flaky"],
  });
});

app.listen(PORT, () => {
  console.log(`monitor-test-api listening on port ${PORT}`);
  if (!ADMIN_TOKEN) console.warn("WARNING: ADMIN_TOKEN is not set; /flaky/fail and /flaky/recover are disabled");
});