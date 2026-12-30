import assert from "node:assert/strict";
import test from "node:test";
import { inferDirectionsFromCms, parseCms } from "../src/sources/caltrans-cms.js";
import { parseLcs } from "../src/sources/caltrans-lcs.js";
import { parseSigns } from "../src/sources/caltrans-signs.js";
import {
  inferDirectionsFromRoadText,
  mentionsMainlineClosure,
  parseRoadText,
} from "../src/sources/caltrans-text.js";
import { parseCdec } from "../src/sources/cdec.js";
import { inferDirectionsFromChp, mentionsChpClosureOrHold, parseChp } from "../src/sources/chp.js";
import { extractAfdHighlights, parseAlerts, parseGridpoints } from "../src/sources/nws.js";
import { buildOutlook } from "../src/outlook.js";

test("Caltrans signs: precedence, truck-only isolation, and statusTimestamp extraction", () => {
  const payload = JSON.stringify({
    data: [
      {
        cc: {
          index: "3-PLA-80-60-E-1",
          recordTimestamp: { recordDate: "2026-12-28", recordTime: "12:00:00" },
          location: { route: "I-80", direction: "East", locationName: "Kingvale", milepost: "171" },
          inService: "true",
          statusData: { status: "R-2", statusDescription: "Chains", statusTimestamp: { statusDate: "2026-12-28", statusTime: "09:15:00" } },
        },
      },
      {
        cc: {
          index: "3-NEV-80-13-E-2",
          recordTimestamp: { recordDate: "2026-12-28", recordTime: "12:00:00" },
          location: { route: "I-80", direction: "East", locationName: "Truckee", milepost: "184" },
          inService: "true",
          statusData: { status: "RC", statusDescription: "Road Closed", statusTimestamp: { statusDate: "2026-12-28", statusTime: "11:30:00" } },
        },
      },
      {
        cc: {
          index: "3-NEV-80-13-W-1a",
          recordTimestamp: { recordDate: "2026-12-28", recordTime: "12:00:00" },
          location: { route: "I-80", direction: "West", locationName: "Truckee", milepost: "184" },
          inService: "true",
          statusData: { status: "HT", statusDescription: "Trucks held", statusTimestamp: { statusDate: "2026-12-28", statusTime: "11:35:00" } },
        },
      },
      {
        cc: {
          index: "3-NEV-80-10-W-1",
          recordTimestamp: { recordDate: "2026-12-28", recordTime: "12:00:00" },
          location: { route: "I-80", direction: "West", locationName: "Donner Lake", milepost: "180" },
          inService: "true",
          statusData: { status: "R-0", statusDescription: "No chain controls", statusTimestamp: { statusDate: "2026-12-27", statusTime: "12:53:00" } },
        },
      },
    ],
  });

  const res = parseSigns(payload, { now: new Date("2026-12-28T20:00:00Z"), historyWindowHours: 48 });
  assert.equal(res.directions.eastbound.status, "CLOSED");
  assert.equal(res.directions.eastbound.chain_level, "R-2");
  assert.equal(res.directions.eastbound.last_changed_at, "2026-12-28T11:30:00-08:00");
  // Truck-only HT sign must NOT turn westbound cars to HELD
  assert.equal(res.directions.westbound.status, "OPEN");
  assert.match(res.directions.westbound.trucks, /closed or held at Truckee/);
  assert.ok(res.recent_sign_changes.length >= 2);
});

test("Caltrans CMS filters by longitude, drops DUI/downgrade signs, and extracts mountain travel times", () => {
  const payload = JSON.stringify({
    data: [
      {
        cms: {
          inService: "True",
          recordTimestamp: { recordDate: "2026-12-28", recordTime: "13:00:00" },
          location: { route: "I-80", direction: "East", locationName: "003 - Gilardi Rd", milepost: "113.5", longitude: "-121.147" },
          message: { messageTimestamp: { messageDate: "2026-12-28", messageTime: "12:50:00" }, phase1: { phase1Line1: "WINTER STORM", phase1Line2: "ADVISORY", phase1Line3: "" }, phase2: {} },
        },
      },
      {
        cms: {
          inService: "True",
          recordTimestamp: { recordDate: "2026-12-28", recordTime: "13:00:00" },
          location: { route: "I-80", direction: "East", locationName: "040 - Bryte Bend", milepost: "84.3", longitude: "-121.544" },
          message: { phase1: { phase1Line1: "DONT DUI", phase1Line2: "", phase1Line3: "" }, phase2: {} },
        },
      },
      {
        cms: {
          inService: "True",
          recordTimestamp: { recordDate: "2026-12-28", recordTime: "13:00:00" },
          location: { route: "I-80", direction: "West", locationName: "032 - W.O. Blue Canyon", milepost: "154.34", longitude: "-120.711" },
          message: { phase1: { phase1Line1: "STEEP DOWNGRADE", phase1Line2: "REDUCE SPEED", phase1Line3: "" }, phase2: {} },
        },
      },
      {
        cms: {
          inService: "True",
          recordTimestamp: { recordDate: "2026-12-28", recordTime: "13:00:00" },
          location: { route: "I-80", direction: "West", locationName: "EMS - VM004 / Kingvale HAR AM1610 - Soda Springs / WB (Skyline VMS)", milepost: "2", longitude: "-120.399" },
          message: { phase1: { phase1Line1: "CHAINS REQUIRED", phase1Line2: "AT KINGVALE", phase1Line3: "" }, phase2: {} },
        },
      },
      {
        cms: {
          inService: "True",
          recordTimestamp: { recordDate: "2026-12-28", recordTime: "13:00:00" },
          location: { route: "I-80", direction: "East", locationName: "165 - Crystal_Springs_PLA80_EB", milepost: "147.78", longitude: "-120.787" },
          message: { phase1: { phase1Line1: "MINUTES TO:", phase1Line2: "20 JCT 13", phase1Line3: "TRUCKEE 35" }, phase2: {} },
        },
      },
    ],
  });

  const res = parseCms(payload);
  assert.equal(res.messages.length, 2);
  assert.equal(res.messages[0].text, "WINTER STORM ADVISORY");
  assert.equal(res.messages[1].text, "CHAINS REQUIRED AT KINGVALE");
  assert.deepEqual(
    res.travel_times.map(({ place, direction, destination, minutes }) => ({ place, direction, destination, minutes })),
    [
      { place: "Crystal Springs", direction: "eastbound", destination: "20 JCT", minutes: 13 },
      { place: "Crystal Springs", direction: "eastbound", destination: "TRUCKEE", minutes: 35 },
    ],
  );
});

test("Caltrans LCS separates rest-area closures from mainline full closures", () => {
  const payload = JSON.stringify({
    data: [
      {
        lcs: {
          recordTimestamp: { recordDate: "2026-12-28", recordTime: "13:00:00" },
          location: {
            travelFlowDirection: "East",
            begin: { beginRoute: "I-80", beginCounty: "Nevada", beginLocationName: "Route 80" },
            end: { endCounty: "Nevada", endLocationName: "Donner Summit Rest Area (EB)" },
          },
          closure: {
            closureID: "A1",
            logNumber: "1",
            typeOfClosure: "Full",
            typeOfWork: "Snow Removal",
            closureTimestamp: {
              closureStartDate: "2026-12-25",
              closureStartTime: "02:15:00",
              closureEndDate: "2999-12-31",
              closureEndTime: "23:59:00",
              isClosureEndIndefinite: "true",
            },
          },
        },
      },
      {
        lcs: {
          recordTimestamp: { recordDate: "2026-12-28", recordTime: "13:00:00" },
          location: {
            travelFlowDirection: "West",
            begin: { beginRoute: "I-80", beginCounty: "Nevada", beginLocationName: "Truckee" },
            end: { endCounty: "Placer", endLocationName: "Kingvale" },
          },
          closure: {
            closureID: "A2",
            logNumber: "1",
            typeOfClosure: "Full",
            typeOfWork: "Blizzard Hold",
            closureTimestamp: {
              closureStartDate: "2026-12-28",
              closureStartTime: "12:00:00",
              closureEndDate: "2026-12-28",
              closureEndTime: "18:00:00",
              isClosureEndIndefinite: "false",
            },
          },
        },
      },
    ],
  });

  const res = parseLcs(payload, { now: new Date("2026-12-28T21:00:00Z") });
  assert.equal(res.active.length, 2);
  assert.equal(res.active.find((c) => c.id.startsWith("A1")).mainline_full, false);
  assert.equal(res.active.find((c) => c.id.startsWith("A2")).mainline_full, true);
});

test("CHP parser handles spaced attributes, CRLF, geo-filter, hold extraction, and PII scrubbing", () => {
  const xml = `<?xml version="1.0" ?>\r\n<State><Center ID = "SAHB">\r\n` +
    `<Dispatch ID = "TKCC">\r\n` +
    `<Log ID = "261228TK0099">\r\n` +
    `<LogTime>"Dec 28 2026  1:19PM"</LogTime>\r\n` +
    `<LogType>"SLIDE-Mud/Dirt/Rock"</LogType>\r\n` +
    `<Location>"I80 W / Kingvale"</Location>\r\n<LocationDesc>"WB AT SUMMIT"</LocationDesc>\r\n` +
    `<Area>"Truckee"</Area>\r\n<LATLON>"39315282:120441787"</LATLON>\r\n` +
    `<LogDetails>\r\n` +
    `<details><DetailTime>"Dec 28 2026  1:20PM"</DetailTime><IncidentDetail>"[1] Caltrans is holding traffic westbound on I-80 near Kingvale. ETO is 2:30pm."</IncidentDetail></details>\r\n` +
    `<details><DetailTime>"Dec 28 2026  1:21PM"</DetailTime><IncidentDetail>"[2] 1039 Classic Tow 530-555-1234 LIC 7ABC123 A45-281"</IncidentDetail></details>\r\n` +
    `</LogDetails></Log>\r\n` +
    `</Dispatch>\r\n` +
    `<Dispatch ID = "SACC">\r\n` +
    `<Log ID = "261228SA0100">\r\n` +
    `<LogTime>"Dec 28 2026 12:24PM"</LogTime>\r\n` +
    `<LogType>"1125-Traffic Hazard"</LogType>\r\n` +
    `<Location>"Eureka Rd Ofr / I80 E"</Location>\r\n<LocationDesc>""</LocationDesc>\r\n` +
    `<Area>"Auburn"</Area>\r\n<LATLON>"38754400:121265000"</LATLON>\r\n` +
    `<LogDetails><details/></LogDetails></Log>\r\n` +
    `</Dispatch></Center></State>`;

  const parsed = parseChp(xml);
  assert.equal(parsed.incidents.length, 1); // Roseville Eureka Rd filtered out
  assert.equal(parsed.incidents[0].id, "261228TK0099");
  assert.equal(parsed.incidents[0].details.length, 1); // Tow/phone/plate/unit line scrubbed
  const holds = mentionsChpClosureOrHold(parsed);
  assert.equal(holds.length, 1);
  assert.deepEqual(holds[0].directions, ["westbound"]);
});

test("NWS gridpoints convert units dynamically and Outlook classifies Blizzard Warning risk", () => {
  const alerts = parseAlerts(JSON.stringify({
    features: [{
      id: "urn:bliz",
      properties: {
        senderName: "NWS Sacramento CA",
        event: "Blizzard Warning",
        onset: "2026-12-29T04:00:00-08:00",
        ends: "2026-12-30T23:00:00-08:00",
        sent: "2026-12-28T10:21:00-08:00",
      },
    }],
  })).alerts;

  const gp = parseGridpoints(JSON.stringify({
    properties: {
      updateTime: "2026-12-28T20:00:00Z",
      snowfallAmount: { uom: "wmoUnit:mm", values: [{ validTime: "2026-12-29T12:00:00+00:00/PT6H", value: 381 }] }, // 15 in
      snowLevel: { uom: "wmoUnit:m", values: [{ validTime: "2026-12-29T12:00:00+00:00/PT12H", value: 1500 }] }, // ~4921 ft
      windGust: { uom: "wmoUnit:km_h-1", values: [{ validTime: "2026-12-29T12:00:00+00:00/PT12H", value: 96.56 }] }, // ~60 mph
      iceAccumulation: { uom: "wmoUnit:mm", values: [] },
    },
  }), { now: new Date("2026-12-29T12:00:00Z"), days: 2 });

  const outlook = buildOutlook({ alerts, gridpoints: gp });
  assert.equal(outlook.overall_risk, "HIGH_CLOSURE_RISK");
  assert.equal(Math.round(outlook.total_snow_in), 15);
  assert.equal(outlook.peak_gust_mph, 60);

  const afd = extractAfdHighlights({
    issuanceTime: "2026-12-28T21:00:00Z",
    productText: ".KEY MESSAGES...\n* Heavy snow Tue-Fri.\n&&\n.DISCUSSION...\nBLUF: Stay home Tuesday night.\n\n* Get your travel done.",
  }, "NWS Reno");
  assert.match(afd.key_messages, /Heavy snow/);
  assert.match(afd.discussion, /BLUF: Stay home/);
});

test("CDEC calculates 48h snow delta and ignores -9999 sentinels", () => {
  const rows = [
    { stationId: "CSL", sensorType: "SNOW WC", obsDate: "2026-12-26 12:00", value: 7.0, units: "INCHES" },
    { stationId: "CSL", sensorType: "SNOW WC", obsDate: "2026-12-27 12:00", value: 9.8, units: "INCHES" },
    { stationId: "CSL", sensorType: "SNOW WC", obsDate: "2026-12-28 12:00", value: 10.2, units: "INCHES" },
    { stationId: "CSL", sensorType: "SNOW WC", obsDate: "2026-12-28 13:00", value: -9999, units: "INCHES" },
  ];
  const res = parseCdec(JSON.stringify(rows));
  assert.equal(res.stations.CSL["SNOW WC"].latest, 10.2);
  assert.equal(res.stations.CSL["SNOW WC"].delta_48h, 3.2);
  assert.equal(res.stations.CSL["SNOW WC"].delta_24h, 0.4);
});

test("Caltrans road text identifies mainline closures and ignores brake-check/rest-area", () => {
  const html = `<html><body>This highway information is the latest reported as of Monday, December 28th, 2026 at 01:48 PM.<p>I 80</p><p>[IN THE NORTHERN CALIFORNIA AREA &amp; SIERRA NEVADA]</p><p>All westbound trucks are required to stop at the brake check area.</p>Back to Top</body></html>`;
  const parsed = parseRoadText(html);
  assert.equal(parsed.notices.length, 1);
  assert.equal(mentionsMainlineClosure(parsed.notices[0]), false);
  assert.equal(mentionsMainlineClosure("I-80 is closed from Colfax to Truckee"), true);
  assert.equal(mentionsMainlineClosure("Donner Summit Rest Area closed for snow removal"), false);
  assert.equal(
    mentionsMainlineClosure("Is closed eastbound to all tractor-semitrailer combinations at Applegate"),
    false,
  );
});

test("CHP SNOW Information extracts I-80 chain moves, scrubs unit IDs, and infers directions chronologically", () => {
  const xml = `<?xml version="1.0" ?>\r\n<State><Center ID = "SAHB">\r\n` +
    `<Dispatch ID = "TKCC">\r\n` +
    `<Log ID = "261229TK0019"><LogTime>"Dec 29 2026  6:03AM"</LogTime><LogType>"SNOW Information"</LogType>` +
    `<Location>"Eb Jwo Blue Canyon"</Location><LocationDesc>""</LocationDesc><Area>"Gold Run"</Area><LATLON>""</LATLON>` +
    `<LogDetails>` +
    `<details><DetailTime>"Dec 29 2026 10:14AM"</DetailTime><IncidentDetail>"[6] 70-S1 MOVING CHAIN CONTROL EB UP TO CISCO"</IncidentDetail></details>` +
    `<details><DetailTime>"Dec 29 2026  7:40AM"</DetailTime><IncidentDetail>"[5] 70-R13 CHAIN CONTROL MOVED TO NYACK"</IncidentDetail></details>` +
    `</LogDetails></Log>\r\n` +
    `<Log ID = "261229TK0123"><LogTime>"Dec 29 2026  8:00AM"</LogTime><LogType>"SNOW Information"</LogType>` +
    `<Location>"51121 Donner Pass Rd"</Location><LocationDesc>""</LocationDesc><Area>"Truckee"</Area><LATLON>""</LATLON>` +
    `<LogDetails><details><DetailTime>"Dec 29 2026  8:05AM"</DetailTime><IncidentDetail>"[1] Chains required local road"</IncidentDetail></details></LogDetails></Log>\r\n` +
    `<Log ID = "261229TK0020"><LogTime>"Dec 29 2026  8:00AM"</LogTime><LogType>"SNOW Information"</LogType>` +
    `<Location>"2243 Cornelian Dr"</Location><LocationDesc>""</LocationDesc><Area>"South Lake"</Area><LATLON>""</LATLON>` +
    `<LogDetails><details><DetailTime>"Dec 29 2026  8:05AM"</DetailTime><IncidentDetail>"[1] SR89 chains"</IncidentDetail></details></LogDetails></Log>\r\n` +
    `<Log ID = "261229TK0022"><LogTime>"Dec 29 2026  5:51AM"</LogTime><LogType>"CHAINS-Chain Control"</LogType>` +
    `<Location>"10475 Pioneer Trl"</Location><LocationDesc>""</LocationDesc><Area>"Truckee"</Area><LATLON>""</LATLON>` +
    `<LogDetails>` +
    `<details><DetailTime>"Dec 29 2026  1:24PM"</DetailTime><IncidentDetail>"[28] ^80 EB TRUCKS BEING TURNED AT APPLEGATE"</IncidentDetail></details>` +
    `<details><DetailTime>"Dec 29 2026  1:24PM"</DetailTime><IncidentDetail>"[27] ^80 WB TRUCKS BEING TURNED AT STATELINE"</IncidentDetail></details>` +
    `<details><DetailTime>"Dec 29 2026  5:51AM"</DetailTime><IncidentDetail>"[4] ^80 WB R2 TRUCKEE TO DRUM FOREBAY"</IncidentDetail></details>` +
    `</LogDetails></Log>\r\n` +
    `</Dispatch></Center></State>`;

  const parsed = parseChp(xml);
  assert.equal(parsed.incidents.length, 0);
  assert.ok(parsed.updates.some((u) => u.text === "MOVING CHAIN CONTROL EB UP TO CISCO"));
  assert.ok(parsed.updates.some((u) => u.text === "I-80 EB CHAIN CONTROL MOVED TO NYACK"));
  assert.equal(parsed.updates.some((u) => /70-S1|70-R13/.test(u.text)), false);
  assert.equal(parsed.updates.some((u) => /local road|SR89/i.test(u.text)), false);

  const fb = inferDirectionsFromChp(parsed, { now: new Date("2026-12-29T21:00:00-08:00") });
  assert.equal(fb.directions.eastbound.status, "CHAINS");
  assert.match(fb.directions.eastbound.trucks, /trucks being turned at applegate/);
  assert.equal(fb.directions.westbound.status, "CHAINS");
  assert.equal(fb.directions.westbound.chain_level, "R-2");
  assert.match(fb.directions.westbound.trucks, /trucks being turned at stateline/);

  const cleared = inferDirectionsFromChp(
    {
      as_of: "2026-12-29T18:00:00-08:00",
      updates: [
        { time: "2026-12-29T05:51:00-08:00", text: "80 WB R2 TRUCKEE TO DRUM FOREBAY" },
        { time: "2026-12-29T18:00:00-08:00", text: "80 WB NEG CHAIN CONTROL" },
      ],
      incidents: [],
    },
    { now: new Date("2026-12-29T21:00:00-08:00") },
  );
  assert.equal(cleared.directions.westbound.status, "CHECK");
  assert.equal(cleared.directions.westbound.chain_level, null);
  assert.equal(cleared.directions.eastbound, null);
});

test("Caltrans road text fallback parses wrapped R-2 chains and isolates tractor-semitrailer closures", () => {
  const roadText = {
    as_of: "2026-12-29T21:40:00-08:00",
    notices: [
      "For Eastbound Traffic:",
      "Is closed eastbound to all tractor-semitrailer combinations at Applegate",
      "(Placer Co) - Due to snow",
      "Chains are required on all vehicles except 4-wheel-drive vehicles with snow",
      "tires on all 4 wheels from 2.1 mi east of Baxter (Placer Co) to the Nevada State",
      "Line",
      "For Westbound Traffic:",
      "Is closed westbound to all tractor-semitrailer combinations at Truckee",
      "(Nevada Co) - Due to snow",
      "Westbound trucks are being screened at Mogul - Drivers must have maximum chains",
    ],
  };

  const fb = inferDirectionsFromRoadText(roadText);
  assert.equal(fb.directions.eastbound.status, "CHAINS");
  assert.equal(fb.directions.eastbound.chain_level, "R-2");
  assert.match(fb.directions.eastbound.trucks, /tractor-semitrailers closed at Applegate/);
  assert.equal(fb.directions.westbound.status, "OPEN");
  assert.match(fb.directions.westbound.trucks, /tractor-semitrailers closed at Truckee/);
});

test("Caltrans CMS fallback infers CHAINS/CLOSED and returns null on advisory-only messages", () => {
  assert.equal(
    inferDirectionsFromCms({
      as_of: "2026-12-29T20:00:00-08:00",
      messages: [{ directions: ["eastbound"], text: "WINTER STORM ADVISORY", updated_at: "2026-12-29T20:00:00-08:00" }],
    }),
    null,
  );

  const fb = inferDirectionsFromCms({
    as_of: "2026-12-29T20:00:00-08:00",
    messages: [
      { directions: ["eastbound"], text: "R2 CHAINS REQUIRED AT KINGVALE", updated_at: "2026-12-29T20:00:00-08:00" },
      { directions: ["westbound"], text: "I-80 CLOSED AT TRUCKEE", updated_at: "2026-12-29T20:00:00-08:00" },
    ],
  });
  assert.equal(fb.directions.eastbound.status, "CHAINS");
  assert.equal(fb.directions.eastbound.chain_level, "R-2");
  assert.equal(fb.directions.westbound.status, "CLOSED");
});
