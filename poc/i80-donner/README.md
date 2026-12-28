# One-Off POC: I-80 Donner Pass

Standalone, zero-dependency Node 22 proof of concept built before full app implementation to validate:

1. **Right now** — how CHP and Caltrans view I-80 over Donner Pass (Applegate to Nevada state line, EB & WB).
2. **Last 1–2 days** — what changed (`state_changes` + Caltrans sign `statusTimestamp` + CDEC 48h snow delta).
3. **Next few days** — expected weather, chain controls (**R-1 / R-2 / R-3**), and closure risk (`outlook`), clearly separated from current facts.
4. **Android widget fit** — compact JSON fields (`headline`, `widget.now`, `widget.past_48h`, `widget.outlook`).

## Source Audit: 11 Suggested X Accounts vs Direct Free Sources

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

### Fixes over the earlier `prototype/`

- Matches live CHP XML attribute spacing (`<Dispatch ID = "TKCC">`, `<Log ID = "...">`) and CRLF endings.
- Extracts holds/closures/ETOs from `SLIDE` and `1183` incident detail lines, not just `CHAINS`/`CLOSURE` logs.
- Geo-filters `SACC`/`Auburn` incidents via `<LATLON>` longitude (`>= -121.09`) so Roseville/Rocklin valley incidents never leak in.
- Reads **both** NWS Sacramento (`STO`) and Reno (`REV`), plus quantitative gridpoints (`snowfallAmount`, `snowLevel`, `windGust`, `iceAccumulation`) and `AFDSTO`/`AFDREV` `.KEY MESSAGES...` highlights.
- Adds Caltrans `statusTimestamp`, CMS overhead warnings (filtering DUI/travel-time noise), LCS active/planned closures (excluding rest-area closures from mainline `CHECK`), and CDEC `CSL`/`BLC` snow gauges.
- Uses **one combined X v2 query** (`from:A OR from:B ...`) with `X_CHECK_INTERVAL_MINUTES` (default 30) instead of per-account polling.

## Run It

Requires Node 22+ and zero `npm install` packages.

```bash
cd poc/i80-donner
npm test                                    # unit + replay tests
npm run sample                              # offline Dec 28, 2026 Blizzard Warning widget preview
npm run once -- --widget                    # live fetch, ASCII Android widget preview
npm run once -- --state .state.json --widget  # live fetch keeping 48h state transitions
npm run serve                               # http://localhost:8787/ preview + /i80-donner JSON
```

Optional environment variables:

- `ANTHROPIC_API_KEY` — enables LLM rewriting (default `claude-haiku-5-5`). Without it, deterministic `rules` text runs at $0.
- `X_BEARER_TOKEN` — enables the optional combined X v2 query (`X_MAX_POSTS_PER_DAY=25`, `X_CHECK_INTERVAL_MINUTES=30`).

## Android Widget Mapping (Signalboard)

```json
"data_mapping": {
  "status":   { "type": "string", "source_path": "status" },
  "headline": { "type": "string", "source_path": "headline" },
  "now":      { "type": "string", "source_path": "widget.now" },
  "past_48h": { "type": "string", "source_path": "widget.past_48h" },
  "outlook":  { "type": "string", "source_path": "widget.outlook" },
  "eb":       { "type": "string", "source_path": "directions.eastbound.status" },
  "wb":       { "type": "string", "source_path": "directions.westbound.status" },
  "risk":     { "type": "string", "source_path": "outlook.overall_risk" },
  "age":      { "type": "number", "source_path": "age_minutes" },
  "stale":    { "type": "boolean", "source_path": "stale" }
}
```
