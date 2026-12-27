// CHP's public incident log for the whole state, updated about every minute.
// The Truckee dispatch center (TKCC) logs chain control changes here, for both
// roads, and it covers the Truckee and South Lake Tahoe offices.
import { ROADS } from "../config.js";
import { hour24, monthNumber, pacificToIso } from "../../../shared/time.js";

const CENTERS = ["TKCC", "SACC"]; // Truckee; Sacramento for the western slope
const AREAS = {
  i80: ["Truckee", "Gold Run", "Auburn"],
  us50: ["South Lake", "Placerville"],
};
const LOG_TYPES = /CHAINS|CLOSURE|1013/i; // logs whose detail lines are road updates
const ROUTINE = /^(MZP|SNOFL|SNOW Information|CHAINS)/i; // staffing and the chain log itself
const TRUCK_SCALE = /\bscales?\b|\bCVEF\b/i; // its "road closure" only closes the scale

export function parseChp(xml) {
  const incidents = [];
  const updates = [];
  let seen = 0;
  for (const center of CENTERS) {
    const block = section(xml, `<Dispatch ID="${center}"`, "</Dispatch>");
    if (block === null) continue;
    seen++;
    for (const part of block.split("<Log ").slice(1)) {
      const type = field(part, "LogType");
      const location = field(part, "Location").replace(/^0 /, "");
      const area = field(part, "Area");
      const where = [location, field(part, "LocationDesc")].filter(Boolean).join(", ");
      const road = ROADS.find((r) => AREAS[r.key].includes(area) && r.mention.test(where));
      const details = [...part.matchAll(/<DetailTime>"?(.*?)"?<\/DetailTime>\s*<IncidentDetail>"?([\s\S]*?)"?\s*<\/IncidentDetail>/g)]
        .map(([, time, text]) => ({ time: chpTime(time), text: clean(text) }))
        .filter((d) => d.text && !isPrivate(d.text));

      if (LOG_TYPES.test(type)) {
        for (const d of details) {
          const about = ROADS.find((r) => r.mention.test(d.text));
          if (about) updates.push({ road: about.key, time: d.time, text: d.text.replace(/^\^\s*/, "") });
        }
      }
      if (road && !ROUTINE.test(type) && !TRUCK_SCALE.test(where)) {
        incidents.push({
          id: /ID="(.*?)"/.exec(part)?.[1], road: road.key, time: chpTime(field(part, "LogTime")),
          type: type.replace(/^[\w]+-/, ""), where: decode(where), details: details.map((d) => d.text),
        });
      }
    }
  }
  if (!seen) throw new Error("dispatch centers not found in the file");
  return { incidents, updates: updates.sort((a, b) => b.time.localeCompare(a.time)) };
}

function section(text, open, close) {
  const start = text.indexOf(open);
  if (start < 0) return null;
  const end = text.indexOf(close, start);
  return text.slice(start, end < 0 ? undefined : end);
}
function field(xml, name) {
  return new RegExp(`<${name}>"?([\\s\\S]*?)"?</${name}>`).exec(xml)?.[1].trim() ?? "";
}
function clean(text) {
  return decode(text).replace(/^\[\d+\]\s*/, "").replace(/\s+/g, " ").trim();
}
function decode(text) {
  return text.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
}
// Phone numbers, plates and badge numbers have no place in a road status.
function isPrivate(text) {
  return /\d{3}[-. ]\d{3}[-. ]\d{4}|\bPV#|\bBM \d|\bLIC\b|\bPLATE\b/i.test(text);
}
function chpTime(value) {
  const m = /(\w{3})\s+(\d+)\s+(\d{4})\s+(\d+):(\d+)(AM|PM)/i.exec(value);
  if (!m) return "";
  return pacificToIso(Number(m[3]), monthNumber(m[1]), Number(m[2]), hour24(m[4], m[6]), Number(m[5]));
}
