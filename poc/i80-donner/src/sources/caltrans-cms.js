// Caltrans District 3 overhead Changeable Message Signs (CMS) on the I-80 mountain corridor.
// Filters out blank signs, generic PSAs (DUI/seatbelts), and valley travel-time signs.
import { CORRIDOR } from "../config.js";
import { pacificToIso } from "../time.js";

const PSA_NOISE =
  /\b(?:DUI|SEATBELT|BUCKLE UP|CLICK IT|TEXTING|DISTRACTED|DESIGNATED DRIVER|MOVE OVER|MINUTES TO:|MIN BUS|AMBER ALERT|SILVER ALERT)/i;

function parseStamp(dateStr, timeStr) {
  if (!dateStr || !timeStr) return null;
  const parts = `${dateStr} ${timeStr}`.split(/[-: ]/).map(Number);
  if (parts.length < 6 || parts.some((n) => Number.isNaN(n))) return null;
  return pacificToIso(parts[0], parts[1], parts[2], parts[3], parts[4], parts[5]);
}

function readPhase(phase) {
  if (!phase) return "";
  return [1, 2, 3]
    .map((n) => String(phase[`phase1Line${n}`] ?? phase[`phase2Line${n}`] ?? "").trim())
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ");
}

function cleanPlace(name) {
  return String(name ?? "")
    .replace(/^\d+\s*-\s*/, "")
    .replace(/\s*\(.*?\)\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseCms(text) {
  const parsed = JSON.parse(text);
  const all = parsed.data ?? [];
  const messages = [];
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
    if (Number.isNaN(mp) || mp < CORRIDOR.cmsMinMilepost) continue;

    const p1 = readPhase(c.message?.phase1);
    const p2 = readPhase(c.message?.phase2);
    const combined = [p1, p2].filter(Boolean).join(" / ");
    if (!combined || PSA_NOISE.test(combined)) continue;

    const msgAt = parseStamp(
      c.message?.messageTimestamp?.messageDate,
      c.message?.messageTimestamp?.messageTime,
    );
    messages.push({
      direction: loc.direction === "East" ? "eastbound" : loc.direction === "West" ? "westbound" : null,
      place: cleanPlace(loc.locationName),
      milepost: mp,
      text: combined,
      updated_at: msgAt ?? recordAt,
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
  };
}
