// HTTP server for the I-80 Donner Pass POC (local preview & Cloud Run deployment).
//   GET  /health        -> liveness check
//   POST /tasks/refresh -> scheduled refresh (OIDC-protected when SCHEDULER_SA_EMAIL is set)
//   GET  /i80-donner    -> JSON Output with live age_minutes and adaptive stale mark
//   GET  /              -> dark-mode home-screen card preview
import http from "node:http";
import { pathToFileURL } from "node:url";
import { OAuth2Client } from "google-auth-library";
import { readSettings } from "./config.js";
import { run, view } from "./index.js";
import { effectiveStaleMinutes, isPastStopAfter, readScheduleConfig } from "./schedule.js";
import { createStore } from "./store.js";

const FEED_ID = "i80-donner";

const esc = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const STATUS_COLOR = {
  CLOSED: "#ef4444",
  HELD: "#f97316",
  ESCORT: "#f59e0b",
  CHECK: "#eab308",
  UNKNOWN: "#94a3b8",
  CHAINS: "#38bdf8",
  METERED: "#60a5fa",
  OPEN: "#22c55e",
};

function renderPreview(out) {
  const isPoor = out.data_quality === "poor";
  const isDegraded = out.data_quality === "degraded";
  const accent = out.stale ? "#64748b" : isPoor ? "#ef4444" : STATUS_COLOR[out.status] ?? "#94a3b8";
  const badgeSuffix = out.stale
    ? " · STALE"
    : isPoor
      ? " · POOR DATA"
      : isDegraded
        ? " · PARTIAL"
        : "";
  const bannerText = isPoor || isDegraded
    ? out.data_quality_note
    : out.stale
      ? "Feed update overdue"
      : null;
  const bannerClass = isPoor ? "banner poor" : isDegraded ? "banner degraded" : "banner stale";
  const rows = (out.outlook?.windows ?? [])
    .slice(0, 4)
    .map(
      (w) =>
        `<div class="day"><span>${esc(w.label)}</span><span>${esc(w.snow_in)}" · ${esc(w.max_gust_mph)}mph</span><span class="pill">${esc(String(w.risk ?? "").replace(/_/g, " "))}</span></div>`,
    )
    .join("");
  const overallRisk = String(out.outlook?.overall_risk ?? "unknown").replace(/_/g, " ");
  const enabledSources = Array.isArray(out.sources)
    ? out.sources.filter((s) => !(s.name === "x" && s.error === "off, no key"))
    : [];
  const okCount = enabledSources.filter((s) => s.ok).length;
  const totalCount = enabledSources.length;
  const checkedAge = out.checked_age_minutes ?? out.age_minutes;
  const ageLabel = checkedAge !== null && checkedAge !== undefined ? `Checked ${checkedAge}m ago` : "Checked ?";
  const dirLabel = (d) => {
    if (!d?.status) return "UNKNOWN";
    return d.chain_level ? `${d.status} (${d.chain_level})` : d.status;
  };
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>I-80 Donner Pass — Live Status Preview</title>
<style>
  body { margin: 0; padding: 24px; background: #0f172a; color: #e2e8f0; font-family: system-ui, -apple-system, sans-serif; display: flex; flex-direction: column; gap: 20px; align-items: center; }
  .widget { width: 340px; max-width: calc(100vw - 32px); background: #1e293b; border: 1px solid ${accent}66; border-radius: 22px; padding: 14px 16px; box-shadow: 0 12px 32px rgba(0,0,0,.45); }
  .head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; gap: 8px; }
  .title { font-size: 12px; letter-spacing: .06em; text-transform: uppercase; color: #94a3b8; font-weight: 700; }
  .badge { font-size: 11px; font-weight: 800; color: #0f172a; background: ${accent}; padding: 2px 8px; border-radius: 999px; white-space: nowrap; }
  .headline { font-size: 15px; font-weight: 700; margin-bottom: 8px; line-height: 1.25; }
  .banner { font-size: 11.5px; line-height: 1.3; padding: 6px 9px; border-radius: 10px; margin-bottom: 8px; }
  .banner.degraded { background: #78350f66; border: 1px solid #f59e0b66; color: #fde68a; }
  .banner.poor { background: #7f1d1d66; border: 1px solid #ef444466; color: #fecaca; }
  .banner.stale { background: #33415599; border: 1px solid #64748b88; color: #cbd5e1; }
  .section { margin-top: 8px; padding-top: 8px; border-top: 1px solid #334155; font-size: 12.5px; line-height: 1.35; color: #cbd5e1; }
  .label { font-size: 10px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: #64748b; display: block; margin-bottom: 2px; }
  .meta { margin-top: 10px; font-size: 11px; color: #64748b; display: flex; justify-content: space-between; gap: 8px; }
  .day { display: grid; grid-template-columns: 78px 1fr auto; gap: 8px; font-size: 11.5px; padding: 3px 0; color: #cbd5e1; }
  .pill { font-size: 10px; color: #93c5fd; background: #0f172a; padding: 1px 6px; border-radius: 6px; }
  a { color: #38bdf8; }
</style>
</head>
<body>
  <div class="widget">
    <div class="head"><span class="title">I-80 Donner Pass · 4×2</span><span class="badge">${esc(out.status)}${badgeSuffix}</span></div>
    <div class="headline">${esc(out.headline)}</div>
    ${bannerText ? `<div class="${bannerClass}">${esc(bannerText)}</div>` : ""}
    <div class="section"><span class="label">Now (Caltrans / CHP)</span>${esc(out.commentary?.now)}</div>
    <div class="section"><span class="label">Past 48h</span>${esc(out.commentary?.past_48h)}</div>
    <div class="section"><span class="label">Next Few Days (Expected)</span>${esc(out.commentary?.outlook)}</div>
    <div class="meta"><span>${esc(ageLabel)} · ${esc(out.text_written_by)}</span><a href="/i80-donner">JSON</a></div>
  </div>
  <div class="widget">
    <div class="head"><span class="title">I-80 Forecast Risk · 4×3</span><span class="badge">${esc(overallRisk)}</span></div>
    ${rows}
    <div class="meta"><span>EB ${esc(dirLabel(out.directions?.eastbound))} · WB ${esc(dirLabel(out.directions?.westbound))}</span><span>${okCount}/${totalCount} sources ok</span></div>
  </div>
</body>
</html>`;
}

function sendJson(res, status, body, extraHeaders = {}) {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    ...extraHeaders,
  });
  res.end(JSON.stringify(body, null, 2));
}

function createDefaultOidcVerifier() {
  const client = new OAuth2Client();
  return async (idToken, audience) => {
    const ticket = await client.verifyIdToken({ idToken, audience });
    return ticket.getPayload();
  };
}

export function createRequestHandler({
  env = process.env,
  store,
  runFn = run,
  verifyOidcFn = null,
  nowFn = () => new Date(),
} = {}) {
  const settings = readSettings(env);
  const schedCfg = readScheduleConfig(env);
  const verifier = verifyOidcFn ?? createDefaultOidcVerifier();
  let inflight = null;

  async function refreshNow(now = nowFn()) {
    if (isPastStopAfter(now, schedCfg)) {
      return {
        ok: true,
        skipped: true,
        reason: "poc_window_ended",
        stop_after: schedCfg.stopAfterIso,
      };
    }
    if (!inflight) {
      inflight = (async () => {
        const previous = await store.load(FEED_ID);
        const next = await runFn({ env, previous, now });
        await store.save(FEED_ID, next);
        return {
          ok: true,
          skipped: false,
          status: next.output.status,
          text_written_by: next.output.text_written_by,
          text_model: next.output.text_model ?? null,
          checked_at: next.output.checked_at,
        };
      })().finally(() => {
        inflight = null;
      });
    }
    return inflight;
  }

  async function handler(req, res) {
    const url = new URL(req.url ?? "/", "http://localhost");
    const pathname = url.pathname;
    const method = req.method ?? "GET";

    if (pathname === "/health") {
      if (method !== "GET") return sendJson(res, 405, { error: "Only GET is supported" });
      return sendJson(res, 200, { ok: true, store: store.mode });
    }

    if (pathname === "/tasks/refresh") {
      if (method !== "POST") return sendJson(res, 405, { error: "Only POST is supported" });
      if (env.SCHEDULER_SA_EMAIL) {
        const auth = String(req.headers.authorization ?? "");
        const match = /^Bearer\s+(.+)$/i.exec(auth);
        if (!match) return sendJson(res, 401, { error: "Missing Bearer token" });
        let payload;
        try {
          const audience =
            env.SCHEDULER_AUDIENCE || (req.headers.host ? `https://${req.headers.host}` : undefined);
          payload = await verifier(match[1].trim(), audience);
        } catch {
          return sendJson(res, 401, { error: "Invalid OIDC token" });
        }
        if (payload?.email !== env.SCHEDULER_SA_EMAIL || payload?.email_verified !== true) {
          return sendJson(res, 403, { error: "Forbidden caller" });
        }
      }
      try {
        const result = await refreshNow(nowFn());
        return sendJson(res, 200, result);
      } catch (err) {
        console.error("Refresh failed:", err?.message ?? err);
        return sendJson(res, 500, { error: "Refresh failed" });
      }
    }

    if (pathname !== "/" && pathname !== "/i80-donner") {
      return sendJson(res, 404, { error: "Not found" });
    }
    if (method !== "GET") {
      return sendJson(res, 405, { error: "Only GET is supported" });
    }

    const now = nowFn();
    let latest = await store.load(FEED_ID);
    if (!latest && !isPastStopAfter(now, schedCfg)) {
      try {
        await refreshNow(now);
        latest = await store.load(FEED_ID);
      } catch (err) {
        console.error("Initial refresh failed:", err?.message ?? err);
      }
    }
    if (!latest?.output) {
      return sendJson(res, 503, { error: "No data yet" });
    }

    const staleMin = effectiveStaleMinutes(now, schedCfg, settings.staleMinutes);
    const out = view(latest.output, now, staleMin);

    if (pathname === "/i80-donner") {
      return sendJson(res, 200, out, {
        "cache-control": "public, max-age=60",
        "access-control-allow-origin": "*",
      });
    }
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(renderPreview(out));
  }

  return { handler, refreshNow };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const PORT = Number(process.env.PORT ?? 8080);
  const HOST = process.env.K_SERVICE ? "0.0.0.0" : "127.0.0.1";
  const store = createStore(process.env);
  const { handler, refreshNow } = createRequestHandler({ env: process.env, store });

  if (!process.env.K_SERVICE) {
    const refreshMs = Number(process.env.RUN_INTERVAL_MINUTES ?? 15) * 60000;
    refreshNow().catch((err) => console.error("Refresh failed:", err?.message ?? err));
    setInterval(() => {
      refreshNow().catch((err) => console.error("Refresh failed:", err?.message ?? err));
    }, refreshMs).unref();
  }

  http.createServer(handler).listen(PORT, HOST, () => {
    console.log(`I-80 Donner Pass POC serving http://localhost:${PORT}/ (JSON: /i80-donner, store: ${store.mode})`);
  });
}
