// Orchestrates one Run of the I-80 Donner Pass POC and computes view-time staleness.
import { readSettings, SOURCES, WORST_FIRST } from "./config.js";
import { askLlm, resolveLlm } from "./llm.js";
import { buildStateChanges } from "./history.js";
import { getJson, getText } from "./http.js";
import { buildOutlook } from "./outlook.js";
import { plainText, problemWith, SCHEMA, SYSTEM } from "./prompt.js";
import { inferDirectionsFromCms, parseCms } from "./sources/caltrans-cms.js";
import { parseLcs } from "./sources/caltrans-lcs.js";
import { parseSigns } from "./sources/caltrans-signs.js";
import {
  inferDirectionsFromRoadText,
  mentionsMainlineClosure,
  parseRoadText,
} from "./sources/caltrans-text.js";
import { parseCdec } from "./sources/cdec.js";
import { inferDirectionsFromChp, mentionsChpClosureOrHold, parseChp } from "./sources/chp.js";
import { extractAfdHighlights, parseAlerts, parseForecast, parseGridpoints } from "./sources/nws.js";
import { readX } from "./sources/x.js";
import { minutesBetween, pacificDay, pacificShortLabel, toPacificIso } from "./time.js";

function isoDateOffset(now, daysOffset) {
  return pacificDay(new Date(now.getTime() + daysOffset * 86400000));
}

async function fetchAfd(listUrl, officeLabel, timeoutMs) {
  const list = await getJson(listUrl, { timeoutMs });
  const latestUrl = list?.["@graph"]?.[0]?.["@id"];
  if (!latestUrl) throw new Error(`no AFD listed for ${officeLabel}`);
  const product = await getJson(latestUrl, { timeoutMs });
  return extractAfdHighlights(product, officeLabel);
}

export async function run({ env = {}, previous = null, now = new Date() } = {}) {
  const settings = readSettings(env);
  const prevState = previous?.state ?? {};
  const sources = [];

  const read = async (name, fn) => {
    try {
      const value = await fn();
      sources.push({ name, ok: true, as_of: value?.as_of ?? null });
      return value;
    } catch (error) {
      sources.push({ name, ok: false, as_of: null, error: error.message });
      return null;
    }
  };

  const cdecUrl = SOURCES.cdecSnow(isoDateOffset(now, -2), isoDateOffset(now, 1));
  const opts = { timeoutMs: settings.requestTimeoutMs };

  const [
    signsNow,
    cmsNow,
    lcsNow,
    roadTextNow,
    chp,
    alertsRes,
    forecastSummit,
    forecastTruckee,
    gridpoints,
    afdSto,
    afdRev,
    cdec,
  ] = await Promise.all([
    read("caltrans_signs", async () =>
      parseSigns(await getText(SOURCES.caltransSigns, opts), {
        now,
        historyWindowHours: settings.historyWindowHours,
      })),
    read("caltrans_cms", async () => parseCms(await getText(SOURCES.caltransCms, opts))),
    read("caltrans_lcs", async () => parseLcs(await getText(SOURCES.caltransLcs, opts), { now })),
    read("caltrans_road_text", async () => parseRoadText(await getText(SOURCES.caltransRoadText, opts))),
    read("chp_cad", async () => parseChp(await getText(SOURCES.chpCad, opts))),
    read("nws_alerts", async () => parseAlerts(await getText(SOURCES.nwsAlerts, opts))),
    read("nws_forecast_summit", async () => parseForecast(await getText(SOURCES.nwsForecastSummit, opts), "Donner Summit")),
    read("nws_forecast_truckee", async () => parseForecast(await getText(SOURCES.nwsForecastTruckee, opts), "Truckee")),
    read("nws_gridpoints_summit", async () => parseGridpoints(await getText(SOURCES.nwsGridpointsSummit, opts), { now })),
    read("nws_afd_sto", () => fetchAfd(SOURCES.nwsAfdListSto, "NWS Sacramento", settings.requestTimeoutMs)),
    read("nws_afd_rev", () => fetchAfd(SOURCES.nwsAfdListRev, "NWS Reno", settings.requestTimeoutMs)),
    read("cdec_snow", async () => parseCdec(await getText(cdecUrl, opts))),
  ]);

  let xState = prevState.x;
  if (env.X_BEARER_TOKEN) {
    try {
      const xRes = await readX({
        token: env.X_BEARER_TOKEN,
        state: prevState.x,
        now,
        maxPostsPerDay: settings.xMaxPostsPerDay,
        checkIntervalMinutes: settings.xCheckIntervalMinutes,
        historyWindowHours: settings.historyWindowHours,
        timeoutMs: settings.requestTimeoutMs,
      });
      xState = xRes.state;
      sources.push({
        name: "x",
        ok: xRes.status === "ok" || xRes.status === "cached",
        as_of: xRes.state.checked_at ? toPacificIso(xRes.state.checked_at) : null,
        note: xRes.note,
      });
    } catch (error) {
      sources.push({ name: "x", ok: false, as_of: null, error: error.message });
    }
  } else {
    sources.push({ name: "x", ok: false, as_of: null, error: "off, no key" });
  }

  // Keep last good Caltrans data across a short outage (Keep Time), preserving its old timestamp.
  // sources[] still truthfully marks ok: false for any fetch that failed.
  const keepIfFresh = (fresh, prev) => {
    if (fresh) return fresh;
    if (prev?.as_of && minutesBetween(prev.as_of, now) <= settings.keepMinutes) return prev;
    return null;
  };
  const signs = keepIfFresh(signsNow, prevState.signs);
  const cms = keepIfFresh(cmsNow, prevState.cms);
  const lcs = keepIfFresh(lcsNow, prevState.lcs);
  const roadText = keepIfFresh(roadTextNow, prevState.road_text);

  const { directions, statusSource, statusSourceAsOf } = buildDirections({
    signs,
    signsNow,
    roadText,
    lcs,
    chp,
    cms,
    now,
  });
  const quality = assessDataQuality({
    sources,
    signs,
    statusSource,
    statusSourceAsOf,
    directions,
    now,
  });
  const alerts = alertsRes?.alerts ?? [];
  const outlook = buildOutlook({ alerts, gridpoints, plannedClosures: lcs?.planned ?? [] });

  const history = buildStateChanges({
    previousSnapshot: prevState.snapshot ?? null,
    previousChanges: prevState.changes ?? [],
    current: {
      directions,
      status_source: statusSource,
      recent_sign_changes: signs?.recent_sign_changes ?? [],
      alerts,
      chp_incidents: chp?.incidents ?? [],
      cdec,
      travel_times: cms?.travel_times ?? [],
    },
    now,
    historyWindowHours: settings.historyWindowHours,
    travelTimeChangeMinutes: settings.travelTimeChangeMinutes,
  });

  const facts = {
    corridor: "I-80 over Donner Pass (Applegate to Nevada state line)",
    now: toPacificIso(now),
    status_source: statusSource,
    data_quality: quality.level,
    data_quality_note: quality.note,
    directions,
    caltrans_cms: cms?.messages ?? [],
    caltrans_travel_times: cms?.travel_times ?? [],
    caltrans_active_closures: lcs?.active ?? [],
    caltrans_road_text: roadText?.notices ?? [],
    chp_incidents: chp?.incidents.slice(0, 8) ?? [],
    chp_updates: chp?.updates.slice(0, 10) ?? [],
    state_changes: history.changes.slice(0, 10),
    baseline_notes: history.baseline_notes,
    cdec_snow: cdec?.stations ?? {},
    outlook,
    nws_forecasts: [forecastSummit, forecastTruckee].filter(Boolean),
    nws_afd_highlights: [afdSto, afdRev].filter(Boolean),
    x_posts: xState?.posts?.slice(0, 10) ?? [],
  };

  const majorKey = JSON.stringify([
    directions,
    statusSource,
    quality.level,
    roadText?.notices,
    alerts.map((a) => a.id),
    lcs?.active,
  ]);
  const minorKey = JSON.stringify([
    chp?.updates?.slice(0, 8),
    chp?.incidents?.map((i) => i.id),
    cms?.messages,
    (cms?.travel_times ?? []).map((t) => [
      t.place,
      t.destination,
      Math.floor(t.minutes / settings.travelTimeChangeMinutes),
    ]),
    xState?.posts?.map((p) => p.id),
  ]);

  const { text, claude } = await writeText({
    env,
    settings,
    state: prevState.claude,
    facts,
    majorKey,
    minorKey,
    now,
    extra: {
      directions,
      cmsMessages: cms?.messages ?? [],
      chpIncidents: chp?.incidents ?? [],
      chpUpdates: chp?.updates ?? [],
      stateChanges: history.changes,
      baselineNotes: history.baseline_notes,
      outlook,
      dataQuality: quality,
      statusSource,
      now,
      settings,
    },
  });

  const status = WORST_FIRST.find((s) =>
    [directions.eastbound.status, directions.westbound.status].includes(s),
  );
  const latestOkAsOf =
    sources
      .filter((s) => s.ok && s.as_of)
      .map((s) => s.as_of)
      .sort()
      .at(-1) ?? null;

  const output = {
    feed: "i80-donner",
    title: "I-80 Donner Pass",
    status,
    status_decided_by: "fact_rules",
    status_source: statusSource,
    data_quality: quality.level,
    data_quality_note: quality.note,
    failed_sources: quality.failedSources,
    headline: text.headline,
    summary: text.summary,
    text_written_by: text.by,
    text_model: text.model ?? null,
    commentary: {
      now: text.commentary_now,
      past_48h: text.commentary_past_48h,
      outlook: text.commentary_outlook,
    },
    data_time: statusSourceAsOf ?? signs?.as_of ?? roadText?.as_of ?? chp?.as_of ?? latestOkAsOf,
    checked_at: toPacificIso(now),
    directions,
    state_changes: history.changes,
    baseline_notes: history.baseline_notes,
    outlook,
    recent_snow: cdec?.stations ?? {},
    active_notices: {
      caltrans_cms: cms?.messages ?? [],
      caltrans_travel_times: cms?.travel_times ?? [],
      caltrans_road_text: roadText?.notices ?? [],
      caltrans_closures: lcs?.active ?? [],
      chp_incidents: chp?.incidents ?? [],
      chp_updates: chp?.updates ?? [],
      nws_afd_highlights: [afdSto, afdRev].filter(Boolean),
    },
    sources,
  };

  return {
    output,
    state: {
      signs,
      cms,
      lcs,
      road_text: roadText,
      x: xState,
      claude,
      changes: history.changes,
      snapshot: history.snapshot,
    },
  };
}

// Worked out when the Feed Address is read, so a dead job always looks Stale.
export function view(output, now = new Date(), staleMinutes = 20) {
  const age = output.data_time ? Math.max(0, minutesBetween(output.data_time, now)) : null;
  const checkedAge = output.checked_at ? Math.max(0, minutesBetween(output.checked_at, now)) : age;
  let stale;
  if (checkedAge === null || checkedAge > staleMinutes) {
    stale = true;
  } else if (!output.data_quality || output.data_quality === "good") {
    stale = age === null || age > staleMinutes;
  } else {
    stale = false;
  }
  return {
    ...output,
    age_minutes: age,
    checked_age_minutes: checkedAge,
    stale,
  };
}

const UNKNOWN_DIRECTION = {
  status: "UNKNOWN",
  chain_level: null,
  from: null,
  to: null,
  trucks: null,
  last_changed_at: null,
  text: "No recent road status data",
};

const FALLBACK_STRICTER = { CLOSED: 4, HELD: 3, ESCORT: 2, CHECK: 1, CHAINS: 1, OPEN: 0, UNKNOWN: -1 };

function buildDirections({ signs, signsNow, roadText, lcs, chp, cms, now }) {
  const textClosures = (roadText?.notices ?? []).filter(mentionsMainlineClosure);
  const lcsClosures = (lcs?.active ?? []).filter((c) => c.mainline_full);
  const chpClosures = mentionsChpClosureOrHold(chp);

  const directions = {};
  let statusSource;
  let statusSourceAsOf = null;

  if (signs) {
    statusSource = signsNow ? "caltrans_signs" : "caltrans_signs_cached";
    statusSourceAsOf = signs.as_of ?? null;
    for (const dir of ["eastbound", "westbound"]) {
      directions[dir] = { ...(signs.directions?.[dir] ?? UNKNOWN_DIRECTION) };
    }
  } else {
    const rt = inferDirectionsFromRoadText(roadText);
    const chpFb = inferDirectionsFromChp(chp, { now });
    const cmsFb = inferDirectionsFromCms(cms);
    const chosenSources = [];

    for (const dir of ["eastbound", "westbound"]) {
      const rtDir = rt?.directions?.[dir] ?? null;
      const chpDir = chpFb?.directions?.[dir] ?? null;
      const cmsDir = cmsFb?.directions?.[dir] ?? null;
      const lcsDir = lcsClosures.some((c) => c.direction === "both" || c.direction === dir)
        ? {
            status: "CLOSED",
            chain_level: null,
            from: null,
            to: null,
            trucks: null,
            last_changed_at: lcs?.as_of ?? null,
            text: "Caltrans LCS: active full closure (signs unavailable)",
          }
        : null;

      let chosen = null;
      let src = null;
      let srcAsOf = null;

      if (rtDir) {
        chosen = { ...rtDir };
        src = "caltrans_road_text_fallback";
        srcAsOf = rt.as_of ?? null;
        if (
          chpDir &&
          rtDir.status === "OPEN" &&
          (FALLBACK_STRICTER[chpDir.status] ?? -1) > 0
        ) {
          chosen = { ...chpDir, trucks: chpDir.trucks ?? rtDir.trucks };
          src = "chp_cad_fallback";
          srcAsOf = chpFb.as_of ?? null;
        } else if (
          chpDir &&
          ["CLOSED", "HELD", "ESCORT"].includes(chpDir.status) &&
          (FALLBACK_STRICTER[chpDir.status] ?? -1) > (FALLBACK_STRICTER[rtDir.status] ?? -1)
        ) {
          chosen = { ...chpDir, trucks: chpDir.trucks ?? rtDir.trucks };
          src = "chp_cad_fallback";
          srcAsOf = chpFb.as_of ?? null;
        }
      } else if (chpDir) {
        chosen = { ...chpDir };
        src = "chp_cad_fallback";
        srcAsOf = chpFb.as_of ?? null;
      } else if (cmsDir) {
        chosen = { ...cmsDir };
        src = "caltrans_cms_fallback";
        srcAsOf = cmsFb.as_of ?? null;
      }

      if (lcsDir && (!chosen || chosen.status !== "CLOSED")) {
        chosen = lcsDir;
        src = "caltrans_lcs_fallback";
        srcAsOf = lcs?.as_of ?? null;
      }

      directions[dir] = chosen ?? { ...UNKNOWN_DIRECTION };
      if (src) chosenSources.push({ src, asOf: srcAsOf });
    }

    if (!chosenSources.length) {
      statusSource = "none";
      statusSourceAsOf = null;
    } else {
      const rank = {
        caltrans_lcs_fallback: 1,
        caltrans_road_text_fallback: 2,
        chp_cad_fallback: 3,
        caltrans_cms_fallback: 4,
      };
      const primary = [...chosenSources].sort((a, b) => (rank[a.src] ?? 9) - (rank[b.src] ?? 9))[0];
      statusSource = primary.src;
      statusSourceAsOf = primary.asOf;
    }
  }

  for (const dir of ["eastbound", "westbound"]) {
    const entry = directions[dir];
    const otherWord = dir === "eastbound" ? /\bwestbound\b/i : /\beastbound\b/i;
    const thisWord = new RegExp(`\\b${dir}\\b`, "i");

    const reasons = [];
    if (textClosures.some((n) => !otherWord.test(n) || thisWord.test(n))) {
      reasons.push("Caltrans road page reports a closure");
    }
    if (lcsClosures.some((c) => c.direction === "both" || c.direction === dir)) {
      reasons.push("Caltrans LCS reports an active full closure");
    }
    if (chpClosures.some((c) => c.directions.includes(dir))) {
      reasons.push("CHP log reports a closure/hold");
    }

    if (reasons.length && !["CLOSED", "HELD"].includes(entry.status)) {
      entry.status = "CHECK";
      entry.text = `${reasons[0]}; ${signs ? "signs" : "fallback"}: ${entry.text}`;
    }
  }

  return { directions, statusSource, statusSourceAsOf };
}

function assessDataQuality({ sources, signs, statusSource, statusSourceAsOf, directions, now }) {
  const enabledSources = sources.filter((s) => !(s.name === "x" && s.error === "off, no key"));
  const failedSources = enabledSources.filter((s) => !s.ok).map((s) => s.name);
  const okEnabled = enabledSources.length - failedSources.length;
  const caltransNames = ["caltrans_signs", "caltrans_cms", "caltrans_lcs", "caltrans_road_text"];
  const failedCaltrans = failedSources.filter((n) => caltransNames.includes(n));
  const bothUnknown =
    directions.eastbound.status === "UNKNOWN" && directions.westbound.status === "UNKNOWN";

  if (bothUnknown || okEnabled < Math.ceil(enabledSources.length / 2)) {
    const groups = [];
    if (failedCaltrans.length) groups.push("Caltrans");
    if (failedSources.includes("chp_cad")) groups.push("CHP");
    if (failedSources.some((n) => n.startsWith("nws_"))) groups.push("NWS");
    const note =
      groups.includes("Caltrans") && groups.includes("CHP")
        ? "Poor data: Caltrans and CHP unavailable; weather only"
        : bothUnknown
          ? "Poor data: Caltrans unreachable and CHP has no active I-80 road status; weather only"
          : `Poor data: ${okEnabled}/${enabledSources.length} sources answered (${groups.join(", ") || "multiple"} unavailable)`;
    return { level: "poor", note, failedSources };
  }

  if (statusSource !== "caltrans_signs" || failedSources.length > 0) {
    let note;
    if (statusSource === "chp_cad_fallback") {
      const when = statusSourceAsOf ? ` (${pacificShortLabel(statusSourceAsOf)})` : "";
      note = `Caltrans unreachable (${failedCaltrans.length}/4 failed); road status from CHP log${when}`;
    } else if (statusSource === "caltrans_signs_cached") {
      const age = signs?.as_of ? minutesBetween(signs.as_of, now) : null;
      note = `Caltrans signs unreachable; using cached signs${age !== null ? ` (${age}m old)` : ""}`;
    } else if (statusSource === "caltrans_road_text_fallback") {
      note = "Caltrans signs unreachable; road status from Caltrans road page";
    } else if (statusSource === "caltrans_cms_fallback") {
      note = "Caltrans signs unreachable; road status from Caltrans CMS";
    } else if (statusSource === "caltrans_lcs_fallback") {
      note = "Caltrans signs unreachable; road status from Caltrans LCS";
    } else {
      note = `Partial data: ${failedSources.join(", ")} unavailable`;
    }
    return { level: "degraded", note, failedSources };
  }

  return { level: "good", note: null, failedSources };
}

async function writeText({ env, settings, state, facts, majorKey, minorKey, now, extra }) {
  const day = pacificDay(now);
  const claude = {
    ...state,
    day,
    calls_today: state?.day === day ? state.calls_today : 0,
  };
  const plain = plainText(extra);

  let llm;
  try {
    llm = resolveLlm(env);
  } catch (error) {
    claude.error = error.message;
    console.warn(`LLM config rejected: ${error.message}`);
    return { text: plain, claude };
  }
  if (!llm) return { text: plain, claude };

  const modelId = `${llm.provider}/${llm.model}`;
  const sameFacts = claude.text && claude.major === majorKey;
  const sameModel = claude.provider_model === modelId;
  const waited = claude.asked_at ? minutesBetween(claude.asked_at, now) : Infinity;
  const due =
    !claude.asked_at ||
    !sameModel ||
    claude.tried !== majorKey ||
    (!sameFacts && waited >= settings.modelPauseMinutes) ||
    (claude.minor !== minorKey && waited >= settings.modelPauseMinutes);

  if (due && claude.calls_today < settings.claudeMaxCallsPerDay) {
    Object.assign(claude, {
      asked_at: now.toISOString(),
      calls_today: claude.calls_today + 1,
      tried: majorKey,
      minor: minorKey,
      provider_model: modelId,
    });
    try {
      const { answer, usage } = await askLlm({
        ...llm,
        system: SYSTEM,
        schema: SCHEMA,
        input: JSON.stringify(facts),
        timeoutMs: settings.requestTimeoutMs * 2,
      });
      const err = problemWith(answer, facts.directions, settings);
      if (err) throw new Error(err);
      Object.assign(claude, {
        major: majorKey,
        text: { ...answer, by: "language_model", model: `${llm.provider}/${llm.model}` },
        usage,
        error: null,
      });
      return { text: claude.text, claude };
    } catch (error) {
      claude.error = error.message;
      console.warn(`Language Model text rejected: ${error.message}`);
    }
  }

  return { text: sameFacts ? claude.text : plain, claude };
}
