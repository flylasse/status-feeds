import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { run } from "../src/index.js";
import { resolveLlm } from "../src/llm.js";

const SAMPLE_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../samples/2026-12-28",
);

function mockSampleAndLlm(handler) {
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

  globalThis.fetch = async (input, init) => {
    const url = String(input?.url ?? input);
    if (url.includes("/chat/completions") || url.includes("/v1/messages")) {
      return handler(url, init);
    }
    const match = map.find(([needle]) => url.includes(needle));
    if (!match) return new Response("not found", { status: 404 });
    return new Response(fs.readFileSync(path.join(SAMPLE_DIR, match[1]), "utf8"), { status: 200 });
  };
}

const sampleNow = () =>
  new Date(JSON.parse(fs.readFileSync(path.join(SAMPLE_DIR, "meta.json"), "utf8")).captured_at);

test("resolveLlm picks requested provider directly and returns null for none", () => {
  assert.equal(resolveLlm({}), null);
  assert.equal(resolveLlm({ LLM_PROVIDER: "none", GEMINI_API_KEY: "abc" }), null);
  const g = resolveLlm({ LLM_PROVIDER: "gemini", GEMINI_API_KEY: "g-key" });
  assert.equal(g.provider, "gemini");
  assert.equal(g.schemaMode, "json_schema");
  const l = resolveLlm({ LLM_PROVIDER: "lumo", LUMO_API_KEY: "l-key" });
  assert.equal(l.provider, "lumo");
  assert.equal(l.schemaMode, "prompt");
  assert.equal(l.model, "lumo-lite");
});

test("Google Gemini OpenAI-compatible request uses Bearer key, json_schema, and sets text_model", async () => {
  let seenUrl = "";
  let seenAuth = "";
  let seenBody = null;
  mockSampleAndLlm(async (url, init) => {
    seenUrl = url;
    seenAuth = init.headers.authorization;
    seenBody = JSON.parse(init.body);
    return new Response(
      JSON.stringify({
        choices: [{
          message: {
            content: JSON.stringify({
              headline: "I-80 open now; Blizzard Warning Tue-Fri",
              summary: "Open both ways now. Chains lifted Dec 27. Blizzard Tue-Fri.",
              commentary_now: "Open both ways; CHP semi hazard WB near Kingvale.",
              commentary_past_48h: "Chains lifted Dec 27 12:53 PM; +1.8 in SWE at CSL.",
              commentary_outlook: "Blizzard Tue 4 AM-Sat 4 AM (~72 in snow, 67 mph gusts): R-2/R-3 & closures likely.",
            }),
          },
        }],
        usage: { prompt_tokens: 1800, completion_tokens: 120 },
      }),
      { status: 200 },
    );
  });

  const { output, state } = await run({
    env: { LLM_PROVIDER: "gemini", GEMINI_API_KEY: "fake-gemini-key" },
    previous: null,
    now: sampleNow(),
  });
  assert.equal(seenUrl, "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions");
  assert.equal(seenAuth, "Bearer fake-gemini-key");
  assert.equal(seenBody.model, "gemini-3.5-flash-lite");
  assert.equal(seenBody.response_format.type, "json_schema");
  assert.equal(output.text_written_by, "language_model");
  assert.equal(output.text_model, "gemini/gemini-3.5-flash-lite");
  assert.equal(state.claude.usage.input_tokens, 1800);
});

test("Proton Lumo uses prompt-JSON mode, parses fenced JSON, and sets text_model", async () => {
  let seenUrl = "";
  let seenBody = null;
  mockSampleAndLlm(async (url, init) => {
    seenUrl = url;
    seenBody = JSON.parse(init.body);
    return new Response(
      JSON.stringify({
        choices: [{
          message: {
            content: "```json\n" + JSON.stringify({
              headline: "I-80 open now; major blizzard Tue-Fri",
              summary: "Open now. Chains lifted Dec 27. Major blizzard Tue-Fri.",
              commentary_now: "Caltrans open both ways; CHP hazard WB Kingvale.",
              commentary_past_48h: "Chains lifted Dec 27 after +1.8 in SWE at Donner Summit.",
              commentary_outlook: "Blizzard Warn Tue-Fri: heavy snow, 67 mph gusts, R-2/R-3 & closures likely.",
            }) + "\n```",
          },
        }],
        usage: { prompt_tokens: 1750, completion_tokens: 110 },
      }),
      { status: 200 },
    );
  });

  const { output } = await run({
    env: { LLM_PROVIDER: "lumo", LUMO_API_KEY: "fake-lumo-key" },
    previous: null,
    now: sampleNow(),
  });
  assert.equal(seenUrl, "https://lumo-api.proton.me/v1/chat/completions");
  assert.equal(seenBody.model, "lumo-lite");
  assert.equal(seenBody.response_format, undefined);
  assert.match(seenBody.messages[0].content, /Return ONLY a raw JSON object/);
  assert.equal(output.text_written_by, "language_model");
  assert.equal(output.text_model, "lumo/lumo-lite");
});

test("HTTP error never leaks API key and falls back to rules", async () => {
  const secret = "sk-super-secret-never-leak-12345";
  mockSampleAndLlm(async () => new Response(`bad key ${secret}`, { status: 401 }));
  const { output, state } = await run({
    env: { LLM_PROVIDER: "lumo", LUMO_API_KEY: secret },
    previous: null,
    now: sampleNow(),
  });
  assert.equal(output.text_written_by, "rules");
  assert.equal(output.text_model, null);
  assert.equal(state.claude.error.includes(secret), false);
});

test("switching LLM provider retries immediately after prior provider failure on same facts", async () => {
  const called = [];
  mockSampleAndLlm(async (url) => {
    called.push(url);
    if (url.includes("lumo-api.proton.me")) {
      return new Response("bad key", { status: 401 });
    }
    return new Response(
      JSON.stringify({
        choices: [{
          message: {
            content: JSON.stringify({
              headline: "I-80 open now; Blizzard Warning Tue-Fri",
              summary: "Open both ways now. Chains lifted Dec 27. Blizzard Tue-Fri.",
              commentary_now: "Open both ways; CHP semi hazard WB near Kingvale.",
              commentary_past_48h: "Chains lifted Dec 27 12:53 PM; +1.8 in SWE at CSL.",
              commentary_outlook: "Blizzard Tue 4 AM-Sat 4 AM (~72 in snow, 67 mph gusts): R-2/R-3 & closures likely.",
            }),
          },
        }],
        usage: { prompt_tokens: 1800, completion_tokens: 120 },
      }),
      { status: 200 },
    );
  });

  const t0 = sampleNow();
  const first = await run({
    env: { LLM_PROVIDER: "lumo", LUMO_API_KEY: "bad-lumo" },
    previous: null,
    now: t0,
  });
  assert.equal(first.output.text_written_by, "rules");

  const t1 = new Date(t0.getTime() + 60_000);
  const second = await run({
    env: { LLM_PROVIDER: "gemini", GEMINI_API_KEY: "good-gemini" },
    previous: first,
    now: t1,
  });
  assert.equal(called.length, 2);
  assert.equal(second.output.text_written_by, "language_model");
  assert.equal(second.output.text_model, "gemini/gemini-3.5-flash-lite");
  assert.equal(second.state.claude.provider_model, "gemini/gemini-3.5-flash-lite");
});
