# Sample: Sunday, December 27, 2026, 10:52 AM

What the public pages showed that morning, with chains up on both roads.

- **How it was read:** in a web browser, between 10:52 and 10:54 AM Pacific. The computer that built this prototype could not reach these sites from code, so the pages were read in the browser and written into these files.
- **What was left out:** signs on other roads and their map positions, CHP centers other than Truckee and Sacramento (and most of their unit log lines), forecast days after Tuesday, any phone, badge or patrol unit numbers, and one crash report off these roads that named street addresses. The HTML of the two road pages holds the real text in a simplified layout.
- **`output.json`:** made by the program from these files, not written by hand. No X or Claude key was used, so its summary says `"summary_by": "rules"`.

| Direction | `output.json` | CHP Truckee's log | Caltrans web page |
|---|---|---|---|
| I-80 east | R-2, Kingvale to Boca | 10:36: R2 Kingvale to Boca | Nyack to the Nevada line (behind the signs) |
| I-80 west | R-2, Boca to Rainbow | 10:37: R2 Boca to Rainbow | Hirschdale Rd to 4.7 mi west of Kingvale |
| US-50 east | R-2, Fred's Place to Meyers | 1:03: R2 Fred's Place to Meyers | 3 mi east of Kyburz to Meyers |
| US-50 west | R-2, Meyers to Twin Bridges | (same line, both ways) | (same line, both ways) |

Run it again with `npm run once -- samples/2026-12-27T1052`.
