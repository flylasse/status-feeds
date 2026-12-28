// CHP public incident log (media.chp.ca.gov/sa_xml/sa.xml), updated ~every minute.
// Fixes live XML quirks found Dec 28, 2026: spaces around `=` in attributes, CRLF endings,
// and holds/ETOs logged inside SLIDE / 1183 / 1125 incidents (not just CHAINS/CLOSURE logs).
import { CORRIDOR } from "../config.js";
import { hour24, monthNumber, pacificToIso } from "../time.js";

const LOG_TYPES = /CHAINS|CLOSURE|1013/i;
const ROUTINE = /^(MZP|SNOFL|SNOW Information|CHAINS|CZP)/i;
const TRUCK_SCALE = /\bscales?\b|\bCVEF\b/i;
const HOLD_OR_CLOSURE_TEXT =
  /\b(holding traffic|traffic hold|all lanes (?:blocked|closed)|full closure|road(?:way)? (?:is )?closed|closed (?:both|eb|wb|eastbound|westbound)|gates closed|escort(?:ing)?|eto\b)/i;
const VALLEY_NOISE =
  /\b(eureka rd|douglas blvd|atlantic st|riverside ave|roseville|rocklin|loomis|lincoln|citrus heights|sacramento|sr65|sr-?65|business 80|bus 80)\b/i;

function decodeXml(text) {
  return String(text ?? "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function field(xml, name) {
  const m = new RegExp(`<${name}>\\s*"?([\\s\\S]*?)"?\\s*</${name}>`, "i").exec(xml);
  return m ? decodeXml(m[1]).trim() : "";
}

function parseLatLon(raw) {
  const m = /^(\d{7,9}):(\d{7,10})$/.exec(String(raw ?? "").trim());
  if (!m) return null;
  return { lat: Number(m[1]) / 1e6, lon: -Number(m[2]) / 1e6 };
}

function chpTime(value) {
  const m = /(\w{3})\s+(\d+)\s+(\d{4})\s+(\d+):(\d+)(AM|PM)/i.exec(String(value ?? ""));
  if (!m) return "";
  return pacificToIso(
    Number(m[3]),
    monthNumber(m[1]),
    Number(m[2]),
    hour24(m[4], m[6]),
    Number(m[5]),
  );
}

// Strip phone numbers, plates, badge/unit IDs, tow dispatch lines, and driver descriptors.
export function isPrivateLine(text) {
  return /\d{3}[-. )\s]\d{3}[-. \s]\d{4}|\(\d{3}\)|\bPV#|\bBM\s*\d|\bLIC\b|\bPLATE\b|\bLP\b|\bC#\d|\bROTATION REQUEST\b|\b1039\b.*?\btow\b|\bRP\b|\bDRVR\b|\bOCCP\b|\bA\d{2}-\d{2,3}\b|\bLL\s*\d[A-Z]\b/i.test(
    text,
  );
}

export function scrubText(text) {
  return decodeXml(text)
    .replace(/^\[\d+\]\s*/, "")
    .replace(/\[Appended,[^\]]*\]\s*/gi, "")
    .replace(/\[Shared\]/gi, "")
    .replace(/\[Notification\]\s*/gi, "")
    .replace(/\b\d{3}[-. ]\d{3}[-. ]\d{4}\b/g, "")
    .replace(/\b(?:A\d{2}-\d{2,3}|\d+-\d{2,3})\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function inMountainCorridor(area, where, latLon) {
  if (!CORRIDOR.chpAreas.includes(area)) return false;
  if (VALLEY_NOISE.test(where)) return false;
  if (area === "Truckee" || area === "Gold Run") return true;
  if (latLon && latLon.lon >= CORRIDOR.minLon && latLon.lon <= CORRIDOR.maxLon) return true;
  return CORRIDOR.mountainPlaces.test(where);
}

function extractDispatchBlock(xml, centerId) {
  const re = new RegExp(`<Dispatch\\s+ID\\s*=\\s*"${centerId}"[^>]*>([\\s\\S]*?)</Dispatch>`, "i");
  return re.exec(xml)?.[1] ?? null;
}

export function parseChp(xml) {
  const incidents = [];
  const updates = [];
  let centersSeen = 0;

  for (const center of CORRIDOR.chpCenters) {
    const block = extractDispatchBlock(xml, center);
    if (block === null) continue;
    centersSeen++;

    const logMatches = block.matchAll(/<Log\s+ID\s*=\s*"([^"]+)"[^>]*>([\s\S]*?)<\/Log>/gi);
    for (const [, logId, part] of logMatches) {
      const type = field(part, "LogType");
      const location = field(part, "Location").replace(/^0\s+/, "");
      const desc = field(part, "LocationDesc");
      const area = field(part, "Area");
      const where = [location, desc].filter(Boolean).join(", ");
      const latLon = parseLatLon(field(part, "LATLON"));
      const logTime = chpTime(field(part, "LogTime"));

      const details = [
        ...part.matchAll(
          /<DetailTime>\s*"?(.*?)"?\s*<\/DetailTime>\s*<IncidentDetail>\s*"?([\s\S]*?)"?\s*<\/IncidentDetail>/gi,
        ),
      ]
        .map(([, time, raw]) => {
          const decoded = decodeXml(raw).replace(/\s+/g, " ").trim();
          return { time: chpTime(time), raw: decoded, text: scrubText(decoded) };
        })
        .filter((d) => d.text && !isPrivateLine(d.raw));

      if (LOG_TYPES.test(type)) {
        for (const d of details) {
          if (CORRIDOR.i80Mention.test(d.text) && !VALLEY_NOISE.test(d.text)) {
            updates.push({
              road: "i80",
              time: d.time || logTime,
              log_type: type.replace(/^\w+-/, ""),
              text: d.text.replace(/^\^\s*/, ""),
            });
          }
        }
      }

      const mentionsI80 =
        CORRIDOR.i80Mention.test(where) ||
        details.some((d) => CORRIDOR.i80Mention.test(d.text));
      if (!mentionsI80) continue;
      if (!inMountainCorridor(area, where, latLon)) continue;
      if (ROUTINE.test(type) || TRUCK_SCALE.test(where)) continue;

      const shortType = type.replace(/^[\w]+-/, "");
      const holdLines = details.filter((d) => HOLD_OR_CLOSURE_TEXT.test(d.text));
      for (const h of holdLines) {
        updates.push({
          road: "i80",
          time: h.time || logTime,
          log_type: shortType,
          text: h.text,
        });
      }

      incidents.push({
        id: logId,
        center,
        area,
        time: logTime,
        type: shortType,
        where: scrubText(where),
        details: details.slice(0, 4).map((d) => d.text),
      });
    }
  }

  if (!centersSeen) throw new Error("no CHP dispatch centers (TKCC/SACC) found in XML");

  // Deduplicate updates by time+text
  const seenUpd = new Set();
  const dedupedUpdates = updates
    .filter((u) => {
      const k = `${u.time}|${u.text.toUpperCase()}`;
      if (seenUpd.has(k)) return false;
      seenUpd.add(k);
      return true;
    })
    .sort((a, b) => b.time.localeCompare(a.time));

  return {
    as_of: dedupedUpdates[0]?.time || incidents[0]?.time || null,
    incidents: incidents.sort((a, b) => b.time.localeCompare(a.time)),
    updates: dedupedUpdates,
  };
}

// Used to cross-check CHP logs against Caltrans CC signs (triggers CHECK if CHP reports hold/closure).
export function mentionsChpClosureOrHold(chp) {
  const results = [];
  const checkText = (text, time, where = "") => {
    if (!text) return;
    if (TRUCK_SCALE.test(text) || TRUCK_SCALE.test(where)) return;
    if (/\b(open now|reopened|all lanes open|cleared|released)\b/i.test(text)) return;
    if (!/\b(holding traffic|traffic hold|full closure|all lanes (?:blocked|closed)|road(?:way)? (?:is )?closed|closed (?:both|eb|wb|eastbound|westbound)|gates closed)\b/i.test(text)) {
      return;
    }
    const eb = /\b(eb|eastbound|both directions|eb and wb|both ways)\b/i.test(`${text} ${where}`);
    const wb = /\b(wb|westbound|both directions|eb and wb|both ways)\b/i.test(`${text} ${where}`);
    results.push({
      text,
      time,
      directions: eb && wb ? ["eastbound", "westbound"] : eb ? ["eastbound"] : wb ? ["westbound"] : ["eastbound", "westbound"],
    });
  };

  for (const u of chp?.updates ?? []) checkText(u.text, u.time);
  for (const i of chp?.incidents ?? []) {
    if (/CLOSURE/i.test(i.type)) {
      checkText(`${i.type}: ${i.where} ${i.details[0] ?? ""}`, i.time, i.where);
    }
  }
  return results;
}
