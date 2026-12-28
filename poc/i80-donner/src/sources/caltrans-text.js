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
  return !/\b(trucks?|ramps?|off-?ramps?|on-?ramps?|shoulder|rest area|lanes?|vista point|scales?|brake check)\b/i.test(
    notice,
  );
}
