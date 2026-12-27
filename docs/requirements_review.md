# Review of the first requirements draft

Read this next to `requirements.md`. It says where each requirement comes from and which ones need a decision. It is deleted once the draft is approved, because the requirements then speak for themselves.

## Decisions for the Operator

1. **Who picks the Status Word (FR-016, FR-017, FR-018).** A Feed can have Fact Rules in code, or let the Language Model pick from a list. *Suggestion: allow both, and have the Output say which.* The Language Model can be wrong. For earthquakes or news that is acceptable; for road closures it is not, so Tahoe Roads keeps Fact Rules. The price is that a Feed with hard facts still needs some code.
2. **Settings files or a settings screen (FR-001).** *Suggestion: files only.* A file can hold a long Prompt and is easy to compare and undo. A screen would need a sign-in, storage and its own security, and would be the largest part of the program. The price is that a Feed can't be changed from a phone, and every change has to be published again.
3. **The most it may cost (FR-030 to FR-032).** *Suggestion: 5 US dollars a month for everything, then Plain Text until the next month.* One question to the default Language Model costs about 2 cents, so 5 dollars buys about 250 a month, or 8 a day. A storm week can use that up. A smaller model costs well under a tenth of a cent and would hardly ever reach the limit. X at its daily limit of 60 posts would cost 9 dollars a month by itself, so with X switched on either limit has to change.
4. **Private Feeds (FR-035).** *Suggestion: leave them out of the first release.* Every Feed is then readable by anyone who knows its address. Nothing planned so far is private, and leaving them out saves a second way of storing and reading Feeds. If a private topic is already in mind, this should be High instead.

## Where the requirements come from

| Origin | Requirements |
|---|---|
| Asked for by the Operator | FR-001, FR-002, FR-006, FR-008, FR-015, FR-022, FR-036, FR-039, C-002, C-004, C-007 |
| Follows from "any data source" and "its own prompt" | FR-003, FR-004, FR-005, FR-007, FR-009, FR-010, FR-011, NFR-001 |
| Proposed, learned from the prototype | FR-014, FR-016, FR-018 to FR-021, FR-024, FR-025, FR-027 to FR-031, FR-037, FR-038, NFR-004 to NFR-008, NFR-010, C-001, C-005 |
| Proposed, new | FR-012, FR-013, FR-017, FR-023, FR-026, FR-032 to FR-035, NFR-002, NFR-003, NFR-009, NFR-011, C-003, C-006, C-008 |

## Honest review

- **"Any data source" has limits.** Sites that need a sign-in, forbid automated reading or build their page in the browser stay out (C-006). A Custom Reader helps with odd formats, not with those.
- **Web pages are the weakest Source Type.** They change without notice. FR-025 makes a broken one visible, but someone still has to repair it.
- **X may not be worth its price for Tahoe Roads.** On the day the prototype was tested, the highway patrol's free incident log carried the same chain updates that its Truckee office posts on X. Only Tahoe Daily Snow has no free equivalent.
- **It is a sizable catalog for a small program.** If it has to shrink, FR-021, FR-026, FR-033 and FR-034 can go without hurting the rest.
- **One thing is unproven and could change the plan.** The prototype has never fetched the sites itself. If Caltrans or the highway patrol refuses requests from a hosting service, Tahoe Roads needs another place to run. That should be tested before the use cases are approved.

## Assumed without asking

- One Installation serves one Operator. Others read its Feeds, or run their own copy (C-003).
- Notifications and history are left to Reader Apps.
- Cloudflare, which the prototype uses, is not a requirement. The host is chosen in the architecture step.
- The Output is in English.
- All defaults and ranges in the catalog.
