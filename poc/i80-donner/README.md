# One-Off POC: I-80 Donner Pass

Standalone Node 22 proof of concept deployed live on Google Cloud Run (`us-east1`) to validate:

1. **Right now** — how CHP and Caltrans view I-80 over Donner Pass (Applegate to Nevada state line, EB & WB).
2. **Last 1–2 days** — what changed (`state_changes` + Caltrans sign `statusTimestamp` + CDEC 48h snow delta).
3. **Next few days** — expected weather, chain controls (**R-1 / R-2 / R-3**), and closure risk (`outlook`), clearly separated from current facts.
4. **Consumer-agnostic output** — compact commentary fields (`headline`, `summary`, `commentary.now`, `commentary.past_48h`, `commentary.outlook`) alongside structured facts and a tiny `/` HTML preview card so any consumer can pick what it needs.

For the broader architectural lessons and strategic take on building LLM-powered personal dashboards (including whether to keep a heavy client app like Signalboard), see **[`HANDOFF.md`](./HANDOFF.md)**.

## Architecture & File Map

```text
Scheduled POST /tasks/refresh (OIDC) ──► refreshNow() [skips after POC_STOP_AFTER]
   │  (12 official feeds + optional X)
   ▼
src/sources/*   ──► isolated parsers + Keep Time carryover (60m default)
   │
   ▼
Deterministic core (code owns safety & numbers)
   ├─ src/index.js   buildDirections()   → authoritative EB/WB + CHECK overrides
   ├─ src/outlook.js buildOutlook()      → NWS alerts + gridpoints + LCS → future risk
   └─ src/history.js buildStateChanges() → rolling 48h diff (+ travel-time spikes)
   │
   ▼
Change-gated narration (src/prompt.js + src/llm.js)
   ├─ Single direct provider per run (no fallback chain in POC)
   ├─ Provider-switch immediate retry + strict safety/length check
   └─ Zero-key plainText() fallback on any error or limit
   │
   ▼
src/store.js ──► Firestore Enterprise (feeds/, feed_state/) | in-memory locally

Public GET /i80-donner | GET / ──► load saved output ──► view() computes live age & stale
Public GET /health             ──► {"ok": true, "store": "firestore" | "memory"}
```

| Path | Role |
|---|---|
| `src/index.js` | Orchestrates `run()` (write path), `Keep Time` carryover, change-gated narration, and `view()` (read-time staleness) |
| `src/config.js` | Source URLs, I-80 corridor bounds (`cmsMinLon`/`cmsMaxLon`, `minLon`/`maxLon`), and env-configurable defaults |
| `src/http.js` | `fetch` wrapper surfacing `err.cause` (`code` + `message`) so TLS vs. TCP connect timeouts are obvious |
| `src/sources/` | Isolated parsers: `caltrans-signs.js`, `caltrans-cms.js`, `caltrans-lcs.js`, `caltrans-text.js`, `chp.js`, `nws.js`, `cdec.js`, `x.js` |
| `src/history.js` | Rolling 48h `State Change` tracker (status, NWS alerts, CHP incidents, and ≥ 10 min mountain travel-time shifts) |
| `src/outlook.js` | Deterministic multi-day snow/wind/R-1–R-3/closure risk derived from NWS gridpoints, alerts, and planned LCS closures |
| `src/prompt.js` | System prompt, JSON schema, safety validator (`problemWith`), and deterministic `plainText()` fallback |
| `src/llm.js`, `src/claude.js` | Zero-SDK `fetch` client covering `OpenAI-Compatible` (`lumo`, `gemini`, `openai`) and `Anthropic` wire formats |
| `src/schedule.js` | Pacific daytime/nighttime window (`4 AM–9 PM` fast / `9 PM–4 AM` slow), adaptive `stale` threshold, and `POC_STOP_AFTER` cutoff |
| `src/store.js` | Firestore Enterprise adapter (`firebase-admin`) for Cloud Run; automatic in-memory `Map` fallback locally |
| `src/server.js` | Thin HTTP server (`/`, `/i80-donner`, `/health`, OIDC-protected `POST /tasks/refresh`) |
| `firestore.rules`, `firebase-blueprint.json` | Deny-all client Firestore rules (all DB access runs server-side via `firebase-admin`) and collection blueprint |
| `scripts/compare-llms.js` | Side-by-side direct provider test against the saved sample or `--live` |
| `scripts/probe-sources.js` | Zero-dependency reliability probe to test Caltrans/CHP/NWS/CDEC reachability from any IP |
| `scripts/run-once.js` | Single-shot CLI runner (offline sample or live fetch, `--card` preview, `--llm`/`--model`) |

## Source Audit: 11 Suggested X Accounts vs. Direct Free Sources

| X Account | Relevance to I-80 Donner Pass | Strategy in this POC |
|---|---|---|
| `@CaltransDist3` | Primary (chains, closures, alerts) | **Direct free APIs first**: CWWP2 CC signs, CMS signs, LCS closures, `roads.dot.ca.gov/?roadnumber=80` (optional X) |
| `@CHP_Truckee` | Primary (Donner Pass / Truckee) | **Direct free API first**: `media.chp.ca.gov/sa_xml/sa.xml` (`TKCC`) (optional X) |
| `@CHPAuburn` | Primary (Applegate / Gold Run / Colfax) | **Direct free API first**: `media.chp.ca.gov/sa_xml/sa.xml` (`SACC`/`TKCC` geo-filtered) (optional X) |
| `@NWSSacramento` | Primary (west slope / Donner Summit) | **Direct free API**: `api.weather.gov` alerts (`CAZ133`), `STO/87,93` forecast + gridpoints, `AFDSTO` |
| `@NWSReno` | Primary (Truckee / east slope) | **Direct free API**: `api.weather.gov` alerts (`CAZ072`, `NVZ002`), `REV/31,100` forecast, `AFDREV` |
| `@TahoeWeather` | Local travel nuance ("Tahoe Daily Snow") | **Optional X** (one combined query; plus CDEC `CSL`/`BLC` free snow gauges) |
| `@PlacerSheriff` | Local Placer emergencies | **Optional X** (included in combined query) |
| `@OpenSnow` | Paid Daily Snow narrative | **Not scraped** (paywalled `isAccessibleForFree: "False"`, Cloudflare `robots.txt` restricts AI ingestion; violates C-006) |
| `@CaltransDist10` | SR-4 / SR-108 / SR-88 | **Excluded** (south of Tahoe) |
| `@CHPSouthLake` | US-50 / Echo Summit / SR-89 | **Excluded** (separate US-50 feed) |
| `@CHPPlacerville` | US-50 west slope | **Excluded** (separate US-50 feed) |

### Why Caltrans RWIS (`rwisStatusD03.json`) is excluded

During live testing on December 28, 2026, all 7 I-80 RWIS stations reported `inService: "true"` but carried stale `recordTimestamp` values from **`2026-05-19`** (over 7 months old).

### Fixes over the earlier `prototype/` and during live validation

- **CHP XML:** Matches live attribute spacing (`<Dispatch ID = "TKCC">`, `<Log ID = "...">`) and CRLF endings; extracts holds/closures/ETOs from `SLIDE` and `1183` logs; geo-filters `SACC`/`Auburn` via `<LATLON>` (`>= -121.09`) so valley incidents never leak in.
- **NWS:** Reads **both** Sacramento (`STO`) and Reno (`REV`), plus quantitative gridpoints (`snowfallAmount`, `snowLevel`, `windGust`, `iceAccumulation`) and `AFDSTO`/`AFDREV` `.KEY MESSAGES...` highlights.
- **Caltrans CMS (overhead boards):** Filters by **longitude** (`-121.16` to `-119.99`, fallback milepost `>= 110`) to catch boards with bad Caltrans county postmiles (e.g., Kingvale/Soda Springs board `1281` publishing `milepost: 2`) while dropping valley commuter boards; drops permanent `STEEP DOWNGRADE` signs; extracts mountain `MINUTES TO:` travel times (`Crystal Springs → 20 JCT / TRUCKEE`) into `active_notices.caltrans_travel_times`, logs a `State Change` when travel time shifts by ≥ `TRAVEL_TIME_CHANGE_MINUTES` (default `10`), and buckets the change-gate key so 1–5 min jitter never triggers unnecessary LLM calls.
- **Caltrans signs & LCS:** Uses `statusTimestamp` for control-change timing; separates rest-area closures from mainline `CHECK` triggers.
- **Resilience (`Keep Time`):** Extends `KEEP_MINUTES` (default `60`) carryover across all 4 Caltrans feeds (`signs`, `cms`, `lcs`, `road_text`) while `sources[]` still truthfully records `ok: false` when a fetch fails.
- **Error visibility & prompt discipline:** `src/http.js` includes `err.cause` (`code` + `message`); `src/prompt.js` instructs `STRICTLY <= 320 chars` for `summary` so fast models stay below the validation cap; `writeText()` tracks `provider_model` so switching providers retries immediately instead of stalling behind a prior provider's failure cooldown.
- **Cloud Run route & schedule:** Uses `/health` (Cloud Run reserves `/healthz` at the front end), OIDC-authenticated `POST /tasks/refresh`, adaptive Pacific polling (`4 AM–9 PM` every 15 min, `9 PM–4 AM` hourly) with matching `stale` windows (`45m` day / `135m` night), and optional `POC_STOP_AFTER` hard cutoff.
- **X:** Uses **one combined X v2 query** (`from:A OR from:B ...`) with `X_CHECK_INTERVAL_MINUTES` (default `30`) instead of per-account polling.

## Run It Locally

CLI scripts, tests, and the reliability probe require **Node 22+ and zero installed packages**. Only server mode (`npm start` / `npm run serve` importing `firebase-admin` and `google-auth-library`) needs dependencies installed (`bun install` or `npm install`).

```bash
cd poc/i80-donner
npm test                                    # 26/26 unit + replay tests
npm run sample                              # offline Dec 28, 2026 Blizzard Warning card preview
npm run once -- --card                      # live fetch, compact card preview (alias: --widget)
npm run once -- --state .state.json --card  # live fetch keeping 48h state transitions
npm run compare                             # compare Gemini and Proton Lumo on saved sample
npm run probe                               # 6 runs × 60s reliability check across 10 official URLs
node scripts/probe-sources.js --caltrans-only --sequential --runs 6 --interval 60 --out probe.json
bun install && npm run serve                # http://localhost:8080/ preview + /i80-donner JSON
```

Optional environment variables (direct single-provider selection; no fallback chain in the POC):

- `LLM_PROVIDER` — `lumo`, `gemini`, `openai`, `anthropic`, or `none` (also via `--llm <name>` and `--model <id>`). When unset, picks whichever single key is present.
- `LUMO_API_KEY` — Proton Lumo API (`https://lumo-api.proton.me/v1`, default `lumo-lite`, prompt-JSON mode).
- `GEMINI_API_KEY` — Google Gemini OpenAI-compatible API (`https://generativelanguage.googleapis.com/v1beta/openai`, default `gemini-3.5-flash-lite`, `json_schema` mode).
- `OPENAI_API_KEY` — OpenAI API (default `gpt-5-mini`).
- `ANTHROPIC_API_KEY` — Anthropic Claude API (default `claude-haiku-5-5`).
- `X_BEARER_TOKEN` — enables the optional combined X v2 query (`X_MAX_POSTS_PER_DAY=25`, `X_CHECK_INTERVAL_MINUTES=30`).
- `TRAVEL_TIME_CHANGE_MINUTES` — default `10`; `KEEP_MINUTES` — default `60`; `DAY_START_HOUR=4`, `DAY_END_HOUR=21`, `DAY_INTERVAL_MINUTES=15`, `NIGHT_INTERVAL_MINUTES=60`, `POC_STOP_AFTER` — optional ISO timestamp cutoff.

Without any LLM key, deterministic `rules` text runs at \$0.

## Live Google Cloud Deployment Blueprint

The POC runs on a **standard Google Cloud project** (Always Free tier covers this workload; Starter Tier lacks Secret Manager and Cloud Scheduler). All private identifiers and `.firebaserc` / `firebase-applet-config.json` stay gitignored.

1. **Enable APIs:** `run.googleapis.com`, `firestore.googleapis.com`, `firebase.googleapis.com`, `firebaserules.googleapis.com`, `secretmanager.googleapis.com`, `cloudscheduler.googleapis.com`.
2. **Firestore Enterprise:** Create named database `i80-donner-db` in `us-east1` (`--edition=enterprise --enable-firestore-data-access --enable-realtime-updates`) and release [`firestore.rules`](./firestore.rules) (deny-all for direct client access; audited **5/5**).
3. **Secret Manager:** Create `lumo-api-key` and `gemini-api-key`, upload Version 1 via stdin (`--data-file=-`), and grant `roles/secretmanager.secretAccessor` only to `<PROJECT_NUMBER>-compute@developer.gserviceaccount.com`.
4. **Cloud Run (`--no-build`, `nodejs24`):**
   ```bash
   CLOUDSDK_CORE_INTERACTIVE_UX_STYLE=OFF gcloud alpha run deploy i80-donner-poc \
     --project="<PROJECT_ID>" --billing-project="<PROJECT_ID>" \
     --source . --no-build --base-image=nodejs24 --run-upload \
     --region=us-east1 --allow-unauthenticated \
     --set-secrets=LUMO_API_KEY=lumo-api-key:latest,GEMINI_API_KEY=gemini-api-key:latest \
     --set-env-vars=LLM_PROVIDER=gemini,NODE_OPTIONS=--use-system-ca,FIRESTORE_DATABASE_ID=i80-donner-db,GCP_PROJECT_ID=<PROJECT_ID>,POC_STOP_AFTER=2027-01-03T23:59:59-08:00,DAY_START_HOUR=4,DAY_END_HOUR=21,DAY_INTERVAL_MINUTES=15,NIGHT_INTERVAL_MINUTES=60,SCHEDULER_SA_EMAIL=<PROJECT_NUMBER>-compute@developer.gserviceaccount.com \
     --labels=managed-by=antigravity --quiet
   ```
5. **Cloud Scheduler (OIDC-authenticated, `America/Los_Angeles`):**
   - `i80-donner-day`: `*/15 4-20 * * *` → `POST <SERVICE_URL>/tasks/refresh`
   - `i80-donner-night`: `0 21-23,0-3 * * *` → `POST <SERVICE_URL>/tasks/refresh`
   - Unauthenticated `POST /tasks/refresh` returns HTTP `401`.
6. **Switch LLM provider or clean up after cutoff:**
   ```bash
   # Switch active provider (after ensuring the target secret version is valid)
   gcloud run services update i80-donner-poc \
     --project="<PROJECT_ID>" --region=us-east1 \
     --update-env-vars=LLM_PROVIDER=lumo --quiet

   # After POC_STOP_AFTER passes, refreshes already skip upstream/LLM calls;
   # pause or delete scheduler jobs when done testing:
   gcloud scheduler jobs pause i80-donner-day --project="<PROJECT_ID>" --location=us-east1 --quiet
   gcloud scheduler jobs pause i80-donner-night --project="<PROJECT_ID>" --location=us-east1 --quiet
   ```

## Live Test Evidence (December 28, 2026)

### Side-by-side LLM comparison (saved Blizzard Warning sample)

| Model | Latency | Tokens (in / out) | JSON mode | Editorial takeaway |
|---|---:|---:|---|---|
| `gemini/gemini-3.5-flash-lite` | **1,688 ms** | 5,638 / 241 | strict `json_schema` | Faster and hit `headline` target (64 chars), but dropped the active Kingvale CHP semi hazard and ran over the `summary` target (438 chars). |
| `lumo/lumo-lite` | 3,002 ms | 4,892 / 250 | prompt-only JSON | Richer driver detail out of the box (Kingvale WB semi hazard, rest-area closure, tonight's light snow, exact CDEC deltas) and stayed within `now`/`past_48h`/`outlook` targets (`headline` 73 chars, `summary` 391 chars). |

Both models were fast, cheap (covered by included monthly plan credits), and passed deterministic safety validation (`problemWith`).

### Autonomous Cloud Run verification (~3 hours after deploy)

Checked live at ~`18:45 PT` on December 28, 2026:

- **Health & coverage:** `status: "OPEN"`, `age_minutes: 17`, `stale: false`, **12/12 official sources OK** (only optional `x` off).
- **LLM commentary:** `text_written_by: "language_model"` (`gemini/gemini-3.5-flash-lite`), headline: `"I-80 open with truck screening; multi-day blizzard approaches"`.
- **Autonomous `state_changes`:** Captured live status boot transitions (`UNKNOWN -> OPEN`) plus a live CHP incident (`"CHP Traffic Hazard: I80 E / Hirschdale Rd Ofr, EB JEO HIRSCHDALE, 3 MILES"`).
- **Mountain travel times:** `Crystal Springs → 20 JCT` (`16 min`) and `Crystal Springs → TRUCKEE` (`38 min`), up smoothly from `14` / `35 min` earlier without firing noisy state changes.
- **Test 1 egress finding:** Earlier during initial rollouts, 4 of 6 Cloud Run `us-east1` refreshes hit a 10s `UND_ERR_CONNECT_TIMEOUT` against Caltrans's `149.136.20.0/24` subnet (`cwwp2.dot.ca.gov` & `roads.dot.ca.gov`), while CHP, all 6 NWS endpoints, and CDEC succeeded every time. Extending `Keep Time` carryover across all 4 Caltrans sources keeps brief blips from blanking out data, and [`scripts/probe-sources.js`](./scripts/probe-sources.js) lets you compare residential IP reachability against Cloud Run.

## Multi-Source Fallback & Data Quality

When primary Caltrans Chain Control signs (`caltrans_signs`) time out or fail past `Keep Time`, the POC automatically moves down a deterministic fallback chain instead of collapsing to `UNKNOWN · STALE`:

1. **`caltrans_signs`** (live authoritative signs — `data_quality: "good"` when all enabled sources answer)
2. **`caltrans_signs_cached`** (last good signs within `KEEP_MINUTES`, default `60m`)
3. **`caltrans_road_text_fallback`** (`roads.dot.ca.gov` narrative chain controls / closures; truck-only semi closures stay in `trucks`)
4. **`chp_cad_fallback`** (`media.chp.ca.gov/sa_xml/sa.xml` `CHAINS`, `CLOSURE`, `1013`, and I-80 `SNOW Information` logs, replayed chronologically so `NEG CHAIN CONTROL` / `REOPENED` clear older notices)
5. **`caltrans_cms_fallback`** / **`caltrans_lcs_fallback`** (overhead boards posting `CHAINS REQUIRED`/`CLOSED`, or active mainline full LCS closures)
6. **`none`** (both Caltrans and CHP unavailable or silent — reports `UNKNOWN` with `data_quality: "poor"`)

Even if `caltrans_road_text` reports no chain controls, a stricter active CHP fallback (`CHAINS`, `HELD`, `CLOSED`, `CHECK`) overrides it. `stale` now tracks whether the refresh check itself stopped (`checked_age_minutes > staleMinutes`, or primary sign age when `data_quality === "good"`), while `data_quality` honestly flags `"degraded"` (`PARTIAL` banner) or `"poor"` (`POOR DATA` banner).

## Output Fields

The JSON published at `/i80-donner` is consumer-agnostic so any app can pick the elements it needs:

| Field | Purpose |
|---|---|
| `status` | Worst of eastbound/westbound from the best available road source (`Fact Rules`) |
| `status_source` | Which source backed `status` (`caltrans_signs`, `caltrans_signs_cached`, `caltrans_road_text_fallback`, `chp_cad_fallback`, `caltrans_cms_fallback`, `caltrans_lcs_fallback`, or `none`) |
| `data_quality`, `data_quality_note`, `failed_sources` | Explicit `"good"`, `"degraded"`, or `"poor"` rating, human-readable explanation, and list of failed enabled sources |
| `headline` | Single-line summary (≤ 65 chars target) |
| `summary` | Combined Now / Past 48h / Next few days text (prompt asks ≤ 320 chars, hard cap 480) |
| `commentary.now` | Current Caltrans + CHP view (≤ 130 chars target) |
| `commentary.past_48h` | What changed in the last 1–2 days (≤ 130 chars target) |
| `commentary.outlook` | Expected weather, R-1/R-2/R-3 chain controls, and closure risk (≤ 150 chars target) |
| `text_written_by`, `text_model` | `"language_model"` or `"rules"`, plus `provider/model` when written by an LLM |
| `directions.eastbound`, `directions.westbound` | Authoritative direction status, chain level, bounds, trucks, and `last_changed_at` |
| `outlook` | Deterministic multi-day risk (`overall_risk`, `expected_controls`, `total_snow_in`, `peak_gust_mph`, `windows`, `active_alerts`) |
| `state_changes`, `baseline_notes`, `recent_snow` | Rolling 48h transitions plus official sign-change and CDEC snow deltas |
| `active_notices` | Underlying filtered notices: `caltrans_cms`, `caltrans_travel_times`, `caltrans_road_text`, `caltrans_closures`, `chp_incidents`, `chp_updates`, `nws_afd_highlights` |
| `sources` | Per-source `ok`, `as_of`, and `error` (with `err.cause` detail) |
| `age_minutes`, `checked_age_minutes`, `stale` | Computed on read so stopped runs look `stale` and active degraded runs show `Checked Xm ago` |

See **[`HANDOFF.md`](./HANDOFF.md)** for the strategic write-up on how this approach compares to heavier dashboard apps like Signalboard.
