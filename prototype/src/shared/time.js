const ZONE = "America/Los_Angeles";

// Caltrans and CHP give Pacific wall-clock times with no offset.
export function pacificToIso(year, month, day, hour, minute, second = 0) {
  const wall = Date.UTC(year, month - 1, day, hour, minute, second);
  let offset = offsetMinutes(new Date(wall));
  offset = offsetMinutes(new Date(wall - offset * 60000));
  return format(wall, offset);
}

export function toPacificIso(date) {
  const offset = offsetMinutes(date);
  return format(date.getTime() + offset * 60000, offset);
}

export function pacificDay(date) {
  return toPacificIso(date).slice(0, 10);
}

// "Tue Dec 29, 4:00 AM"
export function pacificLabel(iso) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: ZONE, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
  }).format(new Date(iso)).replace(/,/, "").replace(/\u202f/g, " ");
}

export function minutesBetween(earlierIso, now) {
  return Math.round((now.getTime() - new Date(earlierIso).getTime()) / 60000);
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
export function monthNumber(name) {
  return MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1;
}

export function hour24(hour, ampm) {
  return (Number(hour) % 12) + (/pm/i.test(ampm) ? 12 : 0);
}

const offsetFormat = new Intl.DateTimeFormat("en-US", { timeZone: ZONE, timeZoneName: "longOffset" });
function offsetMinutes(date) {
  const name = offsetFormat.formatToParts(date).find((p) => p.type === "timeZoneName").value;
  const [, sign, h, m] = /GMT([+-])(\d+):(\d+)/.exec(name);
  return (sign === "-" ? -1 : 1) * (Number(h) * 60 + Number(m));
}

function format(wallMs, offset) {
  const abs = Math.abs(offset);
  const zone = `${offset < 0 ? "-" : "+"}${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
  return new Date(wallMs).toISOString().slice(0, 19) + zone;
}
