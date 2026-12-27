# Review of the first draft

Everything in this folder is a draft to be trimmed. This page sums it up, says what could go and what each cut removes, and is deleted once the draft is approved.

## The whole picture

status-feeds has two people and seven things they do.

| | Use case | In one line |
|---|---|---|
| Operator | UC-001 Define a Feed | Write one settings file: Sources, Prompt, Status Words |
| | UC-002 Try a Feed | See its Output on their own computer, live or on a saved day |
| | UC-003 Publish the Feeds | Put all Feeds online together, each at its own address |
| | UC-004 Keep a Feed Current | Runs by itself: read, work out the facts, ask the Language Model if something changed, publish |
| | UC-007 Check Spending | See what each Feed cost this month |
| Reader | UC-005 Read a Feed | One word, one headline, one summary, and how old they are |
| | UC-006 Check the Roads to Tahoe | The first Feed, with rules of its own for closures and chains |

Behind them are 10 entities: what the Operator writes (Installation, Feed, Source, Status Word, Extra Field), the latest of what was read and published (Reading, Notice, Output, Extra Field Value) and what it cost (Usage).

## What to cut first

The first four have the priority Low in `requirements.md`.

| Cut | What goes with it | Why it can go |
|---|---|---|
| FR-033 Show Spending | All of UC-007 | With the Default Model a Feed costs cents a month, and FR-032 stops spending anyway. **The biggest cut for the least loss.** |
| FR-034 List the Feeds | Half of UC-005 A2 | Whoever publishes a Feed knows its address |
| FR-021 Show Disagreement | One field in the Output | The summary can say it, and `CHECK` covers the dangerous case |
| FR-026 Point to the Official Source | One setting, UC-005 A4 | Useful, but a widget can hold the link itself |
| *Next, if that is not enough:* | | |
| FR-006 and FR-031, X | One Source Type, one Key, one limit, C-005, UC-004 A6 | At its limit X would be most of the bill. On the tested day the highway patrol's free log had the same chain updates. Only Tahoe Daily Snow has no free equivalent. |
| FR-010 Extra Fields | 2 entities | Only if every Feed can do with a word and two texts. Tahoe Roads can't: it needs its four directions. |
| FR-014 Run a Feed on a Sample | UC-002 A1 and A5 | It saves a feature, but storm days are rare and a saved one is the best test there is. I would keep it. |

I would not cut the Fact Rules (FR-016), the age and Stale mark (FR-024), Plain Text (FR-019) or the Monthly Spending Limit (FR-032). They are what makes the Output safe to rely on and cheap to leave running.

## Decided by the Operator on December 27, 2026

1. Fact Rules decide hard facts. A Feed without them lets the Language Model choose the Status Word, and the Output says which (FR-016 to FR-018).
2. Feeds are edited in files. There is no settings screen (FR-001).
3. Spending stops at 5 US dollars a month, and a small Language Model is the default (FR-032, FR-040).
4. Private Feeds come later (FR-035).

All of it may still be trimmed.

## What it would cost

| | Price | At the full daily limit |
|---|---|---|
| Default Model, Claude Haiku 5.5 | 0.10 US dollars per million tokens read, 0.50 per million written | about 0.05 cents a question, so 20 a day is about 0.30 dollars a month per Feed |
| X | 0.005 US dollars per post | 25 posts a day is 3.75 dollars a month for the whole Installation |

The cost of a question is an estimate: about 2,100 tokens read, worked out from the size of the prototype's question, and 500 written, assumed. At that price 5 dollars buys about 10,000 questions. **The daily limit for X went from 60 to 25 posts,** because 60 a day would cost 9 dollars a month and break the limit by itself.

## Where the requirements come from

| Origin | Requirements |
|---|---|
| Asked for by the Operator | FR-001, FR-002, FR-006, FR-008, FR-015, FR-022, FR-036, FR-039, C-002, C-004, C-007 |
| Follows from "any data source" and "its own prompt" | FR-003, FR-004, FR-005, FR-007, FR-009, FR-010, FR-011, NFR-001 |
| Proposed, and accepted for the draft on December 27 | FR-016, FR-017, FR-018, FR-032, FR-035, FR-040, C-009 |
| Proposed, learned from the prototype | FR-014, FR-019, FR-020, FR-021, FR-024, FR-025, FR-027 to FR-031, FR-037, FR-038, NFR-004 to NFR-008, NFR-010, C-001, C-005 |
| Proposed, new | FR-012, FR-013, FR-023, FR-026, FR-033, FR-034, NFR-002, NFR-003, NFR-009, NFR-011, NFR-012, C-003, C-006, C-008 |

## Honest review

- **The first release rests on something untested.** The prototype has never fetched the sites itself. If Caltrans or the highway patrol refuses requests from a hosting service, Tahoe Roads needs another place to run. That test is step 2 in `first_release_plan.md`, before the use cases are approved.
- **Nobody has seen the small model's text yet.** It writes short summaries of notices, which should suit it, but it is also the one that picks the Status Word where a Feed has no Fact Rules. Step 3 of the plan checks it.
- **"Any data source" has limits.** Sites that need a sign-in, forbid automated reading or build their page in the browser stay out (C-006). A Custom Reader helps with odd formats, not with those.
- **Web pages are the weakest Source Type.** They change without notice. FR-025 makes a broken one visible, but someone still has to repair it.
- **UC-004 carries most of the weight.** It has seven alternative flows and most of the rules, and most mistakes will be made there. It deserves the closest reading.
- **UC-006 is not agnostic,** and that is on purpose. It is the example that shows what Fact Rules are for. If Tahoe Roads ever moves out, UC-006 and FR-036 to FR-039 move with it.
- **The entity model describes files and one small store, not a database.** It fixes the names and the limits. Most of it will be a settings file and one saved document per Feed.

## Assumed without asking

- One Installation serves one Operator. Others read its Feeds, or run their own copy (C-003).
- Only the latest Output is kept. Notifications and history are left to Reader Apps.
- An X account is one Source, so four accounts are four Sources.
- Cloudflare, which the prototype uses, is not a requirement. The host is chosen in step 5 of the plan.
- The Output is in English.
- All defaults and ranges in the catalog.
