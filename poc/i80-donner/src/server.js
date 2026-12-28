// Lightweight preview server for the I-80 Donner Pass POC.
//   GET /i80-donner  -> JSON Output with live age_minutes and stale mark
//   GET /            -> Dark-mode Android home-screen widget preview (4x2 and 4x3)
import http from "node:http";
import { readSettings } from "./config.js";
import { run, view } from "./index.js";

const PORT = Number(process.env.PORT ?? 8787);
const REFRESH_MS = Number(process.env.RUN_INTERVAL_MINUTES ?? 5) * 60000;
const settings = readSettings(process.env);
let latest = null;

async function refresh() {
  try {
    latest = await run({ env: process.env, previous: latest, now: new Date() });
  } catch (err) {
    console.error("Refresh failed:", err.message);
  }
}

await refresh();
setInterval(refresh, REFRESH_MS).unref();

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
  const accent = out.stale ? "#64748b" : STATUS_COLOR[out.status] ?? "#94a3b8";
  const rows = (out.outlook?.windows ?? [])
    .slice(0, 4)
    .map(
      (w) =>
        `<div class="day"><span>${esc(w.label)}</span><span>${esc(w.snow_in)}" · ${esc(w.max_gust_mph)}mph</span><span class="pill">${esc(w.risk.replace(/_/g, " "))}</span></div>`,
    )
    .join("");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>I-80 Donner Pass — Android Widget Preview</title>
<style>
  body { margin: 0; padding: 24px; background: #0f172a; color: #e2e8f0; font-family: system-ui, -apple-system, sans-serif; display: flex; flex-direction: column; gap: 20px; align-items: center; }
  .widget { width: 340px; background: #1e293b; border: 1px solid ${accent}66; border-radius: 22px; padding: 14px 16px; box-shadow: 0 12px 32px rgba(0,0,0,.45); }
  .head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
  .title { font-size: 12px; letter-spacing: .06em; text-transform: uppercase; color: #94a3b8; font-weight: 700; }
  .badge { font-size: 11px; font-weight: 800; color: #0f172a; background: ${accent}; padding: 2px 8px; border-radius: 999px; }
  .headline { font-size: 15px; font-weight: 700; margin-bottom: 10px; line-height: 1.25; }
  .section { margin-top: 8px; padding-top: 8px; border-top: 1px solid #334155; font-size: 12.5px; line-height: 1.35; color: #cbd5e1; }
  .label { font-size: 10px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: #64748b; display: block; margin-bottom: 2px; }
  .meta { margin-top: 10px; font-size: 11px; color: #64748b; display: flex; justify-content: space-between; }
  .day { display: grid; grid-template-columns: 78px 1fr auto; gap: 8px; font-size: 11.5px; padding: 3px 0; color: #cbd5e1; }
  .pill { font-size: 10px; color: #93c5fd; background: #0f172a; padding: 1px 6px; border-radius: 6px; }
  a { color: #38bdf8; }
</style>
</head>
<body>
  <div class="widget">
    <div class="head"><span class="title">I-80 Donner Pass · 4×2</span><span class="badge">${esc(out.status)}${out.stale ? " · STALE" : ""}</span></div>
    <div class="headline">${esc(out.headline)}</div>
    <div class="section"><span class="label">Now (Caltrans / CHP)</span>${esc(out.commentary.now)}</div>
    <div class="section"><span class="label">Past 48h</span>${esc(out.commentary.past_48h)}</div>
    <div class="section"><span class="label">Next Few Days (Expected)</span>${esc(out.commentary.outlook)}</div>
    <div class="meta"><span>Age: ${esc(out.age_minutes ?? "?")}m · ${esc(out.text_written_by)}</span><a href="/i80-donner">JSON</a></div>
  </div>
  <div class="widget">
    <div class="head"><span class="title">I-80 Forecast Risk · 4×3</span><span class="badge">${esc(out.outlook.overall_risk.replace(/_/g, " "))}</span></div>
    ${rows}
    <div class="meta"><span>EB ${esc(out.directions.eastbound.status)} · WB ${esc(out.directions.westbound.status)}</span><span>${out.sources.filter((s) => s.ok).length}/${out.sources.length} sources ok</span></div>
  </div>
</body>
</html>`;
}

http
  .createServer((req, res) => {
    if (req.method !== "GET") {
      res.writeHead(405, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: "Only GET is supported" }));
      return;
    }
    if (!latest) {
      res.writeHead(503, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: "No data yet" }));
      return;
    }
    const out = view(latest.output, new Date(), settings.staleMinutes);
    if (req.url?.startsWith("/i80-donner")) {
      res.writeHead(200, {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "public, max-age=60",
        "access-control-allow-origin": "*",
      });
      res.end(JSON.stringify(out, null, 2));
      return;
    }
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(renderPreview(out));
  })
  .listen(PORT, () => {
    console.log(`I-80 Donner Pass POC serving http://localhost:${PORT}/ (JSON: /i80-donner)`);
  });
