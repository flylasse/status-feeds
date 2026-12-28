# Review of the draft

Start here. Everything in this folder is a draft, trimmed once and not approved. This page sums it up and is deleted once the draft is approved.

- **What was decided, and why:** `decisions.md`
- **What comes next, with the two open tests:** `first_release_plan.md`

## The whole picture

status-feeds is a status monitor for any topic. It has two people and six things they do.

| | Use case | In one line |
|---|---|---|
| Operator | UC-001 Define a Feed | Write one settings file: Sources, Prompt, Status Words |
| | UC-002 Try a Feed | See its Output on their own computer, live or on a saved day |
| | UC-003 Publish the Feeds | Put all Feeds online together, each at its own address |
| | UC-004 Keep a Feed Current | Runs by itself: read, work out the facts, ask the Language Model if something changed, publish |
| Reader | UC-005 Read a Feed | One word, one headline, one summary, and how old they are |
| | UC-006 Check the Roads to Tahoe | The first Feed, with rules of its own for closures and chains |

Behind them are 12 entities: what the Operator writes (Installation, Model Service, Feed, Source, Status Word, Extra Field), the latest of what was read and published (Reading, Notice, Output, Extra Field Value), bounded transition history (State Change) and what it cost (Usage, which the limits need).

## What needs the Operator

1. Review the one-off I-80 Donner Pass POC (`poc/i80-donner/`) and compare Google Gemini and Proton Lumo live commentary samples.
2. A go-ahead for target-host Test 1 runs (GitHub Actions or Cloudflare) and Test 2 (`try_small_model.mjs`).
3. The license. Proposed: MIT.
4. After the tests: approval of the use cases, one by one.

## If it has to shrink further

| Cut | What goes with it | What speaks for and against |
|---|---|---|
| FR-014 Run a Feed on a Sample | UC-002 A1 and A5 | It saves a feature, but storm days are rare and a saved one is the best test there is. Better kept. |
| FR-010 Extra Fields | 2 entities | Only if every Feed can do with a word and two texts. Tahoe Roads can't: it needs its direction facts and commentary sections. |

The Fact Rules (FR-016), the age and Stale mark (FR-024), Plain Text (FR-019), bounded State Changes (FR-041), separate Outlook (FR-042), Model Service priority order (FR-044), private Key separation (FR-045), and the Monthly Spending Limit (FR-032) should stay. They are what makes the Output safe to rely on and cheap to leave running.

## What it would cost

| | Price | At the full daily limit |
|---|---|---|
| Default Model (priority order: e.g. Lumo Lite, Gemini 3.5 Flash-Lite, Claude Haiku 5.5) | Included monthly plan credits (\$10–\$15+/mo) or ~\$0.10–\$0.30/M read, \$0.50–\$2.50/M written | \$0 extra spend on included credits, or cents to ~\$0.50 a month per Feed |
| X, built last | 0.005 US dollars per post | 25 posts a day is 3.75 dollars a month for the whole Installation |

The cost of a question is an estimate: about 2,100 tokens read, worked out from the size of the prototype's question, and 500 written, assumed. Test 2 measures it. The daily limit for X went from 60 to 25 posts in this draft, because 60 a day would cost 9 dollars a month and break the monthly limit by itself.

## Where the requirements come from

| Origin | Requirements |
|---|---|
| Asked for by the Operator | FR-001, FR-002, FR-006, FR-008, FR-015, FR-022, FR-036, FR-039, FR-041, FR-042, FR-044, FR-045, C-002, C-004, C-007 |
| Follows from "any data source" and "its own prompt" | FR-003, FR-004, FR-005, FR-007, FR-009, FR-010, FR-011, NFR-001 |
| Proposed, and accepted for the draft on December 27 | FR-016, FR-017, FR-018, FR-032, FR-035, FR-040, C-009 |
| Proposed, learned from the prototype and I-80 POC | FR-014, FR-019, FR-020, FR-024, FR-025, FR-027 to FR-031, FR-037, FR-038, FR-043, NFR-004 to NFR-008, NFR-010, C-001, C-005 |
| Proposed, new | FR-012, FR-013, FR-023, NFR-002, NFR-003, NFR-009, NFR-011, NFR-012, C-003, C-006, C-008 |
| Proposed, and cut on December 28 | FR-021, FR-026, FR-033, FR-034 |

## Honest review

- **"Any data source" has limits.** Sites that need a sign-in, forbid automated reading or build their page in the browser stay out (C-006). OpenSnow's Daily Snow is paywalled and excluded on this basis. A Custom Reader helps with odd formats, not with those.
- **Web pages are the weakest Source Type.** They change without notice. FR-025 makes a broken one visible, but someone still has to repair it. Caltrans CWWP2 RWIS is a warning too: it answers HTTP 200 with 7-month-old timestamps (`2026-05-19`), so freshness checks matter per Source.
- **UC-004 carries most of the weight.** It has seven alternative flows and most of the rules, and most mistakes will be made there. It deserves the closest reading.
- **UC-006 is not agnostic,** and that is on purpose. It is the example that shows what Fact Rules, State Changes, and Outlook are for. If Tahoe Roads ever moves out, UC-006 and FR-036 to FR-039 move with it.
- **The entity model describes files and one small store, not a database.** It fixes the names and the limits. Most of it will be a settings file and one saved document per Feed.
- **Nobody is told when money runs out.** With the spending overview gone, the only sign that a limit was reached is that the Output says its text is Plain Text. That is acceptable at cents a month, and worth a second look when X is added.

## Assumed without asking

- One Installation serves one Operator. Others read its Feeds, or run their own copy (C-003).
- State Changes keep 48 hours by default; full past Outputs and raw Readings are not archived. Notifications are left to Reader Apps.
- One X Source can group several X accounts on its own slower check interval (30 minutes by default).
- The Output is in English.
- All defaults and ranges in the catalog.
