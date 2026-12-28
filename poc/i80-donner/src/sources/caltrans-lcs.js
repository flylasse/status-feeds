// Caltrans District 3 Lane Closure System (LCS): active and upcoming planned closures on I-80.
// Distinguishes mainline full closures from lane, ramp, shoulder, or rest-area closures.
import { CORRIDOR } from "../config.js";
import { pacificToIso } from "../time.js";

function parseStamp(dateStr, timeStr) {
  if (!dateStr || !timeStr || dateStr.startsWith("2999-")) return null;
  const parts = `${dateStr} ${timeStr}`.split(/[-: ]/).map(Number);
  if (parts.length < 6 || parts.some((n) => Number.isNaN(n))) return null;
  return pacificToIso(parts[0], parts[1], parts[2], parts[3], parts[4], parts[5]);
}

function isMainlineFullClosure(c, whereText) {
  const type = String(c.typeOfClosure ?? "").trim();
  if (!/\bfull\b/i.test(type)) return false;
  if (/\b(rest area|vista point|ramp|off-?ramp|on-?ramp|connector|scale|brake check|chain-?on|chain-?off|shoulder|turnout)\b/i.test(whereText)) {
    return false;
  }
  return true;
}

export function parseLcs(text, { now = new Date(), lookaheadDays = 4 } = {}) {
  const parsed = JSON.parse(text);
  const nowMs = now.getTime();
  const horizonMs = nowMs + lookaheadDays * 24 * 3600 * 1000;
  let newest = null;
  const active = [];
  const planned = [];

  for (const item of parsed.data ?? []) {
    const l = item?.lcs;
    if (!l) continue;
    const begin = l.location?.begin ?? {};
    const end = l.location?.end ?? {};
    const recordAt = parseStamp(l.recordTimestamp?.recordDate, l.recordTimestamp?.recordTime);
    if (begin.beginRoute !== CORRIDOR.route) continue;
    if (recordAt && (!newest || recordAt > newest)) newest = recordAt;
    if (!CORRIDOR.counties.includes(begin.beginCounty) && !CORRIDOR.counties.includes(end.endCounty)) {
      continue;
    }

    const c = l.closure ?? {};
    const ts = c.closureTimestamp ?? {};
    const startsAt = parseStamp(ts.closureStartDate, ts.closureStartTime);
    const indefinite = String(ts.isClosureEndIndefinite).toLowerCase() === "true";
    const endsAt = indefinite ? null : parseStamp(ts.closureEndDate, ts.closureEndTime);
    if (!startsAt) continue;

    const startMs = new Date(startsAt).getTime();
    const endMs = endsAt ? new Date(endsAt).getTime() : Infinity;
    if (endMs < nowMs) continue;
    if (startMs > horizonMs) continue;

    const from = begin.beginLocationName || begin.beginNearbyPlace || "";
    const to = end.endLocationName || end.endNearbyPlace || "";
    const where = to && to !== from ? `${from} to ${to}` : from;
    const rawFlow = String(l.location?.travelFlowDirection ?? "").toLowerCase();
    const direction =
      rawFlow.startsWith("east") ? "eastbound" : rawFlow.startsWith("west") ? "westbound" : "both";

    const entry = {
      id: `${c.closureID ?? ""}-${c.logNumber ?? ""}-${ts.closureStartDate ?? ""}`,
      direction,
      from,
      to,
      where,
      type: String(c.typeOfClosure ?? "").trim(),
      work: String(c.typeOfWork ?? "").trim(),
      mainline_full: isMainlineFullClosure(c, `${where} ${c.typeOfWork ?? ""}`),
      starts_at: startsAt,
      ends_at: endsAt,
      indefinite,
      county: begin.beginCounty ?? "",
    };

    if (startMs <= nowMs) active.push(entry);
    else planned.push(entry);
  }

  return {
    as_of: newest,
    active,
    planned: planned.sort((a, b) => a.starts_at.localeCompare(b.starts_at)),
  };
}
