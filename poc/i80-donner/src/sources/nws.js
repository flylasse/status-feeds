// National Weather Service (both Sacramento STO and Reno REV):
// alerts, 7-day forecasts, quantitative summit gridpoints, and Area Forecast Discussions.
import { pacificDay } from "../time.js";

export function parseAlerts(text) {
  const data = JSON.parse(text);
  const features = data.features ?? [];
  const seen = new Set();
  const alerts = [];

  for (const f of features) {
    const p = f.properties ?? {};
    const event = p.event ?? "";
    const starts = p.onset ?? p.effective ?? null;
    const ends = p.ends ?? p.expires ?? null;
    const office = p.senderName ?? "";
    const key = `${event}|${office}|${starts}|${ends}`;
    if (seen.has(key)) continue;
    seen.add(key);

    alerts.push({
      id: f.id ?? key,
      office,
      event,
      severity: p.severity ?? "",
      starts,
      ends,
      sent: p.sent ?? p.effective ?? null,
      headline: p.headline ?? event,
      description: String(p.description ?? "").replace(/\s+/g, " ").trim().slice(0, 700),
    });
  }

  return {
    as_of: alerts.map((a) => a.sent).filter(Boolean).sort().at(-1) ?? null,
    alerts: alerts.sort((a, b) => String(a.starts).localeCompare(String(b.starts))),
  };
}

export function parseForecast(text, place) {
  const props = JSON.parse(text).properties ?? {};
  const periods = (props.periods ?? []).slice(0, 8).map((p) => ({
    name: p.name,
    startTime: p.startTime,
    endTime: p.endTime,
    isDaytime: Boolean(p.isDaytime),
    tempF: p.temperatureUnit === "C" ? Math.round(p.temperature * 9 / 5 + 32) : p.temperature,
    short: p.shortForecast,
    wind: p.windSpeed,
    text: p.detailedForecast,
  }));
  return {
    place,
    as_of: props.updateTime ?? null,
    periods,
  };
}

function parseIsoDurationHours(isoDur) {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$/.exec(String(isoDur ?? ""));
  if (!m) return 1;
  return (Number(m[1] ?? 0) * 24) + Number(m[2] ?? 0) + (Number(m[3] ?? 0) / 60);
}

function toInches(val, uom) {
  if (val === null || val === undefined) return 0;
  const u = String(uom ?? "").toLowerCase();
  if (u.includes("mm")) return val / 25.4;
  if (u.includes("cm")) return val / 2.54;
  if (u.includes("m") && !u.includes("mm")) return val * 39.3701;
  return val;
}

function toFeet(val, uom) {
  if (val === null || val === undefined) return null;
  const u = String(uom ?? "").toLowerCase();
  if (u.includes("ft")) return Math.round(val);
  if (u.includes("km")) return Math.round(val * 3280.84);
  return Math.round(val * 3.28084);
}

function toMph(val, uom) {
  if (val === null || val === undefined) return 0;
  const u = String(uom ?? "").toLowerCase();
  if (u.includes("km_h") || u.includes("km/h")) return val * 0.621371;
  if (u.includes("m_s") || u.includes("m/s")) return val * 2.23694;
  if (u.includes("kt")) return val * 1.15078;
  return val;
}

function expandSeries(prop, converter, distribute = false) {
  const uom = prop?.uom ?? "";
  const out = [];
  for (const item of prop?.values ?? []) {
    if (item.value === null || item.value === undefined) continue;
    const [startStr, durStr] = String(item.validTime ?? "").split("/");
    const startMs = new Date(startStr).getTime();
    if (Number.isNaN(startMs)) continue;
    const hours = Math.max(1, parseIsoDurationHours(durStr));
    const converted = converter(item.value, uom);
    if (converted === null) continue;
    out.push({
      startMs,
      endMs: startMs + hours * 3600000,
      hours,
      value: converted,
      perHour: distribute ? converted / hours : converted,
    });
  }
  return out;
}

export function parseGridpoints(text, { now = new Date(), days = 4 } = {}) {
  const props = JSON.parse(text).properties ?? {};
  const snow = expandSeries(props.snowfallAmount, toInches, true);
  const snowLevel = expandSeries(props.snowLevel, toFeet, false);
  const windGust = expandSeries(props.windGust, toMph, false);
  const ice = expandSeries(props.iceAccumulation, toInches, true);

  const nowMs = now.getTime();
  const endMs = nowMs + days * 24 * 3600000;
  const buckets = new Map();

  const ensureDay = (dayKey) => {
    if (!buckets.has(dayKey)) {
      buckets.set(dayKey, {
        day: dayKey,
        snow_in: 0,
        peak_snow_rate_in_hr: 0,
        min_snow_level_ft: null,
        max_snow_level_ft: null,
        max_gust_mph: 0,
        ice_in: 0,
      });
    }
    return buckets.get(dayKey);
  };

  for (let ms = Math.floor(nowMs / 3600000) * 3600000; ms < endMs; ms += 3600000) {
    const dayKey = pacificDay(new Date(ms));
    const b = ensureDay(dayKey);

    const s = snow.find((x) => ms >= x.startMs && ms < x.endMs);
    if (s) {
      b.snow_in += s.perHour;
      if (s.perHour > b.peak_snow_rate_in_hr) b.peak_snow_rate_in_hr = s.perHour;
    }

    const ic = ice.find((x) => ms >= x.startMs && ms < x.endMs);
    if (ic) b.ice_in += ic.perHour;

    const sl = snowLevel.find((x) => ms >= x.startMs && ms < x.endMs);
    if (sl) {
      b.min_snow_level_ft = b.min_snow_level_ft === null ? sl.value : Math.min(b.min_snow_level_ft, sl.value);
      b.max_snow_level_ft = b.max_snow_level_ft === null ? sl.value : Math.max(b.max_snow_level_ft, sl.value);
    }

    const wg = windGust.find((x) => ms >= x.startMs && ms < x.endMs);
    if (wg && wg.value > b.max_gust_mph) b.max_gust_mph = wg.value;
  }

  const daily = [...buckets.values()].map((b) => ({
    ...b,
    snow_in: Math.round(b.snow_in * 10) / 10,
    peak_snow_rate_in_hr: Math.round(b.peak_snow_rate_in_hr * 10) / 10,
    max_gust_mph: Math.round(b.max_gust_mph),
    ice_in: Math.round(b.ice_in * 100) / 100,
  }));

  return {
    as_of: props.updateTime ?? null,
    daily,
  };
}

export function extractAfdHighlights(productJson, officeLabel) {
  const text = String(productJson?.productText ?? "").replace(/\r\n/g, "\n");
  const keyMsgMatch = /\.KEY MESSAGES\.\.\.([\s\S]*?)(?:&&|\n\.[A-Z]|$)/.exec(text);
  const discussionMatch = /\.DISCUSSION\.\.\.([\s\S]*?)(?:&&|\n\.[A-Z]|$)/.exec(text);

  const clean = (s, max) =>
    String(s ?? "")
      .replace(/\n\s*/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, max);

  const keyMessages = clean(keyMsgMatch?.[1], 700);
  const rawDisc = discussionMatch?.[1] ?? "";
  // Prefer BLUF / Sierra section if present
  const blufMatch = /(BLUF:[\s\S]*?)(?:\n\n|\*\s+Get your)/i.exec(rawDisc);
  const discSnippet = clean(blufMatch ? blufMatch[1] : rawDisc, 600);

  return {
    office: officeLabel,
    as_of: productJson?.issuanceTime ?? null,
    key_messages: keyMessages,
    discussion: discSnippet,
  };
}
