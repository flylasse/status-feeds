// California Department of Water Resources (CDEC) snow gauges near I-80 Donner Pass:
// CSL = Central Sierra Snow Lab (Soda Springs, ~6,890 ft), BLC = Blue Canyon (~5,280 ft).
// Gives measured recent 24h / 48h snow water/depth changes (ignores -9999 missing sentinels).
import { pacificToIso } from "../time.js";

function parseObsDate(raw) {
  const m = /^(\d{4})-(\d{2})-(\d{2})\s+(\d{1,2}):(\d{2})/.exec(String(raw ?? "").trim());
  if (!m) return null;
  return pacificToIso(Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4]), Number(m[5]), 0);
}

function summarizeSeries(rows) {
  const valid = rows
    .filter((r) => typeof r.value === "number" && r.value > -9000)
    .map((r) => ({ at: parseObsDate(r.obsDate ?? r.date), value: r.value, units: r.units ?? "INCHES" }))
    .filter((r) => r.at)
    .sort((a, b) => a.at.localeCompare(b.at));

  if (!valid.length) return null;
  const latest = valid.at(-1);
  const latestMs = new Date(latest.at).getTime();

  const atHoursAgo = (hours) => {
    const target = latestMs - hours * 3600000;
    let best = null;
    let bestDiff = Infinity;
    for (const row of valid) {
      const diff = Math.abs(new Date(row.at).getTime() - target);
      if (diff < bestDiff && diff <= 6 * 3600000) {
        best = row;
        bestDiff = diff;
      }
    }
    return best;
  };

  const ago24 = atHoursAgo(24);
  const ago48 = atHoursAgo(48) ?? valid[0];
  const round = (n) => Math.round(n * 10) / 10;

  return {
    latest: round(latest.value),
    latest_at: latest.at,
    units: latest.units,
    delta_24h: ago24 ? round(latest.value - ago24.value) : null,
    delta_48h: ago48 ? round(latest.value - ago48.value) : null,
  };
}

export function parseCdec(text) {
  const rows = JSON.parse(text);
  if (!Array.isArray(rows)) throw new Error("CDEC response was not an array");

  const stations = {};
  for (const row of rows) {
    const id = row.stationId;
    const type = row.sensorType;
    if (!id || !type) continue;
    stations[id] ??= {};
    stations[id][type] ??= [];
    stations[id][type].push(row);
  }

  const result = {};
  let newest = null;
  for (const [station, types] of Object.entries(stations)) {
    result[station] = {};
    for (const [type, list] of Object.entries(types)) {
      const summary = summarizeSeries(list);
      if (!summary) continue;
      result[station][type] = summary;
      if (!newest || summary.latest_at > newest) newest = summary.latest_at;
    }
  }

  return {
    as_of: newest,
    stations: result,
  };
}
