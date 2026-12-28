// Pacific timezone helpers (America/Los_Angeles) using Intl so PST/PDT stay exact.

const TZ = "America/Los_Angeles";

const PARTS_FMT = new Intl.DateTimeFormat("en-US", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

const LABEL_FMT = new Intl.DateTimeFormat("en-US", {
  timeZone: TZ,
  weekday: "short",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

const SHORT_LABEL_FMT = new Intl.DateTimeFormat("en-US", {
  timeZone: TZ,
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

const MONTHS = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

export function monthNumber(name) {
  return MONTHS[String(name).trim().toLowerCase()] ?? null;
}

export function hour24(hour, ampm) {
  const h = Number(hour) % 12;
  return String(ampm).toUpperCase() === "PM" ? h + 12 : h;
}

function tzParts(date) {
  const map = {};
  for (const p of PARTS_FMT.formatToParts(date)) {
    if (p.type !== "literal") map[p.type] = Number(p.value);
  }
  return map;
}

function offsetMinutesAt(date) {
  const p = tzParts(date);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  const realUtc = Math.floor(date.getTime() / 1000) * 1000;
  return Math.round((asUtc - realUtc) / 60000);
}

function formatOffset(offsetMin) {
  const sign = offsetMin >= 0 ? "+" : "-";
  const abs = Math.abs(offsetMin);
  const hh = String(Math.floor(abs / 60)).padStart(2, "0");
  const mm = String(abs % 60).padStart(2, "0");
  return `${sign}${hh}:${mm}`;
}

const pad = (n) => String(n).padStart(2, "0");

export function toPacificIso(input) {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return null;
  const p = tzParts(date);
  const off = formatOffset(offsetMinutesAt(date));
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}:${pad(p.second)}${off}`;
}

export function pacificToIso(year, month, day, hour = 0, minute = 0, second = 0) {
  const utcGuess = Date.UTC(year, month - 1, day, hour, minute, second);
  const off1 = offsetMinutesAt(new Date(utcGuess));
  const candidate = new Date(utcGuess - off1 * 60000);
  const off2 = offsetMinutesAt(candidate);
  const exact = new Date(utcGuess - off2 * 60000);
  return toPacificIso(exact);
}

export function pacificDay(input) {
  const iso = toPacificIso(input);
  return iso ? iso.slice(0, 10) : "";
}

export function pacificLabel(input) {
  if (!input) return "";
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return "";
  return LABEL_FMT.format(date);
}

export function pacificShortLabel(input) {
  if (!input) return "";
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return "";
  return SHORT_LABEL_FMT.format(date);
}

export function minutesBetween(from, to) {
  const a = new Date(from).getTime();
  const b = new Date(to).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.round((b - a) / 60000);
}

export function hoursBetween(from, to) {
  const a = new Date(from).getTime();
  const b = new Date(to).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return (b - a) / 3600000;
}

export function formatRelativeAge(iso, now) {
  const mins = minutesBetween(iso, now);
  if (mins === null) return "";
  if (mins < 2) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 36) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  return `${days}d ago`;
}
