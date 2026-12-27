// Caltrans chain control signs, updated every minute. This source alone decides
// the status and chain level of each direction.
import { DIRECTIONS, ROADS } from "../config.js";
import { pacificToIso } from "../../../shared/time.js";

const CHAIN = { "R-1": 1, "R-1 MODIFIED": 1, "R-2": 2, "R-3": 3 };
const CLOSED = ["RC", "ROAD CLOSED"];
const CALM = ["R-0", "W"];
const TRUCKS = {
  MIN: "minimum chains", MAX: "maximum chains", TS: "stopped for chain checks", TH: "held",
  TTA: "truck-trailers turned around", TTS: "single-axle truck-trailers turned around",
  TTSD: "single-axle doubles turned around",
};
const SHORT_NAMES = { DLI: "Donner Lake" };

export function parseSigns(text) {
  const signs = JSON.parse(text).data.map(({ cc }) => ({
    index: cc.index,
    route: cc.location.route,
    direction: cc.location.direction === "East" ? "eastbound" : cc.location.direction === "West" ? "westbound" : null,
    place: placeName(cc.location.locationName),
    milepost: Number(cc.location.milepost),
    holdingOnly: /holding only/i.test(cc.location.locationName),
    truckSign: /-\d+[a-z]$/.test(cc.index),
    inService: cc.inService !== "false",
    status: cc.statusData.status.trim().toUpperCase(),
    recordDate: cc.recordTimestamp.recordDate,
    recordTime: cc.recordTimestamp.recordTime,
  }));
  if (!signs.length) throw new Error("no signs in the file");
  const newest = signs.map((s) => `${s.recordDate} ${s.recordTime}`).sort().at(-1);
  const [year, month, day, hour, minute, second] = newest.split(/[-: ]/).map(Number);

  const roads = {};
  for (const road of ROADS) {
    roads[road.key] = {};
    for (const direction of DIRECTIONS) {
      roads[road.key][direction] = readDirection(
        signs.filter((s) => s.route === road.signRoute && s.direction === direction),
        direction,
        direction === "eastbound" ? road.eastEnd : road.westEnd,
      );
    }
  }
  return { as_of: pacificToIso(year, month, day, hour, minute, second), roads };
}

export function readDirection(signs, direction, endLabel) {
  const inOrder = signs
    .filter((s) => s.inService && s.status !== "NOT REPORTED")
    .sort((a, b) => (direction === "eastbound" ? 1 : -1) * (a.milepost - b.milepost));
  const cars = inOrder.filter((s) => !s.truckSign && !(s.status in TRUCKS));
  const result = { status: "UNKNOWN", chain_level: null, from: null, to: null, trucks: truckText(inOrder), text: "No sign data" };
  if (!cars.length) return result;

  const first = (test) => cars.find(test)?.place;
  const closedAt = first((s) => CLOSED.includes(s.status));
  const heldAt = first((s) => s.status === "HT");
  const escortAt = first((s) => s.status === "ESC");
  const odd = cars.find((s) => !(s.status in CHAIN) && ![...CLOSED, ...CALM, "HT", "ESC", "VM"].includes(s.status));
  const segments = chainSegments(cars.filter((s) => !s.holdingOnly), endLabel);
  const chains = segments.map((s) => `${s.level} chains, ${s.from === s.to ? `at ${s.from}` : `${s.from} to ${s.to}`}`).join("; ");
  if (segments.length) {
    result.chain_level = segments.map((s) => s.level).sort((a, b) => CHAIN[b] - CHAIN[a])[0];
    result.from = segments[0].from;
    result.to = segments.at(-1).to;
  }

  const set = (status, text) => Object.assign(result, { status, text: chains && status !== "CHAINS" ? `${text}; ${chains}` : text });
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

// Neighboring signs with the same level make one stretch. When the last sign on
// the road still shows chains, no sign says where they end, so use the road's end.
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

function placeName(raw) {
  const name = raw.replace(/\(.*?\)/g, "").split(" - ")[0].replace(/[,\s]+$/, "").trim();
  return SHORT_NAMES[name] ?? name;
}
