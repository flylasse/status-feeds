# Decisions

What was discussed and decided about status-feeds, so that anyone can continue from the repository alone. The specification says what status-feeds is; this file says how it came to be that way.

"Proposed" means that the idea came from the assistant that writes the drafts, and that the Operator agreed. **None of this approves the specification.** The Operator does that separately, one use case at a time.

## Purpose and shape

| Date | Decision | Why | Where |
|---|---|---|---|
| Dec 26, 2026 | A program polls several sources, thinks, sums up, and gives one answer to a widget | Reading Caltrans, the highway patrol and X one by one takes too long before a drive over Donner Pass. Signalboard shows only fixed facts, so the thinking happens elsewhere. | `vision.md` |
| Dec 27 | It gets its own repository | It is a source for Signalboard or anyone else, not a part of Signalboard | C-004 |
| Dec 27 | Both I-80 and US-50, from Caltrans, the highway patrol, X and others | Asked for by the Operator | FR-036, FR-039 |
| Dec 27 | The name is **status-feeds** | Proposed. The name fits any topic. "Ticker" suggests a stream of headlines, while a Feed gives one current answer, and some Feeds may need no language model. | |
| Dec 27 | **An agnostic status monitor:** any data source, and a custom prompt for each Feed | Asked for by the Operator. Tahoe Roads alone did not cover it. It stays the first Feed. | FR-001 to FR-010 |
| Dec 27 | The repository is public | Asked for by the Operator. Keys live at the host, never in the files. | C-002 |
| Dec 27 | Specification first, with a copy of the AI Unified Process in the repository | Asked for by the Operator. The copy is version 3.0.0, which another project of the Operator already uses. | C-007, C-008, `vendor/` |

## The four choices in the requirements, December 27

All four were proposed. The Operator took them all, to trim later.

| Decision | Why | Where |
|---|---|---|
| Code decides hard facts such as closures. A Feed without such rules lets the Language Model choose the Status Word, and the Output says which. | A prompt alone can get a closed road wrong | FR-016 to FR-018 |
| One settings file per Feed, no settings screen | A screen would be the largest part of the program. The price: a Feed can't be changed from a phone. | FR-001 |
| At most 5 US dollars a month for the Language Model and X together, with a small model as the default | With the larger model of the prototype a storm week could use it up | FR-032, FR-040, C-009 |
| Private Feeds come later | Nothing planned is private. Until then anyone with a Feed Address can read the Feed. | FR-035 |

## The first cuts, December 28

The Operator agreed to all four, and asked for everything discussed to be handed off in this draft.

| Cut | What went with it | Why |
|---|---|---|
| Spending overview, FR-033 | UC-007 | The monthly limit already protects the Operator |
| List of the Feeds, FR-034 | A part of UC-005 | Whoever publishes a Feed knows its address |
| Separate field for Sources that contradict each other, FR-021 | A field of the Output | The summary says it, and `CHECK` covers a closure no sign shows |
| Link to an official page, FR-026 | A setting, a part of UC-005 | The widget can hold the link |

Numbers of cut requirements and use cases are never used again. The next use case is UC-008.

**X stays in, and is built last** (FR-006, FR-031). The Operator asked for it. It is also the only part that costs more than cents, and the highway patrol's free log carried the same chain updates on the tested day.

## Is there something to buy instead?

The Operator asked this before going on. The sites were read on December 27 and again on December 28, 2026. Nothing was installed or tried.

| Product | What it does | What it lacks for this |
|---|---|---|
| [TahoeDrive](https://tahoedrive.app/faq) | Comes closest for the roads. Free. Reads Caltrans, the highway patrols of California and Nevada and the weather, covers I-80 and US-50 among others, and can alert when chains go up or a road closes. | Its site mentions no widget, no posts from X, no written summary by a language model and no data another app could read. Tahoe roads only. |
| [n8n](https://n8n.io/pricing) | A build-it-yourself automation tool that could do all of this | It is a kit, not a finished monitor. A run every 5 minutes is about 8,600 a month, which needs the plan for 50 euros a month (10,000 runs), unless it runs on an own server. |
| [Parallel Monitor](https://parallel.ai/products/monitor) | Watches the web from a request in plain English and returns JSON | Checks once an hour at most, too slow for a storm. No fixed rules for facts. |

**Outcome:** the Operator went on with status-feeds, because the aim is any topic with an own prompt, not only the roads. TahoeDrive is a useful comparison for the Tahoe Roads Feed.

## Not decided yet

- **The license** for the project's own files. Proposed: MIT, which lets anyone reuse the code. Without one, others may read the repository but not reuse it.
- **The host.** The prototype is written for Cloudflare, but nothing in the specification depends on it.
- **Approval** of the requirements, the entity model and the use cases.
