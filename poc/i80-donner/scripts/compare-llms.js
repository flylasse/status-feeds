// Compare commentary side by side across direct LLM providers (default: gemini,lumo)
// using the saved Dec 28, 2026 Blizzard Warning sample (or --live).
//   node scripts/compare-llms.js
//   node scripts/compare-llms.js --providers gemini,lumo
//   node scripts/compare-llms.js --live --providers gemini,lumo
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { run } from "../src/index.js";
import { PROVIDERS } from "../src/llm.js";

const args = process.argv.slice(2);
const flagVal = (flag) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : null;
};
const isLive = args.includes("--live");
const sampleDir = flagVal("--sample")
  ?? path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../samples/2026-12-28");
const requested = (flagVal("--providers") ?? "gemini,lumo")
  .split(",")
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean);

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
    if (url.includes("/chat/completions") || url.includes("/v1/messages")) {
      return realFetch(input, init);
    }
    const match = map.find(([needle]) => url.includes(needle));
    if (!match) return new Response("not in sample", { status: 404 });
    return new Response(fs.readFileSync(path.join(dir, match[1]), "utf8"), { status: 200 });
  };
}

let now = new Date();
if (!isLive) {
  globalThis.fetch = createSampleFetch(sampleDir);
  const metaPath = path.join(sampleDir, "meta.json");
  if (fs.existsSync(metaPath)) {
    now = new Date(JSON.parse(fs.readFileSync(metaPath, "utf8")).captured_at);
  }
}

for (const name of requested) {
  const preset = PROVIDERS[name];
  if (!preset) {
    console.log(`\n## ${name}: unknown provider`);
    continue;
  }
  if (!process.env[preset.keyEnv]) {
    console.log(`\n## ${name}: skipped (${preset.keyEnv} not set)`);
    continue;
  }

  const started = Date.now();
  const { output, state } = await run({
    env: { ...process.env, LLM_PROVIDER: name },
    previous: null,
    now,
  });
  const elapsedMs = Date.now() - started;
  const usage = state.claude?.usage;
  const usageStr = usage
    ? `${usage.input_tokens ?? "?"} in / ${usage.output_tokens ?? "?"} out`
    : "usage n/a";
  const errNote = state.claude?.error ? ` (error: ${state.claude.error})` : "";

  console.log(`\n## ${name} (${output.text_model ?? preset.defaultModel}) — ${elapsedMs}ms — ${usageStr}${errNote}`);
  console.log(`text_written_by: ${output.text_written_by}`);
  console.log(`headline: ${output.headline}`);
  console.log(`now:      ${output.commentary.now}`);
  console.log(`past_48h: ${output.commentary.past_48h}`);
  console.log(`outlook:  ${output.commentary.outlook}`);
  console.log(`summary:  ${output.summary}`);
}
