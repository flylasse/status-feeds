// Caltrans District 3 overhead Changeable Message Signs (CMS) on the I-80 mountain corridor.
// Filters by longitude (catching bad Caltrans county postmiles like Kingvale/Soda Springs),
// drops blank/PSA/permanent grade signs, and extracts mountain travel times separately.
import { CORRIDOR } from "../config.js";
import { pacificToIso } from "../time.js";

const PSA_NOISE =
  /\b(?:DUI|SEATBELT|BUCKLE UP|CLICK IT|TEXTING|DISTRACTED|DESIGNATED DRIVER|MOVE OVER|STEEP DOWNGRADE|MIN BUS|AMBER ALERT|SILVER ALERT)/i;

const SKIP_TRAVEL_DEST = /\b(?:MIN BUS|DWTN SAC|WEST SAC)\b/i;

function parseStamp(dateStr, timeStr) {
  if (!dateStr || !timeStr) return null;
  const parts = `${dateStr} ${timeStr}`.split(/[-: ]/).map(Number);
  if (parts.length < 6 || parts.some((n) => Number.isNaN(n))) return null;
  return pacificToIso(parts[0], parts[1], parts[2], parts[3], parts[4], parts[5]);
}

function getPhaseLines(phase) {
  if (!phase) return [];
  return [1, 2, 3]
    .map((n) => String(phase[`phase1Line${n}`] ?? phase[`phase2Line${n}`] ?? "").trim())
    .filter(Boolean);
}

function readPhase(phase) {
  return getPhaseLines(phase).join(" ").replace(/\s+/g, " ");
}

function parseTravelTimes(phase1, phase2) {
  const lines = [...getPhaseLines(phase1), ...getPhaseLines(phase2)];
  if (!lines.some((line) => /\bMINUTES TO:/i.test(line))) return null;
  const entries = [];
  for (const line of lines) {
    if (/\bMINUTES TO:/i.test(line) || SKIP_TRAVEL_DEST.test(line)) continue;
    const match = /^(.+?)\s+(\d{1,3})$/.exec(line);
    if (!match) continue;
    entries.push({
      destination: match[1].trim(),
      minutes: Number(match[2]),
    });
  }
  return entries;
}

function cleanPlace(name) {
  return String(name ?? "")
    .replace(/^\d+\s*-\s*/, "")
    .replace(/\s*\(.*?\)\s*/g, " ")
    .replace(/_(?:PLA|NEV|SIE|YOL|SAC|SOL)\d+.*$/i, "")
    .replace(/_/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseCms(text) {
  const parsed = JSON.parse(text);
  const all = parsed.data ?? [];
  const messages = [];
  const travel_times = [];
  let newest = null;

  for (const item of all) {
    const c = item?.cms;
    if (!c) continue;
    const loc = c.location ?? {};
    const recordAt = parseStamp(c.recordTimestamp?.recordDate, c.recordTimestamp?.recordTime);
    if (loc.route !== CORRIDOR.route) continue;
    if (recordAt && (!newest || recordAt > newest)) newest = recordAt;
    if (String(c.inService).toLowerCase() === "false") continue;

    const mp = Number(loc.milepost);
    const hasLon = loc.longitude !== undefined && loc.longitude !== null && loc.longitude !== "";
    const lon = hasLon ? Number(loc.longitude) : NaN;
    if (!Number.isNaN(lon)) {
      if (lon < CORRIDOR.cmsMinLon || lon > CORRIDOR.cmsMaxLon) continue;
    } else if (Number.isNaN(mp) || mp < CORRIDOR.cmsMinMilepost) {
      continue;
    }

    const direction =
      loc.direction === "East" ? "eastbound" : loc.direction === "West" ? "westbound" : null;
    const place = cleanPlace(loc.locationName);
    const msgAt = parseStamp(
      c.message?.messageTimestamp?.messageDate,
      c.message?.messageTimestamp?.messageTime,
    );
    const updated_at = msgAt ?? recordAt;

    const tt = parseTravelTimes(c.message?.phase1, c.message?.phase2);
    if (tt !== null) {
      for (const entry of tt) {
        travel_times.push({
          place,
          direction,
          destination: entry.destination,
          minutes: entry.minutes,
          updated_at,
        });
      }
      continue;
    }

    const p1 = readPhase(c.message?.phase1);
    const p2 = readPhase(c.message?.phase2);
    const combined = [p1, p2].filter(Boolean).join(" / ");
    if (!combined || PSA_NOISE.test(combined)) continue;

    messages.push({
      direction,
      place,
      milepost: mp,
      text: combined,
      updated_at,
    });
  }

  // Deduplicate identical advisories while preserving representative locations.
  const grouped = new Map();
  for (const m of messages) {
    const key = m.text.toUpperCase();
    if (!grouped.has(key)) {
      grouped.set(key, {
        text: m.text,
        places: [m.place],
        directions: m.direction ? [m.direction] : [],
        updated_at: m.updated_at,
      });
    } else {
      const g = grouped.get(key);
      if (!g.places.includes(m.place)) g.places.push(m.place);
      if (m.direction && !g.directions.includes(m.direction)) g.directions.push(m.direction);
      if (m.updated_at && (!g.updated_at || m.updated_at > g.updated_at)) g.updated_at = m.updated_at;
    }
  }

  return {
    as_of: newest,
    messages: [...grouped.values()],
    travel_times,
  };
}

const CMS_TRUCK_ONLY = /\b(TRUCKS?|SEMI'?S?|TRACTOR[- ]?SEMITRAILERS?|BIG RIGS?|COMMERCIAL)\b/i;
const CMS_CLOSED = /\b(?:I-?\s?80|HWY\s*80|ROAD)\b.*\bCLOSED\b|\bCLOSED\s+(?:AT|FROM|TO)\b/i;
const CMS_HELD = /\b(TRAFFIC HELD|HOLDING TRAFFIC|TRAFFIC HOLD)\b/i;
const CMS_CHAINS = /\bCHAINS?\s+REQ(?:UIRED)?\b|\bR-?([123])\b/i;
const CMS_SEVERITY = { CLOSED: 3, HELD: 2, CHAINS: 1 };

export function inferDirectionsFromCms(cms) {
  if (!cms?.messages?.length) return null;
  const directions = { eastbound: null, westbound: null };

  for (const dir of ["eastbound", "westbound"]) {
    let best = null;
    for (const msg of cms.messages) {
      if (msg.directions?.length && !msg.directions.includes(dir)) continue;
      const text = String(msg.text ?? "").trim();
      if (!text) continue;
      const isTruckOnly = CMS_TRUCK_ONLY.test(text) && !/\bALL (?:VEHICLES|TRAFFIC|LANES)\b/i.test(text);

      let status = null;
      let chainLevel = null;
      if (!isTruckOnly && CMS_CLOSED.test(text)) {
        status = "CLOSED";
      } else if (!isTruckOnly && CMS_HELD.test(text)) {
        status = "HELD";
      } else {
        const cm = CMS_CHAINS.exec(text);
        if (cm) {
          status = "CHAINS";
          if (cm[1]) chainLevel = `R-${cm[1]}`;
        }
      }
      if (!status) continue;

      if (
        !best ||
        CMS_SEVERITY[status] > CMS_SEVERITY[best.status] ||
        (status === best.status && chainLevel && (!best.chain_level || chainLevel > best.chain_level))
      ) {
        best = {
          status,
          chain_level: chainLevel,
          from: null,
          to: null,
          trucks: null,
          last_changed_at: msg.updated_at ?? null,
          text: `Caltrans CMS: ${text}`,
        };
      }
    }
    directions[dir] = best;
  }

  if (!directions.eastbound && !directions.westbound) return null;
  return {
    as_of: cms.as_of ?? null,
    directions,
  };
}
