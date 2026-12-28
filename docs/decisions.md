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

## Design challenge and I-80 Donner Pass POC, December 28, 2026

Before approving the draft, the Operator asked to challenge the design against a one-off proof of concept (`poc/i80-donner/`) for **I-80 over Donner Pass** formatted for an Android home-screen widget, answering three questions at a glance:

1. How CHP and Caltrans look at conditions **right now**
2. What **changed in the last 1–2 days**
3. What weather, **chain control (R-1/R-2/R-3)**, and **closure risk** are expected in the **next few days**

### Design changes made to the draft

- **Split I-80 and US-50 into separate Feeds** (`FR-036`, `UC-006`). Packing both passes across past/current/outlook into one Android widget makes the text unreadable. The first Feed focuses on I-80 over Donner Pass (Applegate to the Nevada state line); US-50 over Echo Summit uses a separate Feed on the same rules.
- **Bounded State Change history** (`FR-041`, `STATE_CHANGE`, `History Window` default 48 hours, range 0–168 hours). Purely stateless latest-Output storage cannot answer "what changed in the last 1–2 days." Keeping a small rolling log of transitions preserves low storage cost without adding a full archive.
- **Separate Outlook from current facts** (`FR-042`, `UC-004 BR-007`, `UC-006 BR-005`). Expected future chain controls and closure risk derived from NWS forecasts and planned closures never override active Caltrans/CHP facts.
- **Sign change times and wider official closure cross-check** (`FR-037`, `FR-038`). Caltrans' `statusTimestamp` reveals when controls began or lifted; active Caltrans LCS mainline closures and CHP holds/closures join the road page as `CHECK` triggers.
- **Grouped X Sources with slower check intervals** (`FR-043`, `SOURCE.check_interval_minutes` default 30 min). Querying multiple accounts in one combined search request on a slower interval avoids wasting the 25 posts/day cap.

### Audit of the 11 suggested X accounts (direct free sources first)

| X Account | Role for I-80 Donner Pass | Best Source Strategy |
|---|---|---|
| `@CaltransDist3` | I-80 chain controls, closures, alerts | **Direct free APIs first**: CWWP2 CC signs, CMS signs, LCS planned/active closures, `roads.dot.ca.gov/?roadnumber=80`. Optional X for narrative updates. |
| `@CHP_Truckee` | Donner Pass/Truckee incidents, holds, chain logs | **Direct free API first**: `media.chp.ca.gov/sa_xml/sa.xml` (`TKCC`). Optional X for photo/context posts. |
| `@CHPAuburn` | Western slope I-80 (Applegate/Gold Run/Colfax) | **Direct free API first**: `media.chp.ca.gov/sa_xml/sa.xml` (`SACC`/`TKCC` filtered to mountain corridor). Optional X. |
| `@NWSSacramento` | West slope & Donner Summit warnings, forecast, AFD | **Direct free API**: `api.weather.gov` alerts (`CAZ133`), `STO/87,93` forecast + gridpoints (snowfall, snow level, wind gusts), and `AFDSTO`. X not needed. |
| `@NWSReno` | Truckee / east slope warnings, forecast, AFD | **Direct free API**: `api.weather.gov` alerts (`CAZ072`, `NVZ002`), `REV/31,100` forecast, and `AFDREV`. X not needed. |
| `@TahoeWeather` | Local storm/travel nuance ("Tahoe Daily Snow") | **No public API** — keep as optional X account (plus CDEC `CSL`/`BLC` free snow gauges for measured 48h snow). |
| `@PlacerSheriff` | Local Placer County emergencies/closures | **Optional X account** (Placer County RSS feeds carry general news, not real-time sheriff road holds). |
| `@OpenSnow` | Paid daily snow narrative | **Do not scrape** (paywalled `isAccessibleForFree: "False"`, Cloudflare `robots.txt` `Content-Signal: ai-train=no,use=reference`; violates C-006). Optional X only, or rely on NWS AFD + gridpoints. |
| `@CaltransDist10` | SR-4 / SR-108 / SR-88 (south of Tahoe) | **Exclude** from I-80 Donner Pass Feed. |
| `@CHPSouthLake` | US-50 / Echo Summit / SR-89 | **Exclude** from I-80 Feed (belongs in separate US-50 Feed). |
| `@CHPPlacerville` | US-50 west slope | **Exclude** from I-80 Feed (belongs in separate US-50 Feed). |

### Live data findings (December 28, 2026)

- **Caltrans RWIS (`rwisStatusD03.json`) rejected:** all I-80 stations report `inService: "true"` with stale `recordTimestamp` values from `2026-05-19` (over 7 months old). Do not rely on RWIS until Caltrans restores live updates.
- **Prototype CHP XML bugs caught against live feed:** live XML uses spaces around attributes (`<Dispatch ID = "TKCC">`, `<Log ID = "...">`) and CRLF endings, which broke the earlier prototype's strict `ID="TKCC"` match. Live I-80 holds and ETOs also appear inside `SLIDE`/`1183` incident details, not only `CHAINS`/`CLOSURE` log types.
- **CDEC `CSL` and `BLC` work cleanly:** free JSON gauges provide real 48-hour snow depth/SWE changes at Donner Summit (`CSL`) and Blue Canyon (`BLC`), with `-9999` sentinel filtering.

## Multi-service Language Model priority and private Key storage, December 28, 2026

The Operator holds four personal AI subscriptions with expiring monthly API credits:

| Service | Plan | Included Monthly API Credits | Wire Format |
|---|---|---|---|
| **Proton Lumo** | Proton Visionary | \$15/mo (Lumo API, launched Dec 10, 2026) | OpenAI-Compatible (`https://lumo-api.proton.me/v1`) |
| **Google Gemini** | Google AI Pro | \$10/mo in Google AI Studio (+ free tier on fast models) | OpenAI-Compatible (`https://generativelanguage.googleapis.com/v1beta/openai`) |
| **OpenAI** | ChatGPT Pro | \$100–\$500/mo depending on tier | OpenAI-Compatible (`https://api.openai.com/v1`) |
| **Anthropic Claude** | Claude Max / Pro | \$100/mo on Max, \$0 on Pro | Anthropic (`https://api.anthropic.com/v1/messages`) |

### Design decisions

- **Two wire formats, configurable priority order** (`FR-044`, `C-009`, `MODEL_SERVICE`). Supporting `OpenAI-Compatible` and `Anthropic` covers all four services (plus OpenRouter or local models) without SDK lock-in. The Operator defines the priority order (for example, `lumo → gemini → openai → anthropic → Plain Text`), and a Feed may optionally prefer one Model Service first. When a Key is missing, credits run out (`HTTP 402`/`429`), a service fails, or the text check rejects the output, status-feeds tries the next Model Service automatically before falling back to Plain Text (`UC-004 BR-008`).
- **Structured output portability** (`MODEL_SERVICE.schema_mode`). Services choose `JsonSchema`, `JsonObject`, or `Prompt` (so newer OpenAI-compatible endpoints like Proton Lumo work reliably), while the Feed's Fact Rules validator (`UC-004 BR-003`) stays the final safety gate.
- **Included credits vs. metered spend** (`MODEL_SERVICE.billing_mode`). Marking subscription-backed services as `IncludedCredits` lets `FR-032` enforce extra spend only on `Metered` services using optional configured rates, avoiding brittle hardcoded price tables.
- **Public repository holds Key names only** (`FR-045`, `UC-002 BR-002`, `UC-003 BR-003`). Tracked Installation and Feed Settings store only variable names (`GEMINI_API_KEY`, `LUMO_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `X_BEARER_TOKEN`). Private Key values live solely in:
  1. **Local trials:** a gitignored environment file (`.env` / `.dev.vars`) or shell environment, or injected at launch via a password manager CLI (for example Proton Pass `pass-cli run`).
  2. **Published cloud Runs:** the hosting platform's encrypted secret store (for example Cloudflare Workers Secrets or GitHub Actions Secrets).
  3. **Runtime safety:** Keys never appear in Outputs, error text, or logs (`NFR-007`).

In the standalone `poc/i80-donner/` POC, the Operator asked for direct single-service testing (no fallback chain) to compare **Google Gemini** and **Proton Lumo** side by side.

## Not decided yet

- **The license** for the project's own files. Proposed: MIT, which lets anyone reuse the code. Without one, others may read the repository but not reuse it.
- **The host.** The prototype is written for Cloudflare, but nothing in the specification depends on it.
- **Approval** of the requirements, the entity model and the use cases.
