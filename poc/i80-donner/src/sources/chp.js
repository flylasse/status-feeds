// CHP public incident log (media.chp.ca.gov/sa_xml/sa.xml), updated ~every minute.
// Fixes live XML quirks found Dec 28, 2026: spaces around `=` in attributes, CRLF endings,
// and holds/ETOs logged inside SLIDE / 1183 / 1125 incidents (not just CHAINS/CLOSURE logs).
import { CORRIDOR } from "../config.js";
import { hoursBetween, hour24, monthNumber, pacificToIso } from "../time.js";

const LOG_TYPES = /CHAINS|CLOSURE|1013/i;
const SNOW_LOG = /^SNOW Information/i;
const OTHER_HIGHWAY =
  /\b(?:SR|HWY|US)-?\s?(?:20|28|49|50|88|89|267)\b|\b(?:CARSON|EMERALD BAY|ECHO SUMMIT|DONNER PASS RD)\b/i;
const SNOW_CONTROL_DETAIL =
  /\b(chain(?:s| control)?|r-?[0123]\b|trucks?|semi'?s?|holding traffic|traffic hold|closed|closure|escort|eto\b)\b/i;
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
    .replace(/\b(?:A\d{2}-\d{2,3}|\d{1,3}-[A-Z]\d{1,3}|\d+-\d{2,3})\b/g, "")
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

      if (SNOW_LOG.test(type) && inMountainCorridor(area, where, latLon)) {
        const isI80SnowLog =
          !OTHER_HIGHWAY.test(where) &&
          (CORRIDOR.i80Mention.test(where) ||
            (/\b(?:eb|wb|eastbound|westbound)\b/i.test(where) && CORRIDOR.mountainPlaces.test(where)));
        const dirHint = /\b(eb|eastbound)\b/i.test(where)
          ? "EB"
          : /\b(wb|westbound)\b/i.test(where)
            ? "WB"
            : null;
        for (const d of details) {
          if (VALLEY_NOISE.test(d.text) || OTHER_HIGHWAY.test(d.text) || TRUCK_SCALE.test(d.text)) {
            continue;
          }
          if ((isI80SnowLog || CORRIDOR.i80Mention.test(d.text)) && SNOW_CONTROL_DETAIL.test(d.text)) {
            let cleaned = d.text.replace(/^\^\s*/, "");
            if (isI80SnowLog && dirHint && !/\b(eb|wb|eastbound|westbound)\b/i.test(cleaned)) {
              cleaned = `I-80 ${dirHint} ${cleaned}`;
            }
            updates.push({
              road: "i80",
              time: d.time || logTime,
              log_type: "Snow Information",
              text: cleaned,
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

const CHP_CLEAR_CHAINS =
  /\b(neg(?:ative)?\s+chain\s+control|chains?\s+(?:lifted|dropped|removed|off)|r-?0\b)/i;
const CHP_REOPEN = /\b(open now|reopened|all lanes open|cleared|released)\b/i;
const CHP_TRUCK_ONLY =
  /\b(trucks?|semi'?s?|tractor[- ]?semitrailers?|big rigs?|commercial)\b/i;
const CHP_CLOSED =
  /\b(full closure|all lanes (?:blocked|closed)|road(?:way)? (?:is )?closed|closed (?:both|eb|wb|eastbound|westbound)|gates closed|(?:\^?80|i-?80).*?\bclosed\b)\b/i;
const CHP_HOLD_OR_ESCORT = /\b(holding traffic|traffic hold|escort(?:ing)?)\b/i;
const CHP_CHAIN_LVL = /\bR-?([123])\b/i;
const CHP_CHAIN_WORDS = /\b(chain control|chains? required)\b/i;
const CHP_TRUCK_RESTR =
  /\b(trucks?\s+(?:being\s+)?turned|trucks?\s+at\s+(?:maximum|max|minimum|min)|semi'?s?\s+screened|turning\s+single\s+drive|trucks?\s+held)\b/i;

function targetDirs(text) {
  const hasEb = /\b(eb|eastbound|e\/b|both directions|both ways|eb\s*(?:and|&|\/)\s*wb)\b/i.test(text);
  const hasWb = /\b(wb|westbound|w\/b|both directions|both ways|eb\s*(?:and|&|\/)\s*wb)\b/i.test(text);
  if (hasEb && !hasWb) return ["eastbound"];
  if (hasWb && !hasEb) return ["westbound"];
  return ["eastbound", "westbound"];
}

function conciseTruckNote(raw) {
  return String(raw ?? "")
    .replace(/^\^\s*/, "")
    .replace(/^(?:I-?\s?80|80)\s+(?:(?:EB|WB|EASTBOUND|WESTBOUND)\s+)?/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function conciseChpEvidence(raw) {
  const clean = String(raw ?? "")
    .replace(/^\^\s*/, "")
    .replace(/\s+/g, " ")
    .trim();
  return clean.length > 72 ? `${clean.slice(0, 71).trimEnd()}…` : clean;
}

export function inferDirectionsFromChp(chp, { now = new Date(), maxAgeHours = 24 } = {}) {
  const updates = (chp?.updates ?? []).filter((u) => {
    if (!u?.text) return false;
    if (!u.time) return true;
    const ageH = hoursBetween(u.time, now);
    return ageH !== null && ageH <= maxAgeHours && ageH >= -1;
  });

  const chronological = [...updates].sort((a, b) =>
    String(a.time ?? "").localeCompare(String(b.time ?? "")),
  );

  const state = {
    eastbound: { status: null, chain_level: null, trucks: [], last_changed_at: null, evidence: null },
    westbound: { status: null, chain_level: null, trucks: [], last_changed_at: null, evidence: null },
  };
  let newestMatchedTime = null;
  const markTime = (t) => {
    if (t && (!newestMatchedTime || t > newestMatchedTime)) newestMatchedTime = t;
  };

  for (const u of chronological) {
    const text = String(u.text ?? "").trim();
    if (!text || TRUCK_SCALE.test(text)) continue;
    const dirs = targetDirs(text);
    const isTruckOnly = CHP_TRUCK_ONLY.test(text) && !/\ball (?:lanes|traffic|vehicles)\b/i.test(text);
    const time = u.time || null;

    if (CHP_CLEAR_CHAINS.test(text)) {
      for (const d of dirs) {
        const s = state[d];
        s.chain_level = null;
        s.status = "CHECK";
        s.evidence = text;
        if (time) s.last_changed_at = time;
      }
      markTime(time);
      continue;
    }

    if (CHP_REOPEN.test(text)) {
      for (const d of dirs) {
        const s = state[d];
        if (["CLOSED", "HELD", "ESCORT"].includes(s.status)) {
          s.status = s.chain_level ? "CHAINS" : "CHECK";
          s.evidence = text;
          if (time) s.last_changed_at = time;
        }
      }
      markTime(time);
      continue;
    }

    if (!isTruckOnly && CHP_CLOSED.test(text)) {
      for (const d of dirs) {
        const s = state[d];
        s.status = "CLOSED";
        s.evidence = text;
        if (time) s.last_changed_at = time;
      }
      markTime(time);
      continue;
    }

    if (!isTruckOnly && CHP_HOLD_OR_ESCORT.test(text)) {
      const nextStatus = /\bescort/i.test(text) ? "ESCORT" : "HELD";
      for (const d of dirs) {
        const s = state[d];
        s.status = nextStatus;
        s.evidence = text;
        if (time) s.last_changed_at = time;
      }
      markTime(time);
      continue;
    }

    const lvlMatch = CHP_CHAIN_LVL.exec(text);
    if (lvlMatch || CHP_CHAIN_WORDS.test(text)) {
      for (const d of dirs) {
        const s = state[d];
        if (lvlMatch) s.chain_level = `R-${lvlMatch[1]}`;
        if (!s.status || s.status === "CHECK" || s.status === "CHAINS") {
          s.status = "CHAINS";
        }
        s.evidence = text;
        if (time) s.last_changed_at = time;
      }
      markTime(time);
      continue;
    }

    if (CHP_TRUCK_RESTR.test(text)) {
      const note = conciseTruckNote(text);
      for (const d of dirs) {
        const s = state[d];
        if (note && !s.trucks.includes(note)) {
          s.trucks.push(note);
          if (s.trucks.length > 2) s.trucks.shift();
        }
        if (!s.status) {
          s.status = "CHECK";
          s.evidence = text;
        }
        if (time) s.last_changed_at = time;
      }
      markTime(time);
    }
  }

  for (const h of mentionsChpClosureOrHold(chp)) {
    const isFresh =
      !h.time || (() => {
        const ageH = hoursBetween(h.time, now);
        return ageH !== null && ageH <= maxAgeHours && ageH >= -1;
      })();
    if (!isFresh) continue;
    const nextStatus = /\b(closed|closure)\b/i.test(h.text) ? "CLOSED" : "HELD";
    for (const d of h.directions) {
      const s = state[d];
      if (s.status !== "CLOSED") {
        s.status = nextStatus;
        s.evidence = h.text;
        if (h.time) s.last_changed_at = h.time;
        markTime(h.time);
      }
    }
  }

  const buildEntry = (d) => {
    const s = state[d];
    if (!s.status) return null;
    const ev = conciseChpEvidence(s.evidence);
    let text;
    if (s.status === "CHAINS") {
      const lvl = s.chain_level ? `${s.chain_level} chains` : "chains active";
      text = `CHP log: ${lvl} (${ev})`;
    } else if (s.status === "CLOSED") {
      text = `CHP log: closure (${ev})`;
    } else if (s.status === "HELD" || s.status === "ESCORT") {
      text = `CHP log: ${s.status.toLowerCase()} (${ev})`;
    } else {
      text = `CHP log: ${ev}`;
    }
    return {
      status: s.status,
      chain_level: s.chain_level,
      from: null,
      to: null,
      trucks: s.trucks.length ? s.trucks.join("; ") : null,
      last_changed_at: s.last_changed_at,
      text,
    };
  };

  const eastbound = buildEntry("eastbound");
  const westbound = buildEntry("westbound");
  if (!eastbound && !westbound) return null;
  return {
    as_of: newestMatchedTime || chp?.as_of || null,
    directions: { eastbound, westbound },
  };
}
