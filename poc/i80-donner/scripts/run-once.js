// CLI runner for the I-80 Donner Pass POC.
//   node scripts/run-once.js                         live JSON
//   node scripts/run-once.js --card                  compact card view (alias: --widget)
//   node scripts/run-once.js --state .state.json     persist 48h State Changes across runs
//   node scripts/run-once.js --sample samples/2026-12-28 --card
//   node scripts/run-once.js --save-sample samples/2026-12-28
import fs from "node:fs";
import path from "node:path";
import { SOURCES } from "../src/config.js";
import { run, view } from "../src/index.js";
import { isPrivateLine } from "../src/sources/chp.js";
import { readSettings } from "../src/config.js";

const args = process.argv.slice(2);
const flagVal = (flag) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : null;
};
const hasFlag = (flag) => args.includes(flag);

const sampleDir = flagVal("--sample");
const saveSampleDir = flagVal("--save-sample");
const statePath = flagVal("--state");
const llmProvider = flagVal("--llm");
const llmModel = flagVal("--model");
const asCard = hasFlag("--card") || hasFlag("--widget");

function createSampleFetch(dir) {
  const map = [
    ["ccStatusD03.json", "signs.json"],
    ["cmsStatusD03.json", "cms.json"],
    ["lcsStatusD03.json", "lcs.json"],
    ["roadnumber=80", "road-80.html"],
    ["sa.xml", "chp.xml"],
    ["alerts/active", "alerts.json"],
    ["STO/87,93/forecast", "forecast-summit.json"],
    ["REV/31,100/forecast", "forecast-truckee.json"],
    ["STO/87,93", "gridpoints-summit.json"],
    ["AFD/locations/STO", "afd-sto-list.json"],
    ["AFD/locations/REV", "afd-rev-list.json"],
    ["afd-sto-latest", "afd-sto.json"],
    ["afd-rev-latest", "afd-rev.json"],
    ["JSONDataServlet", "cdec.json"],
  ];

  const realFetch = globalThis.fetch;
  return async (input, init) => {
    const url = String(input?.url ?? input);
    if (llmProvider && (url.includes("/chat/completions") || url.includes("/v1/messages"))) {
      return realFetch(input, init);
    }
    const match = map.find(([needle]) => url.includes(needle));
    if (!match) return new Response("not in sample", { status: 404 });
    const file = path.join(dir, match[1]);
    if (!fs.existsSync(file)) return new Response("missing sample file", { status: 404 });
    const body = fs.readFileSync(file, "utf8");
    return new Response(body, { status: 200 });
  };
}

function sanitizeChpXml(raw) {
  const keptLogs = [];
  for (const centerId of ["TKCC", "SACC"]) {
    const re = new RegExp(`<Dispatch\\s+ID\\s*=\\s*"${centerId}"[^>]*>([\\s\\S]*?)</Dispatch>`, "i");
    const block = re.exec(raw)?.[1] ?? "";
    const logs = [];
    for (const m of block.matchAll(/<Log\s+ID\s*=\s*"([^"]+)"[^>]*>([\s\S]*?)<\/Log>/gi)) {
      const log = m[0];
      if (!/I80|I-80|EB\s*80|WB\s*80|CHAINS|CLOSURE/i.test(log)) continue;
      if (!/Truckee|Gold Run|Auburn/i.test(log)) continue;
      if (/Eureka Rd|Roseville|Rocklin|Sr65|Douglas|Sunset Blvd|Pfe Rd|Francisco Dr/i.test(log)) continue;
      // Drop unit dispatch elements and private lines before saving publicly
      let cleaned = log.replace(/<units>[\s\S]*?<\/units>/gi, "");
      cleaned = cleaned.replace(/<details>[\s\S]*?<\/details>/gi, (detail) =>
        isPrivateLine(detail) ? "" : detail,
      );
      logs.push(cleaned);
    }
    keptLogs.push(`<Dispatch ID = "${centerId}">\n${logs.join("\n")}\n</Dispatch>`);
  }
  return `<?xml version="1.0" ?>\n<State><Center ID = "SAHB">\n${keptLogs.join("\n")}\n</Center></State>\n`;
}

async function saveSample(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const ua = { "user-agent": "status-feeds-poc/0.1 (I-80 Donner Pass monitor)" };
  const grab = async (url) => {
    const r = await fetch(url, { headers: ua, signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(`${url} -> HTTP ${r.status}`);
    return r.text();
  };

  const now = new Date();
  const d = (offset) => new Date(now.getTime() + offset * 86400000).toISOString().slice(0, 10);

  const signs = JSON.parse(await grab(SOURCES.caltransSigns));
  signs.data = signs.data.filter(({ cc }) => cc.location?.route === "I-80");
  fs.writeFileSync(path.join(dir, "signs.json"), JSON.stringify(signs, null, 2));

  const cms = JSON.parse(await grab(SOURCES.caltransCms));
  cms.data = cms.data.filter(({ cms: c }) => c.location?.route === "I-80");
  fs.writeFileSync(path.join(dir, "cms.json"), JSON.stringify(cms, null, 2));

  const lcs = JSON.parse(await grab(SOURCES.caltransLcs));
  lcs.data = lcs.data.filter(({ lcs: l }) => l.location?.begin?.beginRoute === "I-80");
  fs.writeFileSync(path.join(dir, "lcs.json"), JSON.stringify(lcs, null, 2));

  fs.writeFileSync(path.join(dir, "road-80.html"), await grab(SOURCES.caltransRoadText));
  fs.writeFileSync(path.join(dir, "chp.xml"), sanitizeChpXml(await grab(SOURCES.chpCad)));
  fs.writeFileSync(path.join(dir, "alerts.json"), await grab(SOURCES.nwsAlerts));
  fs.writeFileSync(path.join(dir, "forecast-summit.json"), await grab(SOURCES.nwsForecastSummit));
  fs.writeFileSync(path.join(dir, "forecast-truckee.json"), await grab(SOURCES.nwsForecastTruckee));
  fs.writeFileSync(path.join(dir, "gridpoints-summit.json"), await grab(SOURCES.nwsGridpointsSummit));

  const stoList = JSON.parse(await grab(SOURCES.nwsAfdListSto));
  const revList = JSON.parse(await grab(SOURCES.nwsAfdListRev));
  const stoProd = await grab(stoList["@graph"][0]["@id"]);
  const revProd = await grab(revList["@graph"][0]["@id"]);
  fs.writeFileSync(path.join(dir, "afd-sto-list.json"), JSON.stringify({ "@graph": [{ "@id": "https://api.weather.gov/products/afd-sto-latest" }] }, null, 2));
  fs.writeFileSync(path.join(dir, "afd-rev-list.json"), JSON.stringify({ "@graph": [{ "@id": "https://api.weather.gov/products/afd-rev-latest" }] }, null, 2));
  fs.writeFileSync(path.join(dir, "afd-sto.json"), stoProd);
  fs.writeFileSync(path.join(dir, "afd-rev.json"), revProd);
  fs.writeFileSync(path.join(dir, "cdec.json"), await grab(SOURCES.cdecSnow(d(-2), d(1))));
  fs.writeFileSync(path.join(dir, "meta.json"), JSON.stringify({ captured_at: now.toISOString() }, null, 2));
  console.log(`Saved sanitized sample to ${dir}`);
}

function printWidget(out) {
  const okCount = out.sources.filter((s) => s.ok).length;
  const totalCount = out.sources.length;
  console.log("┌────────────────────────────────────────────────────────────────┐");
  console.log(`│ I-80 DONNER PASS  [${out.status}]${out.stale ? " [STALE]" : ""}  ${out.age_minutes ?? "?"}m old  (${okCount}/${totalCount} src)`.padEnd(65) + "│");
  console.log("├────────────────────────────────────────────────────────────────┤");
  console.log(`│ ${out.headline}`.slice(0, 64).padEnd(65) + "│");
  console.log("├────────────────────────────────────────────────────────────────┤");
  for (const [label, text] of [
    ["NOW", out.commentary.now],
    ["48H", out.commentary.past_48h],
    ["NXT", out.commentary.outlook],
  ]) {
    const words = `${label}: ${text}`.split(/\s+/);
    let line = "";
    for (const w of words) {
      if ((line + " " + w).trim().length > 62) {
        console.log(`│ ${line}`.padEnd(65) + "│");
        line = "     " + w;
      } else {
        line = (line ? line + " " : "") + w;
      }
    }
    if (line) console.log(`│ ${line}`.padEnd(65) + "│");
  }
  console.log("├────────────────────────────────────────────────────────────────┤");
  const modelLabel = out.text_model ? ` (${out.text_model})` : "";
  console.log(`│ Text: ${out.text_written_by}${modelLabel} | Risk: ${out.outlook.overall_risk}`.slice(0, 64).padEnd(65) + "│");
  console.log("└────────────────────────────────────────────────────────────────┘");
  const bad = out.sources.filter((s) => !s.ok);
  if (bad.length) {
    console.log("Sources off/error:", bad.map((s) => `${s.name} (${s.error})`).join(", "));
  }
}

if (saveSampleDir) {
  await saveSample(saveSampleDir);
  process.exit(0);
}

let now = new Date();
if (sampleDir) {
  globalThis.fetch = createSampleFetch(sampleDir);
  const metaPath = path.join(sampleDir, "meta.json");
  if (fs.existsSync(metaPath)) {
    now = new Date(JSON.parse(fs.readFileSync(metaPath, "utf8")).captured_at);
  }
}

const previous =
  statePath && fs.existsSync(statePath)
    ? JSON.parse(fs.readFileSync(statePath, "utf8"))
    : null;

const env = sampleDir
  ? (llmProvider
    ? { ...process.env, LLM_PROVIDER: llmProvider, ...(llmModel && { LLM_MODEL: llmModel }), X_BEARER_TOKEN: "" }
    : {})
  : {
      ...process.env,
      ...(llmProvider && { LLM_PROVIDER: llmProvider }),
      ...(llmModel && { LLM_MODEL: llmModel }),
    };
const settings = readSettings(env);
const record = await run({ env, previous, now });

if (statePath && !sampleDir) {
  fs.writeFileSync(statePath, JSON.stringify(record, null, 2));
}

const out = view(record.output, now, settings.staleMinutes);
if (asCard) printWidget(out);
else console.log(JSON.stringify(out, null, 2));
