// The road page that people read on the Caltrans website. It adds what the signs
// can't say: slides, roadwork, fog, truck rules. It can lag behind the signs.
import { hour24, monthNumber, pacificToIso } from "../../../shared/time.js";

export function parseRoadPage(html, road) {
  const text = html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
    .replace(/<\/?(p|br|h\d|div|hr|li|em)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#0?39;/g, "'").replace(/&quot;/g, '"');
  const lines = text.split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);

  const stamp = /as of \w+, (\w+) (\d+)\w*, (\d{4}) at (\d+):(\d+) (AM|PM)/i.exec(lines.join(" "));
  const start = lines.findIndex((l) => l === road.textHeading);
  if (!stamp || start < 0) throw new Error("page layout not recognized");
  const [, month, day, year, hour, minute, ampm] = stamp;

  // "[IN THE NORTHERN CALIFORNIA AREA & SIERRA NEVADA]" starts a region.
  let region = "";
  const notices = [];
  for (const line of lines.slice(start + 1)) {
    if (/^(Back to Top|Conditions of Use)/i.test(line)) break;
    const heading = /^\[(.+?)\]\s*(.*)$/.exec(line);
    if (heading) region = heading[1];
    const notice = (heading ? heading[2] : line).replace(/^\*+/, "").trim();
    if (!notice || /^No traffic restrictions/i.test(notice) || /^Please research chain control/i.test(notice)) continue;
    if (region && !/SIERRA|TAHOE/i.test(region)) continue;
    notices.push(notice);
  }
  return {
    as_of: pacificToIso(Number(year), monthNumber(month), Number(day), hour24(hour, ampm), Number(minute)),
    notices,
  };
}

// True for "is closed from X to Y". False for truck-only or ramp-only closures.
export function mentionsClosure(notice) {
  if (!/\bclosed\b/i.test(notice)) return false;
  if (/\ball (lanes|traffic)\b/i.test(notice)) return true;
  return !/\b(trucks?|ramps?|shoulder|rest area|lanes?|vista point)\b/i.test(notice);
}
