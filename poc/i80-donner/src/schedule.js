// Pacific daytime/nighttime polling schedule and POC expiration helpers.

export function pacificHour(date = new Date()) {
  const hourStr = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    hour: "2-digit",
    hour12: false,
  }).format(date);
  const hour = Number.parseInt(hourStr, 10);
  return hour === 24 ? 0 : hour;
}

export function readScheduleConfig(env = {}) {
  return {
    dayStartHour: Number(env.DAY_START_HOUR ?? 4),
    dayEndHour: Number(env.DAY_END_HOUR ?? 21),
    dayIntervalMinutes: Number(env.DAY_INTERVAL_MINUTES ?? 15),
    nightIntervalMinutes: Number(env.NIGHT_INTERVAL_MINUTES ?? 60),
    stopAfterIso: env.POC_STOP_AFTER ? String(env.POC_STOP_AFTER).trim() : null,
  };
}

export function isDaytime(now = new Date(), cfg = readScheduleConfig()) {
  const h = pacificHour(now);
  return h >= cfg.dayStartHour && h < cfg.dayEndHour;
}

export function currentIntervalMinutes(now = new Date(), cfg = readScheduleConfig()) {
  return isDaytime(now, cfg) ? cfg.dayIntervalMinutes : cfg.nightIntervalMinutes;
}

export function effectiveStaleMinutes(now = new Date(), cfg = readScheduleConfig(), baseStaleMinutes = 20) {
  return Math.max(baseStaleMinutes, currentIntervalMinutes(now, cfg) * 2 + 15);
}

export function isPastStopAfter(now = new Date(), cfg = readScheduleConfig()) {
  if (!cfg.stopAfterIso) return false;
  const cutoffMs = Date.parse(cfg.stopAfterIso);
  if (!Number.isFinite(cutoffMs)) return false;
  return now.getTime() > cutoffMs;
}
