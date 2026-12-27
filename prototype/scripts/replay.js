// Answers the feed's requests from a folder of saved pages.
import { readFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { ALERTS_URL, CHP_URL, ROADS, SIGNS_URL, textUrl } from "../src/feeds/tahoe-roads/config.js";
import { pacificToIso } from "../src/shared/time.js";

export const FILES = {
  [SIGNS_URL]: "signs.json", [CHP_URL]: "chp.xml", [ALERTS_URL]: "alerts.json",
  ...Object.fromEntries(ROADS.flatMap((r) => [[textUrl(r.number), `road-${r.number}.html`], [r.forecast.url, `forecast-${r.number}.json`]])),
};

export function replay(folder, changes = {}) {
  return async (input) => {
    const url = String(input?.url ?? input);
    const file = FILES[url];
    if (!file) return new Response("not saved", { status: 404 });
    const change = changes[file];
    if (change === "down") return new Response("down", { status: 503 });
    const body = readFileSync(join(folder, file), "utf8");
    return new Response(change ? change(body) : body);
  };
}

// samples/2026-12-27T1052 was read just before 10:54 AM Pacific.
export function sampleTime(folder) {
  const [, y, mo, d, h, mi] = /(\d{4})-(\d\d)-(\d\d)T(\d\d)(\d\d)/.exec(basename(resolve(folder))).map(Number);
  return new Date(new Date(pacificToIso(y, mo, d, h, mi)).getTime() + 2 * 60000);
}
