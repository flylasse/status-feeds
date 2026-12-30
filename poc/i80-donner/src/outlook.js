// Deterministic Outlook rules: maps NWS alerts + quantitative summit gridpoints
// + planned Caltrans closures into expected chain control (R-1/R-2/R-3) and closure risk.
// Never modifies current EB/WB road facts.
import { CORRIDOR } from "./config.js";
import { pacificLabel } from "./time.js";

const RISK_RANK = {
  NONE: 0,
  POSSIBLE_R1: 1,
  LIKELY_R1_R2: 2,
  LIKELY_R2_HOLDS: 3,
  HIGH_CLOSURE_RISK: 4,
};

const RISK_LABEL = {
  NONE: "Clear; no chain controls expected",
  POSSIBLE_R1: "Possible R-1 chains",
  LIKELY_R1_R2: "R-1/R-2 chains likely",
  LIKELY_R2_HOLDS: "R-2/R-3 chains likely; brief holds possible",
  HIGH_CLOSURE_RISK: "R-2/R-3 & prolonged closures very likely",
};

function classifyDay(day, hasBlizzard, hasStormWarning, hasWatch, hasAdvisory) {
  const belowPass = day.min_snow_level_ft === null || day.min_snow_level_ft <= CORRIDOR.summitElevationFt + 400;
  const snow = belowPass ? day.snow_in : 0;
  const gust = day.max_gust_mph;
  const rate = day.peak_snow_rate_in_hr;

  if (hasBlizzard && snow >= 6) return "HIGH_CLOSURE_RISK";
  if ((snow >= 12 && gust >= 40) || rate >= 2 || (snow >= 16 && belowPass)) return "HIGH_CLOSURE_RISK";
  if (snow >= 6 || (snow >= 3 && gust >= 35) || (hasStormWarning && snow >= 4)) return "LIKELY_R2_HOLDS";
  if (snow >= 1.5 || day.ice_in >= 0.05 || (hasAdvisory && snow >= 0.5)) return "LIKELY_R1_R2";
  if (snow >= 0.3 || (hasWatch && belowPass)) return "POSSIBLE_R1";
  return "NONE";
}

function dayName(isoDay) {
  const d = new Date(`${isoDay}T12:00:00-08:00`);
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(d);
}

function alertAppliesOnDay(alert, isoDay) {
  const dayStart = new Date(`${isoDay}T00:00:00-08:00`).getTime();
  const dayEnd = new Date(`${isoDay}T23:59:59-08:00`).getTime();
  const start = alert.starts ? new Date(alert.starts).getTime() : 0;
  const end = alert.ends ? new Date(alert.ends).getTime() : Infinity;
  return start <= dayEnd && end >= dayStart;
}

export function buildOutlook({ alerts = [], gridpoints = null, plannedClosures = [] } = {}) {
  const daily = gridpoints?.daily ?? [];
  let overallRisk = "NONE";

  const windows = daily.slice(0, 4).map((d) => {
    const dayAlerts = alerts.filter((a) => alertAppliesOnDay(a, d.day));
    const hasBlizzard = dayAlerts.some((a) => /blizzard/i.test(a.event));
    const hasStormWarning = dayAlerts.some((a) => /winter storm warning/i.test(a.event));
    const hasWatch = dayAlerts.some((a) => /winter storm watch/i.test(a.event));
    const hasAdvisory = dayAlerts.some((a) => /winter weather advisory/i.test(a.event));

    const risk = classifyDay(d, hasBlizzard, hasStormWarning, hasWatch, hasAdvisory);
    if (RISK_RANK[risk] > RISK_RANK[overallRisk]) overallRisk = risk;

    return {
      day: d.day,
      label: dayName(d.day),
      risk,
      expected_controls: RISK_LABEL[risk],
      snow_in: d.snow_in,
      peak_snow_rate_in_hr: d.peak_snow_rate_in_hr,
      max_gust_mph: d.max_gust_mph,
      snow_level_ft:
        d.min_snow_level_ft !== null
          ? [d.min_snow_level_ft, d.max_snow_level_ft]
          : null,
      alerts: [...new Set(dayAlerts.map((a) => a.event))],
    };
  });

  // Fallback if gridpoints failed but active NWS alerts exist.
  if (!windows.length && alerts.length) {
    if (alerts.some((a) => /blizzard/i.test(a.event))) overallRisk = "HIGH_CLOSURE_RISK";
    else if (alerts.some((a) => /winter storm warning/i.test(a.event))) overallRisk = "LIKELY_R2_HOLDS";
    else if (alerts.some((a) => /watch|advisory/i.test(a.event))) overallRisk = "LIKELY_R1_R2";
  }

  const totalSnowIn = Math.round(windows.reduce((acc, w) => acc + w.snow_in, 0) * 10) / 10;
  const peakGustMph = Math.max(0, ...windows.map((w) => w.max_gust_mph));
  const topAlert = alerts.find((a) => /blizzard/i.test(a.event))
    ?? alerts.find((a) => /warning/i.test(a.event))
    ?? alerts[0]
    ?? null;

  const mainlinePlanned = plannedClosures
    .filter((c) => c.mainline_full)
    .map((c) => ({
      where: c.where,
      direction: c.direction,
      starts: pacificLabel(c.starts_at),
      work: c.work,
    }));

  const summaryParts = [];
  if (topAlert) {
    summaryParts.push(`${topAlert.event} (${pacificLabel(topAlert.starts)}–${pacificLabel(topAlert.ends)})`);
  }
  if (totalSnowIn > 0) summaryParts.push(`~${Math.round(totalSnowIn)}" snow over ${windows.length}d`);
  if (peakGustMph >= 30) summaryParts.push(`gusts to ${peakGustMph} mph`);
  summaryParts.push(RISK_LABEL[overallRisk]);

  return {
    overall_risk: overallRisk,
    expected_controls: RISK_LABEL[overallRisk],
    total_snow_in: totalSnowIn,
    peak_gust_mph: peakGustMph,
    active_alerts: alerts.map((a) => ({
      event: a.event,
      office: a.office,
      starts_at: a.starts,
      ends_at: a.ends,
    })),
    planned_mainline_closures: mainlinePlanned,
    windows,
    note: summaryParts.join("; "),
  };
}
