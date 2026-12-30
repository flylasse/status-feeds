import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";
import {
  effectiveStaleMinutes,
  isDaytime,
  isPastStopAfter,
  pacificHour,
  readScheduleConfig,
} from "../src/schedule.js";
import { createRequestHandler } from "../src/server.js";

function createMemoryStore() {
  const map = new Map();
  return {
    mode: "memory",
    async load(id) {
      return map.get(id) ?? null;
    },
    async save(id, val) {
      map.set(id, val);
    },
  };
}

async function withServer(handler, fn) {
  const server = http.createServer(handler);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  try {
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test("schedule helpers respect Pacific 4am-9pm daytime window and Jan 3 2027 cutoff", () => {
  const cfg = readScheduleConfig({
    POC_STOP_AFTER: "2027-01-03T23:59:59-08:00",
  });

  const nightEarly = new Date("2026-12-29T03:59:00-08:00");
  const dayStart = new Date("2026-12-29T04:00:00-08:00");
  const dayEnd = new Date("2026-12-29T20:59:00-08:00");
  const nightStart = new Date("2026-12-29T21:00:00-08:00");
  const nightLate = new Date("2026-12-29T23:30:00-08:00");

  assert.equal(pacificHour(nightEarly), 3);
  assert.equal(isDaytime(nightEarly, cfg), false);
  assert.equal(effectiveStaleMinutes(nightEarly, cfg, 20), 135);

  assert.equal(pacificHour(dayStart), 4);
  assert.equal(isDaytime(dayStart, cfg), true);
  assert.equal(effectiveStaleMinutes(dayStart, cfg, 20), 45);

  assert.equal(pacificHour(dayEnd), 20);
  assert.equal(isDaytime(dayEnd, cfg), true);

  assert.equal(pacificHour(nightStart), 21);
  assert.equal(isDaytime(nightStart, cfg), false);
  assert.equal(effectiveStaleMinutes(nightStart, cfg, 20), 135);

  assert.equal(pacificHour(nightLate), 23);
  assert.equal(isDaytime(nightLate, cfg), false);

  assert.equal(isPastStopAfter(new Date("2027-01-03T23:59:58-08:00"), cfg), false);
  assert.equal(isPastStopAfter(new Date("2027-01-04T00:00:00-08:00"), cfg), true);
});

test("server routes enforce OIDC auth, serve JSON, and skip refresh after POC cutoff", async () => {
  const store = createMemoryStore();
  let calls = 0;
  let currentNow = new Date("2026-12-29T10:00:00-08:00");

  const sampleRecord = (now) => ({
    output: {
      feed: "i80-donner",
      title: "I-80 Donner Pass",
      status: "OPEN",
      headline: "I-80 open both directions",
      summary: "All clear.",
      text_written_by: "language_model",
      text_model: "lumo/lumo-lite",
      commentary: { now: "Open.", past_48h: "No changes.", outlook: "Clear." },
      data_time: now.toISOString(),
      checked_at: now.toISOString(),
      directions: { eastbound: { status: "OPEN" }, westbound: { status: "OPEN" } },
      outlook: { overall_risk: "low", windows: [] },
      sources: [{ name: "caltrans_signs", ok: true }],
    },
    state: { changes: [] },
  });

  const { handler } = createRequestHandler({
    env: {
      SCHEDULER_SA_EMAIL: "scheduler@example-project.iam.gserviceaccount.com",
      POC_STOP_AFTER: "2027-01-03T23:59:59-08:00",
    },
    store,
    runFn: async ({ now }) => {
      calls += 1;
      return sampleRecord(now);
    },
    verifyOidcFn: async (token) => {
      if (token === "good") {
        return {
          email: "scheduler@example-project.iam.gserviceaccount.com",
          email_verified: true,
        };
      }
      if (token === "wrong") {
        return { email: "other@example.com", email_verified: true };
      }
      throw new Error("bad token");
    },
    nowFn: () => currentNow,
  });

  await withServer(handler, async (base) => {
    const h = await fetch(`${base}/health`);
    assert.equal(h.status, 200);
    assert.deepEqual(await h.json(), { ok: true, store: "memory" });

    assert.equal((await fetch(`${base}/tasks/refresh`, { method: "POST" })).status, 401);
    assert.equal(
      (await fetch(`${base}/tasks/refresh`, {
        method: "POST",
        headers: { authorization: "Bearer bad" },
      })).status,
      401,
    );
    assert.equal(
      (await fetch(`${base}/tasks/refresh`, {
        method: "POST",
        headers: { authorization: "Bearer wrong" },
      })).status,
      403,
    );
    assert.equal(calls, 0);

    const okRefresh = await fetch(`${base}/tasks/refresh`, {
      method: "POST",
      headers: { authorization: "Bearer good" },
    });
    assert.equal(okRefresh.status, 200);
    const refreshBody = await okRefresh.json();
    assert.equal(refreshBody.ok, true);
    assert.equal(refreshBody.skipped, false);
    assert.equal(calls, 1);

    const feed = await fetch(`${base}/i80-donner`);
    assert.equal(feed.status, 200);
    const body = await feed.json();
    assert.equal(body.status, "OPEN");
    assert.equal(body.stale, false);
    assert.equal(body.text_model, "lumo/lumo-lite");

    const preview = await fetch(`${base}/`);
    assert.equal(preview.status, 200);
    const html = await preview.text();
    assert.match(html, /I-80 Donner Pass/);
    assert.doesNotMatch(html, /Cloud Run|Firestore/i);

    currentNow = new Date("2027-01-04T00:05:00-08:00");
    const afterCutoff = await fetch(`${base}/tasks/refresh`, {
      method: "POST",
      headers: { authorization: "Bearer good" },
    });
    assert.equal(afterCutoff.status, 200);
    const cutoffBody = await afterCutoff.json();
    assert.equal(cutoffBody.skipped, true);
    assert.equal(cutoffBody.reason, "poc_window_ended");
    assert.equal(calls, 1);
  });
});

test("preview HTML renders PARTIAL and POOR DATA badges, banners, and Checked age without stack names", async () => {
  const store = createMemoryStore();
  const now = new Date("2026-12-29T21:00:00-08:00");
  await store.save("i80-donner", {
    output: {
      feed: "i80-donner",
      title: "I-80 Donner Pass",
      status: "CHAINS",
      data_quality: "degraded",
      data_quality_note: "Caltrans unreachable (4/4 failed); road status from CHP log (Dec 29, 1:24 PM)",
      headline: "I-80 chains both ways",
      text_written_by: "rules",
      commentary: { now: "CHP fallback.", past_48h: "No changes.", outlook: "Snow." },
      data_time: "2026-12-29T13:24:00-08:00",
      checked_at: now.toISOString(),
      directions: {
        eastbound: { status: "CHAINS", chain_level: null },
        westbound: { status: "CHAINS", chain_level: "R-2" },
      },
      outlook: { overall_risk: "HIGH_CLOSURE_RISK", windows: [] },
      sources: [
        { name: "caltrans_signs", ok: false },
        { name: "chp_cad", ok: true },
        { name: "x", ok: false, error: "off, no key" },
      ],
    },
    state: {},
  });

  const { handler } = createRequestHandler({
    env: {},
    store,
    nowFn: () => now,
  });

  await withServer(handler, async (base) => {
    const htmlPartial = await (await fetch(`${base}/`)).text();
    assert.match(htmlPartial, /CHAINS · PARTIAL/);
    assert.match(htmlPartial, /Caltrans unreachable \(4\/4 failed\)/);
    assert.match(htmlPartial, /Checked 0m ago/);
    assert.match(htmlPartial, /WB CHAINS \(R-2\)/);
    assert.match(htmlPartial, /1\/2 sources ok/);
    assert.doesNotMatch(htmlPartial, /Cloud Run|Firestore/i);

    await store.save("i80-donner", {
      output: {
        feed: "i80-donner",
        title: "I-80 Donner Pass",
        status: "UNKNOWN",
        data_quality: "poor",
        data_quality_note: "Poor data: Caltrans and CHP unavailable; weather only",
        headline: "I-80 status unconfirmed (poor data)",
        text_written_by: "rules",
        commentary: { now: "Unavailable.", past_48h: "None.", outlook: "Snow." },
        data_time: now.toISOString(),
        checked_at: now.toISOString(),
        directions: {
          eastbound: { status: "UNKNOWN", chain_level: null },
          westbound: { status: "UNKNOWN", chain_level: null },
        },
        outlook: { overall_risk: "HIGH_CLOSURE_RISK", windows: [] },
        sources: [{ name: "caltrans_signs", ok: false }, { name: "chp_cad", ok: false }],
      },
      state: {},
    });

    const htmlPoor = await (await fetch(`${base}/`)).text();
    assert.match(htmlPoor, /UNKNOWN · POOR DATA/);
    assert.match(htmlPoor, /Poor data: Caltrans and CHP unavailable; weather only/);
    assert.doesNotMatch(htmlPoor, /Cloud Run|Firestore/i);
  });
});
