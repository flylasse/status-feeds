import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseSigns, readDirection } from "../src/feeds/tahoe-roads/sources/signs.js";

const sample = readFileSync(new URL("../samples/2026-12-27T1052/signs.json", import.meta.url), "utf8");
const sign = (place, milepost, status, extra = {}) => ({ place, milepost, status, inService: true, truckSign: false, holdingOnly: false, ...extra });

test("the saved signs give the stretches CHP logged that morning", () => {
  const { as_of, roads } = parseSigns(sample);
  assert.equal(as_of, "2026-12-27T10:52:02-08:00");
  assert.equal(roads.i80.eastbound.text, "R-2 chains, Kingvale to Boca");
  assert.equal(roads.i80.westbound.text, "R-2 chains, Boca to Rainbow");
  assert.equal(roads.us50.eastbound.text, "R-2 chains, Fred's Place to Meyers");
  assert.equal(roads.us50.westbound.status, "CHAINS");
  assert.match(roads.i80.eastbound.trucks, /maximum chains; stopped for chain checks at Applegate/);
});

test("a closed or held sign wins over chains, also at a holding-only sign", () => {
  const signs = [sign("A", 1, "R-2"), sign("B", 2, "RC"), sign("C", 3, "R-0")];
  const closed = readDirection(signs, "eastbound", "End");
  assert.equal(closed.status, "CLOSED");
  assert.equal(closed.text, "Closed at B; R-2 chains, at A");
  assert.equal(readDirection([sign("A", 1, "R-0"), sign("Hold", 2, "HT", { holdingOnly: true })], "eastbound", "End").status, "HELD");
});

test("levels are listed in travel order and the highest is the chain level", () => {
  const signs = [sign("A", 1, "R-1"), sign("B", 2, "R-1"), sign("C", 3, "R-3"), sign("D", 4, "R-0")];
  const east = readDirection(signs, "eastbound", "End");
  assert.equal(east.text, "R-1 chains, A to B; R-3 chains, at C");
  assert.equal(east.chain_level, "R-3");
  assert.equal(readDirection(signs, "westbound", "End").text, "R-3 chains, at C; R-1 chains, B to End");
});

test("quiet, unknown and new statuses", () => {
  assert.equal(readDirection([sign("A", 1, "R-0")], "eastbound", "End").status, "OPEN");
  assert.equal(readDirection([sign("A", 1, "NOT REPORTED")], "eastbound", "End").status, "UNKNOWN");
  assert.equal(readDirection([], "eastbound", "End").status, "UNKNOWN");
  assert.equal(readDirection([sign("A", 1, "R-9")], "eastbound", "End").status, "CHECK");
  assert.equal(readDirection([sign("A", 1, "VM")], "eastbound", "End").status, "METERED");
});

test("truck signs never change the status for cars", () => {
  const result = readDirection([sign("A", 1, "R-0"), sign("A", 1, "TH", { truckSign: true })], "eastbound", "End");
  assert.equal(result.status, "OPEN");
  assert.equal(result.trucks, "held at A");
});
