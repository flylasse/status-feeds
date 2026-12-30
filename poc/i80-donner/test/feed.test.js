import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { readSettings } from "../src/config.js";
import { buildStateChanges } from "../src/history.js";
import { run, view } from "../src/index.js";
import { problemWith } from "../src/prompt.js";
import { readX } from "../src/sources/x.js";

const SAMPLE_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../samples/2026-12-28",
);

function installSampleFetch(overrides = {}) {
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
    for (const [needle, handler] of Object.entries(overrides)) {
      if (url.includes(needle)) return handler(url, init);
    }
    const match = map.find(([needle]) => url.includes(needle));
    if (!match) return new Response("not found", { status: 404 });
    return new Response(fs.readFileSync(path.join(SAMPLE_DIR, match[1]), "utf8"), { status: 200 });
  };
}

test("State Changes diff consecutive Runs and prune outside 48h History Window", () => {
  const now = new Date("2026-12-28T20:00:00Z");
  const old = {
    occurred_at: "2026-12-25T10:00:00Z", // > 48h ago
    category: "Status",
    source_name: "caltrans_signs",
    summary: "old transition",
  };
  const res = buildStateChanges({
    previousSnapshot: {
      directions: {
        eastbound: { status: "CHAINS", chain_level: "R-2" },
        westbound: { status: "CHAINS", chain_level: "R-2" },
      },
      alerts: [{ id: "a1", event: "Winter Storm Watch" }],
      chp_incident_ids: [],
    },
    previousChanges: [old],
    current: {
      directions: {
        eastbound: { status: "OPEN", chain_level: null },
        westbound: { status: "OPEN", chain_level: null },
      },
      alerts: [{ id: "a2", event: "Blizzard Warning" }],
      chp_incidents: [],
      recent_sign_changes: [],
      cdec: null,
    },
    now,
    historyWindowHours: 48,
  });

  assert.equal(res.changes.some((c) => c.summary === "old transition"), false);
  assert.ok(res.changes.some((c) => c.summary.includes("I-80 EB: CHAINS (R-2) -> OPEN")));
  assert.ok(res.changes.some((c) => c.summary.includes("Issued: Blizzard Warning")));
  assert.ok(res.changes.some((c) => c.summary.includes("Ended/replaced: Winter Storm Watch")));
});

test("State Changes ignore small travel-time jitter and record spikes >= threshold", () => {
  const now = new Date("2026-12-28T20:00:00Z");
  const base = {
    previousSnapshot: {
      directions: {
        eastbound: { status: "OPEN", chain_level: null },
        westbound: { status: "OPEN", chain_level: null },
      },
      alerts: [],
      chp_incident_ids: [],
      travel_times: { "Crystal Springs|TRUCKEE": 35 },
    },
    previousChanges: [],
    now,
    historyWindowHours: 48,
    travelTimeChangeMinutes: 10,
  };

  const jitter = buildStateChanges({
    ...base,
    current: {
      directions: base.previousSnapshot.directions,
      alerts: [],
      chp_incidents: [],
      recent_sign_changes: [],
      cdec: null,
      travel_times: [{ place: "Crystal Springs", direction: "eastbound", destination: "TRUCKEE", minutes: 38 }],
    },
  });
  assert.equal(jitter.changes.length, 0);

  const spike = buildStateChanges({
    ...base,
    current: {
      directions: base.previousSnapshot.directions,
      alerts: [],
      chp_incidents: [],
      recent_sign_changes: [],
      cdec: null,
      travel_times: [{ place: "Crystal Springs", direction: "eastbound", destination: "TRUCKEE", minutes: 55 }],
    },
  });
  assert.equal(spike.changes.length, 1);
  assert.equal(spike.changes[0].summary, "I-80 EB travel time (Crystal Springs to TRUCKEE): 35 -> 55 min");
  assert.equal(spike.snapshot.travel_times["Crystal Springs|TRUCKEE"], 55);
});

test("Combined-query X reader uses one query, respects check interval and daily cap", async () => {
  const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    return new Response(
      JSON.stringify({
        data: [{ id: "101", author_id: "u1", created_at: "2026-12-28T20:00:00Z", text: "Chains lifted" }],
        includes: { users: [{ id: "u1", username: "TahoeWeather" }] },
        meta: { newest_id: "101" },
      }),
      { status: 200 },
    );
  };

  const now = new Date("2026-12-28T21:00:00Z");
  const r1 = await readX({ token: "test", state: null, now, maxPostsPerDay: 25, checkIntervalMinutes: 30 });
  assert.equal(calls.length, 1);
  assert.match(new URL(calls[0]).searchParams.get("query"), /from:TahoeWeather OR from:CaltransDist3/);
  assert.equal(r1.status, "ok");
  assert.equal(r1.state.posts.length, 1);

  // Within check interval -> cached, 0 extra HTTP requests
  const r2 = await readX({
    token: "test",
    state: r1.state,
    now: new Date("2026-12-28T21:10:00Z"),
    maxPostsPerDay: 25,
    checkIntervalMinutes: 30,
  });
  assert.equal(calls.length, 1);
  assert.equal(r2.status, "cached");

  // Over daily cap -> capped
  const r3 = await readX({
    token: "test",
    state: { ...r1.state, posts_today: 20, checked_at: "2026-12-28T19:00:00Z" },
    now: new Date("2026-12-28T22:00:00Z"),
    maxPostsPerDay: 25,
    checkIntervalMinutes: 30,
  });
  assert.equal(calls.length, 1);
  assert.equal(r3.status, "capped");
});

test("End-to-end sample replay produces compact commentary output and marks dead runs Stale", async () => {
  installSampleFetch();
  const capturedAt = new Date(JSON.parse(fs.readFileSync(path.join(SAMPLE_DIR, "meta.json"), "utf8")).captured_at);
  const { output } = await run({ env: {}, previous: null, now: capturedAt });
  const settings = readSettings({});

  assert.equal(output.feed, "i80-donner");
  assert.equal(output.status, "OPEN");
  assert.equal(output.text_written_by, "rules");
  assert.equal(output.outlook.overall_risk, "HIGH_CLOSURE_RISK");
  assert.ok(output.headline.length <= settings.headlineMaxChars);
  assert.ok(output.commentary.now.length <= settings.commentaryNowMaxChars);
  assert.ok(output.commentary.past_48h.length <= settings.commentaryPastMaxChars);
  assert.ok(output.commentary.outlook.length <= settings.commentaryOutlookMaxChars);
  assert.ok(output.summary.length <= settings.summaryMaxChars);
  assert.equal(output.sources.filter((s) => s.name !== "x").every((s) => s.ok), true);

  const fresh = view(output, capturedAt, settings.staleMinutes);
  assert.equal(fresh.stale, false);
  const stale = view(output, new Date(capturedAt.getTime() + 60 * 60000), settings.staleMinutes);
  assert.equal(stale.stale, true);
  assert.ok(stale.age_minutes >= 60);
});

test("Mock Claude answer is accepted when valid and rejected when contradicting CLOSED signs", async () => {
  const settings = readSettings({});
  const closedDirs = {
    eastbound: { status: "CLOSED", chain_level: null, text: "Closed at Kingvale" },
    westbound: { status: "OPEN", chain_level: null, text: "Open" },
  };
  assert.ok(
    problemWith(
      {
        headline: "I-80 open both ways",
        summary: "All clear over Donner Pass.",
        commentary_now: "Open both ways right now.",
        commentary_past_48h: "No changes.",
        commentary_outlook: "Clear.",
      },
      closedDirs,
      settings,
    ),
  );

  // End-to-end mock rejecting hostile prompt-injected Claude response back to Plain Text
  installSampleFetch({
    "/v1/messages": async () =>
      new Response(
        JSON.stringify({
          stop_reason: "end_turn",
          content: [{
            type: "text",
            text: JSON.stringify({
              headline: "",
              summary: "bad",
              commentary_now: "bad",
              commentary_past_48h: "bad",
              commentary_outlook: "bad",
            }),
          }],
        }),
        { status: 200 },
      ),
  });
  const capturedAt = new Date(JSON.parse(fs.readFileSync(path.join(SAMPLE_DIR, "meta.json"), "utf8")).captured_at);
  const { output } = await run({
    env: { ANTHROPIC_API_KEY: "test-key" },
    previous: null,
    now: capturedAt,
  });
  assert.equal(output.text_written_by, "rules");
  assert.equal(output.status, "OPEN");
});

test("All 4 Caltrans failures fall back cleanly to CHP CAD and report degraded quality", async () => {
  const chpXml = `<?xml version="1.0" ?>\r\n<State><Center ID = "SAHB">\r\n` +
    `<Dispatch ID = "TKCC">\r\n` +
    `<Log ID = "261229TK0022"><LogTime>"Dec 29 2026  5:51AM"</LogTime><LogType>"CHAINS-Chain Control"</LogType>` +
    `<Location>"10475 Pioneer Trl"</Location><LocationDesc>""</LocationDesc><Area>"Truckee"</Area><LATLON>""</LATLON>` +
    `<LogDetails>` +
    `<details><DetailTime>"Dec 29 2026  1:24PM"</DetailTime><IncidentDetail>"[28] ^80 EB TRUCKS BEING TURNED AT APPLEGATE"</IncidentDetail></details>` +
    `<details><DetailTime>"Dec 29 2026  5:51AM"</DetailTime><IncidentDetail>"[4] ^80 WB R2 TRUCKEE TO DRUM FOREBAY"</IncidentDetail></details>` +
    `</LogDetails></Log>\r\n` +
    `<Log ID = "261229TK0019"><LogTime>"Dec 29 2026  7:40AM"</LogTime><LogType>"SNOW Information"</LogType>` +
    `<Location>"Eb Jwo Blue Canyon"</Location><LocationDesc>""</LocationDesc><Area>"Gold Run"</Area><LATLON>""</LATLON>` +
    `<LogDetails>` +
    `<details><DetailTime>"Dec 29 2026 10:14AM"</DetailTime><IncidentDetail>"[6] 70-S1 MOVING CHAIN CONTROL EB UP TO CISCO"</IncidentDetail></details>` +
    `</LogDetails></Log>\r\n` +
    `</Dispatch></Center></State>`;

  const failCaltrans = async () => {
    throw new TypeError("fetch failed");
  };
  installSampleFetch({
    "ccStatusD03.json": failCaltrans,
    "cmsStatusD03.json": failCaltrans,
    "lcsStatusD03.json": failCaltrans,
    "roadnumber=80": failCaltrans,
    "sa.xml": async () => new Response(chpXml, { status: 200 }),
  });

  const now = new Date("2026-12-29T21:00:00-08:00");
  const { output } = await run({ env: {}, previous: null, now });

  assert.equal(output.status, "CHAINS");
  assert.equal(output.status_source, "chp_cad_fallback");
  assert.equal(output.data_quality, "degraded");
  assert.match(output.data_quality_note, /Caltrans unreachable \(4\/4 failed\)/);
  assert.match(output.data_quality_note, /CHP log/);
  assert.deepEqual(
    output.failed_sources.sort(),
    ["caltrans_cms", "caltrans_lcs", "caltrans_road_text", "caltrans_signs"],
  );
  assert.equal(output.directions.eastbound.status, "CHAINS");
  assert.equal(output.directions.westbound.status, "CHAINS");
  assert.equal(output.directions.westbound.chain_level, "R-2");
  assert.match(output.commentary.now, /Caltrans unavailable/);

  const v = view(output, now, 20);
  assert.equal(v.checked_age_minutes, 0);
  assert.equal(v.stale, false);
});

test("Both Caltrans and CHP failing reports UNKNOWN with poor data quality", async () => {
  const fail = async () => {
    throw new TypeError("fetch failed");
  };
  installSampleFetch({
    "ccStatusD03.json": fail,
    "cmsStatusD03.json": fail,
    "lcsStatusD03.json": fail,
    "roadnumber=80": fail,
    "sa.xml": fail,
  });

  const now = new Date("2026-12-29T21:00:00-08:00");
  const { output } = await run({ env: {}, previous: null, now });

  assert.equal(output.status, "UNKNOWN");
  assert.equal(output.status_source, "none");
  assert.equal(output.data_quality, "poor");
  assert.match(output.data_quality_note, /Caltrans and CHP unavailable/);
  assert.match(output.headline, /poor data/i);

  const v = view(output, now, 20);
  assert.equal(v.checked_age_minutes, 0);
  assert.equal(v.stale, false);
});

test("State Changes skip UNKNOWN outage churn and fallback chain_level drops", () => {
  const now = new Date("2026-12-29T21:00:00-08:00");
  const prevSnap = {
    directions: {
      eastbound: { status: "CHAINS", chain_level: "R-2" },
      westbound: { status: "CHAINS", chain_level: "R-2" },
    },
    alerts: [],
    chp_incident_ids: [],
    travel_times: {},
  };

  const duringOutage = buildStateChanges({
    previousSnapshot: prevSnap,
    previousChanges: [],
    current: {
      directions: {
        eastbound: { status: "UNKNOWN", chain_level: null },
        westbound: { status: "UNKNOWN", chain_level: null },
      },
      status_source: "none",
      alerts: [],
      chp_incidents: [],
      recent_sign_changes: [],
      cdec: null,
    },
    now,
    historyWindowHours: 48,
  });
  assert.equal(duringOutage.changes.length, 0);
  assert.deepEqual(duringOutage.snapshot.directions.eastbound, { status: "CHAINS", chain_level: "R-2" });

  const fallbackPartial = buildStateChanges({
    previousSnapshot: prevSnap,
    previousChanges: [],
    current: {
      directions: {
        eastbound: { status: "CHAINS", chain_level: null },
        westbound: { status: "CHAINS", chain_level: "R-2" },
      },
      status_source: "chp_cad_fallback",
      alerts: [],
      chp_incidents: [],
      recent_sign_changes: [],
      cdec: null,
    },
    now,
    historyWindowHours: 48,
  });
  assert.equal(fallbackPartial.changes.length, 0);
});
