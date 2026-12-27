// Whole runs of the feed. Claude and X are played by small stand-ins here, so
// these tests show how the feed treats their answers, not what they would say.
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { afterEach, test } from "node:test";
import { replay, sampleTime } from "../scripts/replay.js";
import { tahoeRoads } from "../src/feeds/tahoe-roads/index.js";
import worker from "../src/worker.js";

const folder = fileURLToPath(new URL("../samples/2026-12-27T1052", import.meta.url));
const start = sampleTime(folder);
const later = (minutes) => new Date(start.getTime() + minutes * 60000);
const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

function stage({ changes = {}, claude, x } = {}) {
  const calls = { claude: [], x: [] };
  const saved = replay(folder, changes);
  globalThis.fetch = async (input, init) => {
    const url = String(input?.url ?? input);
    if (url.includes("/v1/messages")) {
      calls.claude.push(JSON.parse(init.body));
      const answer = claude(calls.claude.length);
      if (answer instanceof Response) return answer;
      return Response.json({
        id: "msg_test", type: "message", role: "assistant", model: "stand-in", stop_reason: answer.stop ?? "end_turn",
        content: [{ type: "text", text: JSON.stringify(answer) }], usage: { input_tokens: 1, output_tokens: 1 },
      });
    }
    if (url.startsWith("https://api.x.com/")) {
      calls.x.push({ url: new URL(url), auth: new Headers(init.headers).get("authorization") });
      return Response.json(x(new URL(url)));
    }
    return saved(input);
  };
  return calls;
}
const run = (env = {}, previous = null, now = start) => tahoeRoads.run({ env, previous, now });
const good = { headline: "Chains on both passes", summary: "Test text written by a stand-in.", disagreement: "" };
const KEY = { ANTHROPIC_API_KEY: "test", CLAUDE_MODEL: "test-model" };

test("without keys the feed works and says who wrote the summary", async () => {
  stage();
  const { output } = await run();
  assert.equal(output.status, "CHAINS");
  assert.equal(output.summary_by, "rules");
  assert.equal(output.data_timestamp, "2026-12-27T10:52:02-08:00");
  assert.equal(output.sources.find((s) => s.name === "x").error, "off, no key");
});

test("a closure on the Caltrans page that no sign shows becomes CHECK", async () => {
  stage({ changes: { "road-50.html": (h) => h.replace(/Chains are required .*?\(El Dorado Co\)/, "Is closed from Meyers to Twin Bridges (El Dorado Co) - Due to a rock slide") } });
  const { output } = await run();
  assert.equal(output.roads.us50.eastbound.status, "CHECK");
  assert.equal(output.roads.i80.eastbound.status, "CHAINS");
  assert.equal(output.status, "CHECK");
});

test("one dead source doesn't stop the others", async () => {
  stage({ changes: { "chp.xml": "down", "alerts.json": "down" } });
  const { output } = await run();
  assert.equal(output.status, "CHAINS");
  assert.deepEqual(output.sources.filter((s) => !s.ok).map((s) => s.name).sort(), ["chp_log", "weather_alerts", "x"]);
});

test("lost signs keep their old time, then turn UNKNOWN", async () => {
  stage();
  const first = await run();
  stage({ changes: { "signs.json": "down" } });
  const soon = await run({}, first, later(25));
  assert.equal(soon.output.status, "CHAINS");
  assert.equal(soon.output.data_timestamp, first.output.data_timestamp);
  assert.equal(tahoeRoads.view(soon.output, later(25)).stale, true);
  const lost = await run({}, soon, later(90));
  assert.equal(lost.output.status, "UNKNOWN");
  assert.equal(tahoeRoads.view(lost.output, later(90)).stale, true);
});

test("Claude writes the text once, and again only when the roads change", async () => {
  const calls = stage({ claude: () => good });
  const first = await run(KEY);
  assert.equal(first.output.summary_by, "claude");
  assert.equal(first.output.headline, good.headline);
  assert.equal(calls.claude[0].model, "test-model");
  assert.equal(calls.claude[0].output_config.format.type, "json_schema");
  const second = await run(KEY, first, later(5));
  assert.equal(second.output.summary_by, "claude");
  assert.equal(calls.claude.length, 1, "nothing changed, so no second call");

  const changed = stage({ claude: () => good, changes: { "signs.json": (t) => t.replaceAll('"R-2"', '"R-3"') } });
  const third = await run(KEY, second, later(10));
  assert.equal(changed.claude.length, 1);
  assert.equal(third.output.roads.i80.eastbound.chain_level, "R-3");
});

test("a new CHP incident alone waits 15 minutes before Claude is asked", async () => {
  stage({ claude: () => good });
  const first = await run(KEY);
  const calls = stage({ claude: () => good, changes: { "chp.xml": (t) => t.replace("261227TK0054", "261227TK0099") } });
  const early = await run(KEY, first, later(5));
  assert.equal(calls.claude.length, 0);
  await run(KEY, early, later(15));
  assert.equal(calls.claude.length, 1);
});

test("bad answers, errors and the daily limit all fall back to the plain summary", async () => {
  const cases = [
    () => new Response("{}", { status: 400 }),
    () => ({ ...good, stop: "refusal" }),
    () => ({ ...good, summary: "" }),
  ];
  for (const claude of cases) {
    stage({ claude });
    assert.equal((await run(KEY)).output.summary_by, "rules");
  }
  stage({ claude: () => good, changes: { "signs.json": (t) => t.replace('"R-2"', '"RC"') } });
  assert.equal((await run(KEY)).output.summary_by, "rules", "text that leaves out a closure is not used");
  const limited = stage({ claude: () => good });
  assert.equal((await run({ ...KEY, CLAUDE_MAX_CALLS_PER_DAY: "0" })).output.summary_by, "rules");
  assert.equal(limited.claude.length, 0);
});

test("X asks only for new posts, stops at its limit, and posts are not republished", async () => {
  const x = (url) => ({
    data: [{ id: "100", text: "STAND-IN POST", created_at: "2026-12-27T18:30:00Z" }], meta: { newest_id: "100", result_count: 1 },
    account: url.searchParams.get("query"),
  });
  const env = { ...KEY, X_BEARER_TOKEN: "x-test", X_MAX_POSTS_PER_DAY: "60" };
  const calls = stage({ claude: () => good, x });
  const first = await run(env);
  assert.equal(calls.x.length, 4);
  assert.equal(calls.x[0].auth, "Bearer x-test");
  assert.ok(calls.x[0].url.searchParams.has("start_time"));
  assert.match(calls.claude[0].messages[0].content, /STAND-IN POST/, "Claude sees the posts");
  assert.ok(!JSON.stringify(first.output).includes("STAND-IN POST"), "the public JSON does not carry them");
  await run(env, first, later(5));
  assert.equal(calls.x[4].url.searchParams.get("since_id"), "100");
  const capped = stage({ claude: () => good, x });
  const out = await run({ ...env, X_MAX_POSTS_PER_DAY: "12" });
  assert.equal(capped.x.length, 3, "a full page must still fit under the limit");
  assert.match(out.output.sources.find((s) => s.name === "x").error, /limit/);
});

test("the worker saves on the timer and serves the address", async () => {
  stage();
  const saved = new Map();
  const env = { STORE: { get: async (k) => (saved.has(k) ? JSON.parse(saved.get(k)) : null), put: async (k, v) => void saved.set(k, v) } };
  const ask = (path, init) => worker.fetch(new Request(`https://example.test${path}`, init), env);
  assert.equal((await ask("/tahoe-roads")).status, 503);
  await worker.scheduled({ scheduledTime: start.getTime() }, env);
  const response = await ask("/tahoe-roads");
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.feed, "tahoe-roads");
  assert.equal(typeof body.age_minutes, "number");
  assert.equal(body.state, undefined, "internal state stays private");
  assert.equal((await ask("/nope")).status, 404);
  assert.equal((await ask("/tahoe-roads", { method: "POST" })).status, 405);
});
