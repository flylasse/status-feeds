// Caltrans human-readable road page (roads.dot.ca.gov/?roadnumber=80).
// Adds narrative restrictions (slides, roadwork, fog, truck screening) that signs omit.
import { hour24, monthNumber, pacificToIso } from "../time.js";

export function parseRoadText(html) {
  const text = html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
    .replace(/<\/?(p|br|h\d|div|hr|li|em)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#0?39;/g, "'")
    .replace(/&quot;/g, '"');
  const lines = text
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  const stamp = /as of \w+, (\w+) (\d+)\w*, (\d{4}) at (\d+):(\d+) (AM|PM)/i.exec(
    lines.join(" "),
  );
  const start = lines.findIndex((l) => l === "I 80");
  if (!stamp || start < 0) throw new Error("Caltrans road page layout not recognized");
  const [, month, day, year, hour, minute, ampm] = stamp;

  let region = "";
  const notices = [];
  for (const line of lines.slice(start + 1)) {
    if (/^(Back to Top|Conditions of Use)/i.test(line)) break;
    const heading = /^\[(.+?)\]\s*(.*)$/.exec(line);
    if (heading) region = heading[1];
    const notice = (heading ? heading[2] : line).replace(/^\*+/, "").trim();
    if (
      !notice ||
      /^No traffic restrictions/i.test(notice) ||
      /^Please research chain control/i.test(notice)
    ) {
      continue;
    }
    if (region && !/SIERRA|TAHOE/i.test(region)) continue;
    notices.push(notice);
  }

  return {
    as_of: pacificToIso(
      Number(year),
      monthNumber(month),
      Number(day),
      hour24(hour, ampm),
      Number(minute),
    ),
    notices,
  };
}

// True for mainline closures ("is closed from X to Y", "all lanes closed").
// False for truck-only, ramp-only, lane-only, rest-area, or scale closures.
export function mentionsMainlineClosure(notice) {
  if (!/\b(closed|closure|holding traffic|traffic hold)\b/i.test(notice)) return false;
  if (/\ball (lanes|traffic)\b/i.test(notice)) return true;
  return !/\b(trucks?|tractor[- ]?semitrailers?|semitrailers?|semi-?trucks?|big rigs?|commercial vehicles?|trailers?|ramps?|off-?ramps?|on-?ramps?|shoulder|rest area|lanes?|vista point|scales?|brake check)\b/i.test(
    notice,
  );
}

const CHAIN_R3 = /chains are required on all vehicles\s*[-–—]?\s*no exceptions|\bR-?3\b/i;
const CHAIN_R2 = /chains are required on all vehicles except 4-wheel-drive|\bR-?2\b/i;
const CHAIN_R1 = /chains or snow tires are required|\bR-?1\b/i;
const CHAIN_ANY = /chains are required/i;
const TRUCK_LINE =
  /\b(tractor[- ]?semitrailers?|trucks? are being screened|maximum chains|minimum chains|permit loads are prohibited|single drive axle)\b/i;
const WIND_LINE = /\bhigh wind advisory\b/i;

function compactBounds(text) {
  const m = /\bfrom\s+([^.]+?)\s+to\s+([^.(-]+?)(?:\s*\(|\s*-|$)/i.exec(text);
  if (!m) return null;
  return {
    from: m[1].replace(/\s*\([^)]*\)/g, "").trim(),
    to: m[2].replace(/\s*\([^)]*\)/g, "").trim(),
  };
}

function splitSentences(notices) {
  const joined = notices.join(" ").replace(/\s+/g, " ").trim();
  if (!joined) return [];
  // Caltrans groups distinct advisories separated by " - " before capitalized phrases or by sentences.
  return joined
    .split(/(?<=[.!?])\s+|\s+(?=(?:Is closed|Chains are required|Eastbound trucks|Westbound trucks|All (?:eastbound|westbound) trucks|A high wind advisory)\b)/i)
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseSection(sentences, dirWord) {
  let status = null;
  let chainLevel = null;
  let from = null;
  let to = null;
  let evidence = null;
  const truckNotes = [];

  for (const s of sentences) {
    if (WIND_LINE.test(s)) continue;
    if (TRUCK_LINE.test(s) && !/\ball (?:lanes|traffic|vehicles)\b/i.test(s)) {
      if (/closed.*tractor[- ]?semitrailer/i.test(s)) {
        const atMatch = /\bat\s+([^(-]+?)(?:\s*\(|\s*-|$)/i.exec(s);
        truckNotes.push(
          atMatch ? `tractor-semitrailers closed at ${atMatch[1].trim()}` : "tractor-semitrailers restricted",
        );
      } else if (/maximum chains/i.test(s)) {
        truckNotes.push("maximum chains required for trucks");
      } else if (/trucks? are being screened/i.test(s)) {
        truckNotes.push("trucks being screened");
      }
      continue;
    }

    if (mentionsMainlineClosure(s)) {
      status = "CLOSED";
      evidence = s;
      const b = compactBounds(s);
      if (b) ({ from, to } = b);
      continue;
    }

    if (CHAIN_R3.test(s)) {
      chainLevel = "R-3";
      if (status !== "CLOSED") status = "CHAINS";
      evidence = s;
      const b = compactBounds(s);
      if (b) ({ from, to } = b);
    } else if (CHAIN_R2.test(s)) {
      if (chainLevel !== "R-3") chainLevel = "R-2";
      if (status !== "CLOSED") status = "CHAINS";
      evidence = s;
      const b = compactBounds(s);
      if (b) ({ from, to } = b);
    } else if (CHAIN_R1.test(s)) {
      if (chainLevel !== "R-3" && chainLevel !== "R-2") chainLevel = "R-1";
      if (status !== "CLOSED") status = "CHAINS";
      evidence = s;
      const b = compactBounds(s);
      if (b) ({ from, to } = b);
    } else if (CHAIN_ANY.test(s)) {
      if (status !== "CLOSED") status = "CHAINS";
      evidence = s;
      const b = compactBounds(s);
      if (b) ({ from, to } = b);
    }
  }

  const trucks = [...new Set(truckNotes)].slice(0, 2).join("; ") || null;

  if (!status) {
    return {
      status: "OPEN",
      chain_level: null,
      from: null,
      to: null,
      trucks,
      last_changed_at: null,
      text: "Caltrans road page: no chain controls or closures reported (signs unavailable)",
    };
  }

  let text;
  if (status === "CLOSED") {
    const snippet = evidence.length > 90 ? `${evidence.slice(0, 89).trimEnd()}…` : evidence;
    text = `Caltrans road page: ${snippet}`;
  } else {
    const lvl = chainLevel ? `${chainLevel} chains` : "chains required";
    const span = from && to ? `, ${from} to ${to}` : "";
    text = `Caltrans road page: ${lvl}${span} (signs unavailable)`;
  }

  return {
    status,
    chain_level: chainLevel,
    from,
    to,
    trucks,
    last_changed_at: null,
    text: text.replace(/\b(eastbound|westbound)\b/gi, (m) => m.toLowerCase()),
  };
}

export function inferDirectionsFromRoadText(roadText) {
  if (!roadText || !roadText.as_of) return null;
  const buckets = { shared: [], eastbound: [], westbound: [] };
  let current = "shared";

  for (const raw of roadText.notices ?? []) {
    const line = String(raw ?? "").trim();
    if (!line) continue;
    if (/^For Eastbound Traffic:/i.test(line)) {
      current = "eastbound";
      continue;
    }
    if (/^For Westbound Traffic:/i.test(line)) {
      current = "westbound";
      continue;
    }
    if (WIND_LINE.test(line)) {
      current = "shared";
    }
    buckets[current].push(line);
  }

  const eastbound = parseSection(splitSentences([...buckets.shared, ...buckets.eastbound]), "eastbound");
  const westbound = parseSection(splitSentences([...buckets.shared, ...buckets.westbound]), "westbound");
  return {
    as_of: roadText.as_of,
    directions: { eastbound, westbound },
  };
}
