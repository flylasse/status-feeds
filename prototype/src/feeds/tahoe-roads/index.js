import {
  ALERTS_URL, CHP_URL, DIRECTIONS, MINOR_CHANGE_WAIT_MINUTES, ROADS, SIGNS_LOST_MINUTES, SIGNS_URL, STALE_MINUTES, textUrl,
} from "./config.js";
import { askClaude } from "../../shared/claude.js";
import { getText } from "../../shared/http.js";
import { minutesBetween, pacificDay, pacificLabel, toPacificIso } from "../../shared/time.js";
import { problemWith, SCHEMA, SYSTEM } from "./prompt.js";
import { mentionsClosure, parseRoadPage } from "./sources/caltrans-text.js";
import { parseChp } from "./sources/chp.js";
import { parseSigns } from "./sources/signs.js";
import { parseAlerts, parseForecast } from "./sources/weather.js";
import { readX } from "./sources/x.js";

const WORST_FIRST = ["CLOSED", "HELD", "ESCORT", "CHECK", "UNKNOWN", "CHAINS", "METERED", "OPEN"];

export const tahoeRoads = { name: "tahoe-roads", run, view };

async function run({ env, previous, now }) {
  const state = previous?.state ?? {};
  const sources = [];
  const read = async (name, url, parse) => {
    try {
      const value = parse(await getText(url));
      sources.push({ name, ok: true, as_of: value.as_of ? toPacificIso(new Date(value.as_of)) : null });
      return value;
    } catch (error) {
      sources.push({ name, ok: false, as_of: null, error: error.message });
      return null;
    }
  };

  const [signsNow, chp, alerts, ...perRoad] = await Promise.all([
    read("caltrans_signs", SIGNS_URL, parseSigns),
    read("chp_log", CHP_URL, parseChp),
    read("weather_alerts", ALERTS_URL, parseAlerts),
    ...ROADS.map((road) => read(`caltrans_page_${road.key}`, textUrl(road.number), (html) => parseRoadPage(html, road))),
    ...ROADS.map((road) => read(`forecast_${road.key}`, road.forecast.url, parseForecast)),
  ]);
  const pages = perRoad.slice(0, ROADS.length);
  const forecasts = perRoad.slice(ROADS.length);

  let xState = state.x;
  if (env.X_BEARER_TOKEN) {
    const x = await readX({ token: env.X_BEARER_TOKEN, state: state.x, now, maxPostsPerDay: Number(env.X_MAX_POSTS_PER_DAY ?? 60) });
    xState = x.state;
    sources.push({ name: "x", ok: !x.errors.length, as_of: null, ...(x.errors.length && { error: x.errors.join("; ") }) });
  } else {
    sources.push({ name: "x", ok: false, as_of: null, error: "off, no key" });
  }

  // Keep the last signs through a short outage. Their old time stays with them.
  let signs = signsNow ?? state.signs ?? null;
  if (signs && !signsNow && minutesBetween(signs.as_of, now) > SIGNS_LOST_MINUTES) signs = null;
  const roads = buildRoads(signs, pages);
  const notices = buildNotices(pages, chp, alerts);

  const facts = {
    roads,
    caltrans_page: Object.fromEntries(ROADS.map((r, i) => [r.key, pages[i]])),
    chp_road_updates: chp?.updates.slice(0, 20) ?? [],
    chp_incidents: chp?.incidents ?? [],
    weather_alerts: alerts?.map(({ id, ...rest }) => rest) ?? [],
    forecasts: ROADS.map((r, i) => ({ place: r.forecast.place, periods: forecasts[i]?.periods ?? [] })),
    x_posts: xState?.posts?.map(({ account, time, text }) => ({ account, time, text })) ?? [],
  };
  const major = JSON.stringify([roads, pages.map((p) => p?.notices), alerts?.map((a) => a.id)]);
  const minor = JSON.stringify([facts.chp_road_updates, chp?.incidents.map((i) => i.id), xState?.posts?.map((p) => p.id)]);
  const { text, claude } = await writeText({ env, state: state.claude, facts, major, minor, now, alerts });

  const statuses = ROADS.flatMap((r) => DIRECTIONS.map((d) => roads[r.key][d].status));
  const output = {
    feed: "tahoe-roads",
    status: WORST_FIRST.find((s) => statuses.includes(s)),
    headline: text.headline,
    summary: text.summary,
    disagreement: text.disagreement || null,
    summary_by: text.by,
    data_timestamp: signs?.as_of ?? null,
    checked_at: toPacificIso(now),
    roads,
    notices,
    sources,
  };
  return { output, state: { signs, x: xState, claude } };
}

// Added when the address is read, so a job that died shows its age.
function view(output, now) {
  const age = output.data_timestamp ? Math.max(0, minutesBetween(output.data_timestamp, now)) : null;
  return { ...output, age_minutes: age, stale: age === null || age > STALE_MINUTES };
}

function buildRoads(signs, pages) {
  const unknown = { status: "UNKNOWN", chain_level: null, from: null, to: null, trucks: null, text: "No recent sign data" };
  const roads = {};
  ROADS.forEach((road, i) => {
    roads[road.key] = { name: road.name };
    const closures = pages[i]?.notices.filter(mentionsClosure) ?? [];
    for (const direction of DIRECTIONS) {
      const entry = { ...(signs?.roads[road.key][direction] ?? unknown) };
      // A slide or crash can close the road between signs. Don't guess which part: point to the notice.
      const other = direction === "eastbound" ? /\bwestbound\b/i : /\beastbound\b/i;
      const applies = closures.some((n) => !other.test(n) || new RegExp(`\\b${direction}\\b`, "i").test(n));
      if (applies && !["CLOSED", "HELD"].includes(entry.status)) {
        entry.text = `Caltrans page reports a closure; signs: ${entry.text}`;
        entry.status = "CHECK";
      }
      roads[road.key][direction] = entry;
    }
  });
  return roads;
}

function buildNotices(pages, chp, alerts) {
  const notices = [];
  for (const a of alerts ?? []) {
    notices.push({ source: "weather", road: null, time: a.starts, text: `${a.event}, ${pacificLabel(a.starts)} to ${pacificLabel(a.ends)}` });
  }
  ROADS.forEach((road, i) => {
    for (const text of pages[i]?.notices ?? []) notices.push({ source: "caltrans_page", road: road.key, time: pages[i].as_of, text });
    for (const u of (chp?.updates ?? []).filter((x) => x.road === road.key).slice(0, 4)) notices.push({ source: "chp_log", road: road.key, time: u.time, text: u.text });
    for (const n of (chp?.incidents ?? []).filter((x) => x.road === road.key)) notices.push({ source: "chp_log", road: road.key, time: n.time, text: `${n.type}: ${n.where}` });
  });
  return notices;
}

// Claude is asked only when something changed. Its text is never shown next to
// road facts it was not written for.
async function writeText({ env, state, facts, major, minor, now, alerts }) {
  const day = pacificDay(now);
  const claude = { ...state, day, calls_today: state?.day === day ? state.calls_today : 0 };
  const plain = { ...plainText(facts.roads, alerts), by: "rules" };
  if (!env.ANTHROPIC_API_KEY) return { text: plain, claude };

  const sameRoads = claude.text && claude.major === major;
  const waited = claude.asked_at ? minutesBetween(claude.asked_at, now) : Infinity;
  const due = !claude.asked_at || claude.tried !== major || (claude.minor !== minor && waited >= MINOR_CHANGE_WAIT_MINUTES);
  if (due && claude.calls_today < Number(env.CLAUDE_MAX_CALLS_PER_DAY ?? 40)) {
    Object.assign(claude, { asked_at: now.toISOString(), calls_today: claude.calls_today + 1, tried: major, minor });
    try {
      const { answer, usage } = await askClaude({
        apiKey: env.ANTHROPIC_API_KEY, model: env.CLAUDE_MODEL, baseURL: env.ANTHROPIC_BASE_URL,
        system: SYSTEM, schema: SCHEMA, input: JSON.stringify({ now: toPacificIso(now), ...facts }),
      });
      const problem = problemWith(answer, facts.roads);
      if (problem) throw new Error(problem);
      Object.assign(claude, { major, text: { ...answer, by: "claude" }, usage, error: null });
      return { text: claude.text, claude };
    } catch (error) {
      claude.error = error.message;
      console.warn(`Claude's summary was not used: ${error.message}`);
    }
  }
  return { text: sameRoads ? claude.text : plain, claude };
}

function plainText(roads, alerts) {
  const words = { CLOSED: "closed", HELD: "held", ESCORT: "escorted", CHECK: "check notices", UNKNOWN: "unknown", CHAINS: "chains", METERED: "metered", OPEN: "open" };
  const short = (r) => {
    const [east, west] = DIRECTIONS.map((d) => words[r[d].status]);
    return east === west ? `${r.name} ${east} both ways` : `${r.name} ${east} east, ${west} west`;
  };
  const list = ROADS.map((r) => roads[r.key]);
  const parts = list.map((r) => `${r.name} east: ${r.eastbound.text}. ${r.name} west: ${r.westbound.text}.`);
  for (const a of alerts ?? []) parts.push(`${a.event} from ${pacificLabel(a.starts)}.`);
  return { headline: list.map(short).join(", "), summary: parts.join(" "), disagreement: "" };
}
