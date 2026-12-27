import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { ROADS } from "../src/feeds/tahoe-roads/config.js";
import { mentionsClosure, parseRoadPage } from "../src/feeds/tahoe-roads/sources/caltrans-text.js";
import { parseChp } from "../src/feeds/tahoe-roads/sources/chp.js";
import { pacificToIso } from "../src/shared/time.js";

const read = (file) => readFileSync(new URL(`../samples/2026-12-27T1052/${file}`, import.meta.url), "utf8");

test("the road page keeps the mountain notices and its own time", () => {
  const page = parseRoadPage(read("road-80.html"), ROADS[0]);
  assert.equal(page.as_of, "2026-12-27T10:52:00-08:00");
  assert.equal(page.notices.length, 5);
  assert.match(page.notices[0], /^For Eastbound Traffic: Chains are required .* Nevada State line/);
  assert.ok(!page.notices.some((n) => /fog/.test(n)), "the Bay Area fog notice is left out");
  assert.throws(() => parseRoadPage("<html>Maintenance</html>", ROADS[0]), /layout/);
});

test("closures that matter to cars are told from truck, ramp and lane closures", () => {
  assert.ok(mentionsClosure("Is closed from Meyers to Twin Bridges (El Dorado Co) - Due to a rock slide"));
  assert.ok(mentionsClosure("All lanes are closed at Kingvale"));
  assert.ok(!mentionsClosure("Eastbound is closed to trucks at Applegate"));
  assert.ok(!mentionsClosure("The westbound off-ramp is closed at Alta"));
  assert.ok(!mentionsClosure("Chains are required from Nyack to Boca"));
});

test("the CHP log gives chain updates and incidents on the two roads only", () => {
  const { incidents, updates } = parseChp(read("chp.xml"));
  assert.deepEqual(updates.slice(0, 3).map((u) => u.road), ["i80", "i80", "i80"]);
  assert.ok(updates.some((u) => u.text === "80 EB R2 KINGVALE ATO BOCA" && u.time === "2026-12-27T10:36:00-08:00"));
  assert.ok(updates.some((u) => u.road === "us50" && /FREDS PLACE TO MEYERS/.test(u.text)));
  assert.ok(!updates.some((u) => /SR267|SR28|SR89/.test(u.text)));
  assert.deepEqual(incidents.map((i) => i.where), ["Us50, WB IN ROUNDABOUT"], "side roads and the truck scale are left out");
});

test("phone, plate and badge details never leave the CHP parser", () => {
  const xml = read("chp.xml").replace("[1] TC INTO BANK", "[1] CALL 555-010-0100").replace("[3] 3 OCCP ONE GETTINNG OUT OF VEH", "[3] 13-S1 PV# 1 BM 2");
  assert.deepEqual(parseChp(xml).incidents[0].details, []);
});

test("Pacific times get the right offset in winter, summer and on the change days", () => {
  assert.equal(pacificToIso(2026, 12, 27, 10, 52), "2026-12-27T10:52:00-08:00");
  assert.equal(pacificToIso(2026, 7, 1, 0, 5), "2026-07-01T00:05:00-07:00");
  assert.equal(pacificToIso(2026, 3, 8, 3, 30), "2026-03-08T03:30:00-07:00");
  assert.equal(pacificToIso(2026, 11, 1, 3, 0), "2026-11-01T03:00:00-08:00");
});
