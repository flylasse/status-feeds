// Local reliability probe for I-80 Donner Pass official sources (zero dependencies, Node 22+).
// Uses the exact same URLs, User-Agent, and error.cause formatting as the live service.
//   node scripts/probe-sources.js
//   node scripts/probe-sources.js --runs 12 --interval 300
//   node scripts/probe-sources.js --caltrans-only --sequential --out probe.json
import fs from "node:fs";
import { SOURCES } from "../src/config.js";
import { getText } from "../src/http.js";
import { pacificDay, toPacificIso } from "../src/time.js";

const USAGE = `Usage: node scripts/probe-sources.js [options]

Options:
  --runs <N>            Number of probe rounds (default: 6)
  --interval <seconds>  Wait time between rounds in seconds (default: 60)
  --timeout <ms>        Per-request timeout in ms (default: 15000)
  --caltrans-only       Probe only the 4 Caltrans endpoints
  --sequential          Fetch sequentially (250 ms gap) instead of in parallel
  --out <file>          Write full JSON stats to <file>
  --help                Show this help and exit`;

function parseArgs(argv) {
  const opts = {
    runs: 6,
    interval: 60,
    timeout: 15000,
    caltransOnly: false,
    sequential: false,
    out: null,
    help: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") opts.help = true;
    else if (arg === "--caltrans-only") opts.caltransOnly = true;
    else if (arg === "--sequential") opts.sequential = true;
    else if (arg === "--runs") opts.runs = Number(argv[++i]);
    else if (arg === "--interval") opts.interval = Number(argv[++i]);
    else if (arg === "--timeout") opts.timeout = Number(argv[++i]);
    else if (arg === "--out") opts.out = argv[++i];
    else throw new Error(`Unknown option: ${arg}`);
  }
  if (!Number.isInteger(opts.runs) || opts.runs < 1) throw new Error("--runs must be an integer >= 1");
  if (!Number.isFinite(opts.interval) || opts.interval < 0) throw new Error("--interval must be >= 0");
  if (!Number.isFinite(opts.timeout) || opts.timeout < 100) throw new Error("--timeout must be >= 100");
  if (opts.out !== null && (!opts.out || opts.out.startsWith("--"))) throw new Error("--out requires a file path");
  return opts;
}

function isoDateOffset(now, daysOffset) {
  return pacificDay(new Date(now.getTime() + daysOffset * 86400000));
}

function buildTargets(now, caltransOnly) {
  const caltrans = [
    { name: "caltrans_signs", group: "caltrans", url: SOURCES.caltransSigns },
    { name: "caltrans_cms", group: "caltrans", url: SOURCES.caltransCms },
    { name: "caltrans_lcs", group: "caltrans", url: SOURCES.caltransLcs },
    { name: "caltrans_road_text", group: "caltrans", url: SOURCES.caltransRoadText },
  ];
  if (caltransOnly) return caltrans;
  return [
    ...caltrans,
    { name: "chp_cad", group: "other", url: SOURCES.chpCad },
    { name: "nws_alerts", group: "other", url: SOURCES.nwsAlerts },
    { name: "nws_forecast_summit", group: "other", url: SOURCES.nwsForecastSummit },
    { name: "nws_forecast_truckee", group: "other", url: SOURCES.nwsForecastTruckee },
    { name: "nws_gridpoints_summit", group: "other", url: SOURCES.nwsGridpointsSummit },
    {
      name: "cdec_snow",
      group: "other",
      url: SOURCES.cdecSnow(isoDateOffset(now, -2), isoDateOffset(now, 1)),
    },
  ];
}

function sleepAbortable(ms, signal) {
  if (ms <= 0 || signal.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

async function probeOne(target, timeoutMs) {
  const started = Date.now();
  try {
    const body = await getText(target.url, { timeoutMs });
    return {
      name: target.name,
      group: target.group,
      ok: true,
      ms: Date.now() - started,
      bytes: Buffer.byteLength(body, "utf8"),
      error: null,
    };
  } catch (err) {
    return {
      name: target.name,
      group: target.group,
      ok: false,
      ms: Date.now() - started,
      bytes: 0,
      error: err?.message ?? String(err),
    };
  }
}

function summarize(targets, runs) {
  const byName = {};
  for (const t of targets) {
    const samples = runs.flatMap((r) => r.results.filter((x) => x.name === t.name));
    const okSamples = samples.filter((x) => x.ok);
    const okMs = okSamples.map((x) => x.ms);
    const errors = {};
    for (const s of samples) {
      if (!s.ok && s.error) errors[s.error] = (errors[s.error] ?? 0) + 1;
    }
    byName[t.name] = {
      group: t.group,
      ok: okSamples.length,
      total: samples.length,
      pct: samples.length ? Number(((okSamples.length / samples.length) * 100).toFixed(1)) : 0,
      min_ms: okMs.length ? Math.min(...okMs) : null,
      median_ms: median(okMs),
      max_ms: okMs.length ? Math.max(...okMs) : null,
      errors,
    };
  }

  const groupStats = (group) => {
    const items = runs.flatMap((r) => r.results.filter((x) => x.group === group));
    const ok = items.filter((x) => x.ok).length;
    return {
      ok,
      total: items.length,
      pct: items.length ? Number(((ok / items.length) * 100).toFixed(1)) : null,
    };
  };

  return {
    sources: byName,
    groups: {
      caltrans: groupStats("caltrans"),
      other: groupStats("other"),
    },
  };
}

function printSummary(summary, runCount) {
  console.log(`\nSummary (${runCount} completed run${runCount === 1 ? "" : "s"}):`);
  console.log(
    `${"Source".padEnd(23)} ${"OK".padStart(7)} ${"%".padStart(6)}  ${"min / med / max ms".padEnd(20)} Errors`,
  );
  console.log("-".repeat(80));
  for (const [name, s] of Object.entries(summary.sources)) {
    const ratio = `${s.ok}/${s.total}`.padStart(7);
    const pct = `${s.pct.toFixed(0)}%`.padStart(6);
    const timing =
      s.min_ms !== null
        ? `${s.min_ms} / ${s.median_ms} / ${s.max_ms}`.padEnd(20)
        : "-".padEnd(20);
    const errText = Object.entries(s.errors)
      .map(([msg, count]) => `${count}x ${msg}`)
      .join("; ");
    console.log(`${name.padEnd(23)} ${ratio} ${pct}  ${timing} ${errText}`);
  }
  const c = summary.groups.caltrans;
  const o = summary.groups.other;
  if (o.total > 0) {
    console.log(
      `\nCaltrans: ${c.ok}/${c.total} (${c.pct.toFixed(1)}%) vs. non-Caltrans: ${o.ok}/${o.total} (${o.pct.toFixed(1)}%)`,
    );
  } else {
    console.log(`\nCaltrans: ${c.ok}/${c.total} (${c.pct.toFixed(1)}%)`);
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(USAGE);
    return;
  }

  const startedAt = toPacificIso(new Date());
  const targets = buildTargets(new Date(), opts.caltransOnly);
  const runs = [];
  const abortController = new AbortController();

  const handleSigint = () => {
    if (!abortController.signal.aborted) {
      console.log("\nStopping early (SIGINT)...");
      abortController.abort();
    }
  };
  process.on("SIGINT", handleSigint);

  console.log(
    `Probing ${targets.length} sources: ${opts.runs} run(s), ${opts.interval}s interval, ${opts.sequential ? "sequential" : "parallel"}, ${opts.timeout}ms timeout.`,
  );

  for (let i = 1; i <= opts.runs; i += 1) {
    if (abortController.signal.aborted) break;
    const runAt = toPacificIso(new Date());
    let results;
    if (opts.sequential) {
      results = [];
      for (let j = 0; j < targets.length; j += 1) {
        if (abortController.signal.aborted) break;
        results.push(await probeOne(targets[j], opts.timeout));
        if (j < targets.length - 1) await sleepAbortable(250, abortController.signal);
      }
    } else {
      results = await Promise.all(targets.map((t) => probeOne(t, opts.timeout)));
    }
    if (!results.length) break;
    runs.push({ run: i, at: runAt, results });

    const okCount = results.filter((r) => r.ok).length;
    const ct = results.filter((r) => r.group === "caltrans");
    const ctOk = ct.filter((r) => r.ok).length;
    const okMs = results.filter((r) => r.ok).map((r) => r.ms);
    const range = okMs.length ? `${Math.min(...okMs)}–${Math.max(...okMs)}ms` : "n/a";
    console.log(
      `Run ${i}/${opts.runs} [${runAt}]: ${okCount}/${results.length} ok (caltrans ${ctOk}/${ct.length}, ${range})`,
    );
    for (const r of results) {
      if (!r.ok) {
        console.log(`  FAIL ${r.name} (${r.ms}ms): ${r.error}`);
      }
    }

    if (i < opts.runs && !abortController.signal.aborted) {
      await sleepAbortable(opts.interval * 1000, abortController.signal);
    }
  }

  process.removeListener("SIGINT", handleSigint);

  const summary = summarize(targets, runs);
  printSummary(summary, runs.length);

  if (opts.out) {
    const payload = {
      started_at: startedAt,
      finished_at: toPacificIso(new Date()),
      options: {
        runs: opts.runs,
        interval: opts.interval,
        timeout: opts.timeout,
        caltrans_only: opts.caltransOnly,
        sequential: opts.sequential,
      },
      runs,
      summary,
    };
    fs.writeFileSync(opts.out, JSON.stringify(payload, null, 2) + "\n", "utf8");
    console.log(`Saved JSON stats to ${opts.out}`);
  }
}

main().catch((err) => {
  console.error(err.message);
  console.error(USAGE);
  process.exit(1);
});
