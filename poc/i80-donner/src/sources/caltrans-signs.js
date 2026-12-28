// Caltrans District 3 Chain Control signs (updated ~every minute).
// This source alone decides the primary status, chain level, and last sign change time.
import { CORRIDOR } from "../config.js";
import { hoursBetween, pacificToIso } from "../time.js";

const CHAIN = { "R-1": 1, "R-1 MODIFIED": 1, "R-2": 2, "R-3": 3 };
const CLOSED = ["RC", "ROAD CLOSED"];
const CALM = ["R-0", "W"];
const TRUCKS = {
  MIN: "minimum chains",
  MAX: "maximum chains",
  TS: "stopped for chain checks",
  TH: "held",
  TTA: "truck-trailers turned around",
  TTS: "single-axle truck-trailers turned around",
  TTSD: "single-axle doubles turned around",
};
const SHORT_NAMES = { DLI: "Donner Lake" };

function parseStamp(dateStr, timeStr) {
  if (!dateStr || !timeStr) return null;
  const parts = `${dateStr} ${timeStr}`.split(/[-: ]/).map(Number);
  if (parts.length < 6 || parts.some((n) => Number.isNaN(n))) return null;
  return pacificToIso(parts[0], parts[1], parts[2], parts[3], parts[4], parts[5]);
}

function placeName(raw) {
  const name = String(raw ?? "")
    .replace(/\(.*?\)/g, "")
    .split(" - ")[0]
    .replace(/[,\s]+$/, "")
    .trim();
  return SHORT_NAMES[name] ?? name;
}

export function parseSigns(text, { now = new Date(), historyWindowHours = 48 } = {}) {
  const parsed = JSON.parse(text);
  const all = (parsed.data ?? []).map(({ cc }) => ({
    index: cc.index,
    route: cc.location?.route ?? "",
    direction:
      cc.location?.direction === "East"
        ? "eastbound"
        : cc.location?.direction === "West"
          ? "westbound"
          : null,
    place: placeName(cc.location?.locationName),
    milepost: Number(cc.location?.milepost),
    holdingOnly: /holding only/i.test(cc.location?.locationName ?? ""),
    truckSign: /-\d+[a-z]$/i.test(cc.index ?? ""),
    inService: String(cc.inService).toLowerCase() !== "false",
    status: String(cc.statusData?.status ?? "").trim().toUpperCase(),
    statusDesc: String(cc.statusData?.statusDescription ?? "").trim(),
    changedAt: parseStamp(
      cc.statusData?.statusTimestamp?.statusDate,
      cc.statusData?.statusTimestamp?.statusTime,
    ),
    recordAt: parseStamp(
      cc.recordTimestamp?.recordDate,
      cc.recordTimestamp?.recordTime,
    ),
  }));

  if (!all.length) throw new Error("no signs in feed");
  const i80 = all.filter((s) => s.route === CORRIDOR.route && s.direction);
  if (!i80.length) throw new Error("no I-80 signs in feed");

  const newest = i80
    .map((s) => s.recordAt)
    .filter(Boolean)
    .sort()
    .at(-1) ?? all.map((s) => s.recordAt).filter(Boolean).sort().at(-1);

  const directions = {};
  for (const direction of ["eastbound", "westbound"]) {
    directions[direction] = readDirection(
      i80.filter((s) => s.direction === direction),
      direction,
      direction === "eastbound" ? CORRIDOR.eastEnd : CORRIDOR.westEnd,
    );
  }

  // Group sign transitions within the History Window to reveal when controls began or lifted.
  const recentMap = new Map();
  for (const s of i80) {
    if (!s.inService || !s.changedAt) continue;
    const ageH = hoursBetween(s.changedAt, now);
    if (ageH === null || ageH < -0.5 || ageH > historyWindowHours) continue;
    const bucketKey = `${s.changedAt.slice(0, 16)}|${s.direction}|${s.status}`;
    if (!recentMap.has(bucketKey)) {
      recentMap.set(bucketKey, {
        at: s.changedAt,
        direction: s.direction,
        status: s.status,
        places: [],
        signCount: 0,
      });
    }
    const bucket = recentMap.get(bucketKey);
    bucket.signCount++;
    if (s.place && !bucket.places.includes(s.place)) bucket.places.push(s.place);
  }

  const recentSignChanges = [...recentMap.values()]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 12);

  return {
    as_of: newest,
    directions,
    recent_sign_changes: recentSignChanges,
    sign_count: i80.length,
  };
}

export function readDirection(signs, direction, endLabel) {
  const inOrder = signs
    .filter((s) => s.inService && s.status && s.status !== "NOT REPORTED")
    .sort((a, b) => (direction === "eastbound" ? 1 : -1) * (a.milepost - b.milepost));
  const cars = inOrder.filter((s) => !s.truckSign && !(s.status in TRUCKS));
  const lastChangedAt = inOrder
    .map((s) => s.changedAt)
    .filter(Boolean)
    .sort()
    .at(-1) ?? null;

  const result = {
    status: "UNKNOWN",
    chain_level: null,
    from: null,
    to: null,
    trucks: truckText(inOrder),
    last_changed_at: lastChangedAt,
    text: "No sign data",
  };
  if (!cars.length) return result;

  const first = (test) => cars.find(test)?.place;
  const closedAt = first((s) => CLOSED.includes(s.status));
  const heldAt = first((s) => s.status === "HT");
  const escortAt = first((s) => s.status === "ESC");
  const odd = cars.find(
    (s) => !(s.status in CHAIN) && ![...CLOSED, ...CALM, "HT", "ESC", "VM"].includes(s.status),
  );
  const segments = chainSegments(
    cars.filter((s) => !s.holdingOnly),
    endLabel,
  );
  const chains = segments
    .map((s) => `${s.level} chains, ${s.from === s.to ? `at ${s.from}` : `${s.from} to ${s.to}`}`)
    .join("; ");

  if (segments.length) {
    result.chain_level = segments.map((s) => s.level).sort((a, b) => CHAIN[b] - CHAIN[a])[0];
    result.from = segments[0].from;
    result.to = segments.at(-1).to;
  }

  const set = (status, text) =>
    Object.assign(result, {
      status,
      text: chains && status !== "CHAINS" ? `${text}; ${chains}` : text,
    });

  if (closedAt) return set("CLOSED", `Closed at ${closedAt}`);
  if (heldAt) return set("HELD", `Traffic held at ${heldAt}`);
  if (escortAt) return set("ESCORT", `CHP escort from ${escortAt}`);
  if (odd) return set("CHECK", `Caltrans sign shows "${odd.status}" at ${odd.place}`);
  if (segments.length) return set("CHAINS", chains);
  const meteredAt = first((s) => s.status === "VM");
  if (meteredAt) return set("METERED", `Traffic metered at ${meteredAt}`);
  const snowAt = first((s) => s.status === "W");
  return set("OPEN", snowAt ? `Open, watch for snow at ${snowAt}` : "Open, no chain controls");
}

function chainSegments(cars, endLabel) {
  const segments = [];
  cars.forEach((sign, i) => {
    if (!(sign.status in CHAIN)) return;
    const previous = i > 0 && cars[i - 1].status === sign.status ? segments.at(-1) : null;
    const to = i === cars.length - 1 ? endLabel : sign.place;
    if (previous) previous.to = to;
    else segments.push({ level: sign.status, from: sign.place, to });
  });
  return segments;
}

function truckText(signs) {
  const parts = [];
  for (const [code, words] of Object.entries(TRUCKS)) {
    const places = [...new Set(signs.filter((s) => s.status === code).map((s) => s.place))];
    if (!places.length) continue;
    parts.push(code === "MIN" || code === "MAX" ? words : `${words} at ${places.join(", ")}`);
  }
  const closed = signs.find((s) => s.truckSign && [...CLOSED, "HT"].includes(s.status));
  if (closed) parts.unshift(`closed or held at ${closed.place}`);
  return parts.length ? parts.join("; ") : null;
}
