# Handoff Note: Delivering LLM-Powered Personal Status Dashboards

Written December 28, 2026, right after shipping [`poc/i80-donner/`](./README.md) from idea to a live, Always-Free, scheduled Cloud Run + Firestore + LLM status feed in one afternoon.

## 1. Executive Summary — Why This Felt Almost Too Easy

Building and deploying the I-80 Donner Pass POC forced an honest realization: **the hard part of a personal status dashboard is no longer building a configurable client app with plugins, parsers, and UI layout engines.**

In 2026, a small server-side job plus a cheap LLM turns messy, noisy public feeds into crisp, personalized, home-screen-ready JSON (and a tiny HTML card) in a few hundred lines of code—hosted free, running 24/7 with zero client battery drain, and readable by *anything* that speaks HTTP.

That naturally raises the **Signalboard question**: if publishing a smart feed is this fast, what is the right role for a big, general-purpose dashboard app today?

## 2. The Architecture Pattern: "Smart Feed, Thin Glass"

```text
  SMART FEED (always-on, server-side, ~500 lines)
  ─────────────────────────────────────────────────────────────────
  Public sources (APIs / XML / HTML / optional X)
       │
       ▼
  Deterministic facts + rolling 48h diff + separate outlook
       │  (code owns closures, thresholds, counts, and timestamps)
       ▼
  Change-gated cheap LLM commentary + safety validator
       │  (OpenAI-compatible & Anthropic HTTP; plainText fallback)
       ▼
  Persistent latest output + state  ──►  GET /<feed>  (JSON)
                                         GET /        (HTML card)
                                              │
                                              ▼
  THIN GLASS (interchangeable, dumb, zero business logic)
  ─────────────────────────────────────────────────────────────────
  Android widget (KWGT) · Phone PWA · Glance · Home Assistant · E-ink · Signalboard-lite
```

Why this split works so well:

- **Cheap models are plenty once code owns hard facts.** Because deterministic code decides `OPEN`/`CHAINS`/`HELD`/`CLOSED`/`CHECK`, computes 48h deltas, and derives multi-day storm risk, the LLM only compresses pre-structured JSON into short human sentences. Fast tiers (`gemini-3.5-flash-lite`, `lumo-lite`, `claude-haiku-5-5`) handle this in 1.7–3.0 seconds—costing pennies or \$0 against expiring monthly subscription credits.
- **No SDK lock-in.** Supporting just two plain-HTTP wire formats (`OpenAI-Compatible` and `Anthropic`) covers Proton Lumo, Google Gemini, OpenAI, Anthropic, and any router/orchestrator (OpenRouter, Cloudflare AI Gateway, provider `auto` routing) as a single `base_url` + `model` entry. A tiny ordered failover list only matters if you want to burn across multiple separate personal subscriptions before degrading to deterministic plain text.
- **Freshness never lies.** Computing `age_minutes` and `stale` at read time guarantees a dead cron job can never masquerade as live data.
- **Consumer independence.** Keep output fields generic (`status`, `headline`, `summary`, `commentary.{now, past_48h, outlook}`, `outlook`, `state_changes`, `stale`). Never bake widget-specific layout rules into the feed.

## 3. Real-World Lessons Learned from Live Deployment (Dec 28, 2026)

1. **Direct official sources beat scraping and X.** Auditing 11 suggested X accounts revealed that 5 primary agencies already publish free structured feeds (`cwwp2.dot.ca.gov`, `roads.dot.ca.gov`, `media.chp.ca.gov`, `api.weather.gov`, `cdec.water.ca.gov`). Only 2 accounts (`@TahoeWeather`, `@PlacerSheriff`) added genuine social nuance, and `@OpenSnow` was paywalled/blocked (excluded per `C-006`).
2. **Government data has quiet traps—inspect live payloads early.**
   - Caltrans RWIS (`rwisStatusD03.json`) returned `HTTP 200` and `inService: "true"` with **7-month-old timestamps** (`2026-05-19`). Always validate timestamps, not just HTTP status codes.
   - Caltrans CMS board `1281` (Kingvale/Soda Springs) published county postmile `2` instead of `172`. Filtering by **longitude** fixed it permanently.
   - CHP live XML used spaced attributes (`<Dispatch ID = "TKCC">`), CRLF endings, and tucked traffic holds into `SLIDE`/`1183` incident logs rather than `CHAINS`/`CLOSURE` types.
   - Overhead CMS travel-time signs (`Crystal Springs → 20 JCT / TRUCKEE`) are worth tracking via delta thresholds (`>= 10 min`) instead of noisy raw values.
3. **Cloud egress is not uniform (Test 1 matters).** Early Cloud Run `us-east1` ticks hit intermittent 10s `UND_ERR_CONNECT_TIMEOUT` failures against Caltrans's `149.136.20.0/24` subnet (4 of the first 6 runs) while CHP, NWS, and CDEC succeeded 100% of the time—and the live autonomous run ~3 hours later succeeded **12/12**. Extending `Keep Time` carryover (`60m`) across *all* Caltrans feeds kept brief blips from blanking out the card, while `sources[]` still truthfully flagged failures.
4. **Small operational gotchas worth copying forward:**
   - Cloud Run's front end reserves `/healthz` → use `/health`.
   - Node `undici` wraps network failures in a generic `"fetch failed"` message → always surface `err.cause.code` + `err.cause.message`.
   - Fast LLMs drift over soft length targets (Gemini wrote `524 > 480` once) → state strict shorter targets in the prompt and keep deterministic validation headroom.
   - Switching LLM providers must bypass a prior provider's failure cooldown (`provider_model` in state), or a broken key stalls the replacement key.
   - **Starter Tier vs. Standard Always-Free:** Starter Tier is great for zero-key prototypes, but it lacks Secret Manager and Cloud Scheduler. A Standard GCP project with Always Free allowances (`Cloud Run` scale-to-zero, named `Firestore Enterprise` DB, ≤ 6 secrets, ≤ 3 scheduler jobs) still costs \$0/month for personal feeds while holding keys securely.
   - **Adaptive cadence + hard cutoff:** Polling every 15 min daytime (`4 AM–9 PM PT`) and hourly overnight (`9 PM–4 AM PT`), paired with change-gated LLM calls and an explicit `POC_STOP_AFTER` env var, removes runaway-cost anxiety for throwaway experiments.

## 4. Resolving the Signalboard Identity Crisis (Late-2026 Landscape)

Signalboard tried to solve *one* hard problem inside *one* big client app: *"fetch from any source, parse it, map it, and render it nicely."* Today that problem splits cleanly—and the **server side** (fetching + parsing + LLM synthesis) belongs in tiny cloud feeds, leaving the **glass** remarkably thin.

| Consumption option | Best for | Pros | Trade-offs |
|---|---|---|---|
| **KWGT** (Android) | Native Android home-screen widgets | Zero custom APK or Play Store loop; reads JSON directly (`wg(url, json, .commentary.now)`); full visual styling in minutes | Android-only; manual JSON path setup per widget |
| **HTTP Shortcuts / Tasker / MacroDroid** (Android) | Widgets + threshold push alerts | Easy alerts when `status` flips to `CHAINS`/`CLOSED` or `stale` turns true | Utilitarian visuals compared to KWGT or HTML |
| **Built-in `/` HTML card as a PWA** | Instant mobile + desktop card | Already built and deployed with every feed; zero extra apps; update CSS/layout in 10 seconds | Home-screen icon launch rather than live embedded Android widget (unless paired with KWGT) |
| **Glance** (self-hosted) | Clean multi-feed dashboard page | Declarative YAML `custom-api` widgets render JSON feeds gorgeously on phone & desktop; tiny footprint | Web dashboard, not a native Android launcher widget |
| **Home Assistant** | Already-running smart home users | REST sensor + companion widgets + battle-tested push notifications + history graphs | Overkill if you aren't already running HA |
| **E-ink / wall displays** (e.g., TRMNL) | Ambient glanceable status | Same JSON or `/` HTML endpoint works directly | Extra hardware |
| **Thin-Glass Signalboard** | Keeping your own bespoke app | **Dramatically smaller codebase:** delete generic source fetchers, auth/key storage, and complex mapping DSLs—render *one* universal card contract (`status`, `headline`, `commentary`, `outlook`, `stale`) plus push alerts | Still requires maintaining an Android/client build pipeline |

### Where to place your bet: micro-feeds vs. the full `docs/` platform

With AI-assisted development lowering the cost of writing a clean, tested ~500-line Node service to an afternoon:

- **Stay micro-feed-first (1–3 quirky topics):** Duplicate the `poc/i80-donner/` template per topic (its own Cloud Run service or route, its own sources, its own prompt). Zero framework tax, zero cross-feed regressions, and each feed can take its own quirky deterministic rules without contorting a generic DSL.
- **Move to the shared `status-feeds` platform (`docs/`) at ~5+ feeds:** Once you are managing the same Secret Manager mounts, OIDC scheduler plumbing, `OpenAI-Compatible` + `Anthropic` failover chain, and deploy pipeline across half a dozen topics, extracting the shared runner pays for itself. Until then, **don't rush to build the platform just because the spec exists**—let 2–3 real micro-feeds tell you what actually repeats.

### Honest recommendation for Signalboard

Don't throw Signalboard away in frustration—**demote it.** Treat every "data source + LLM processing" problem as a server-side feed returning the universal JSON contract above. Then test living with **KWGT (home screen) + the `/` PWA card** for a week during the coming storm. Only keep investing in Signalboard for things KWGT/PWA genuinely can't do cleanly (for example, polished multi-feed mobile UX, zero-setup onboarding, or unified push alerts).

## 5. Repeatable Playbook for the Next Feed

1. **Audit direct free sources first** (APIs, XML, JSON, RSS, public pages); check `robots.txt`/terms and verify **timestamps**, not just `HTTP 200`. Keep X/paid APIs strictly optional.
2. **Put hard facts, rolling history, and future outlook in code.** Keep `state` small (one Firestore doc) and extend `Keep Time` carryover across every upstream source.
3. **Add one narrow LLM prompt + deterministic validator.** Use a cheap fast model, require strict character budgets, surface `text_written_by`/`text_model`, and keep a zero-key `plainText()` fallback.
4. **Ship with safe plumbing from day one:** `/health`, OIDC-protected `POST /tasks/refresh`, deny-all client `firestore.rules`, Secret Manager `--set-secrets`, adaptive day/night cron, and `POC_STOP_AFTER` for experiments.
5. **Serve both JSON (`/<feed>`) and a minimal domain-only HTML card (`/`).** Let the consumer (KWGT, Glance, PWA, Signalboard-lite) stay dumb.
6. **Keep secrets and personal project IDs out of git** (`.gitignore` `.firebaserc`, `firebase-applet-config.json`, `.env*`; sanitize tests).

## 6. Open Decisions & Post-POC Housekeeping

- **LLM provider choice:** `gemini/gemini-3.5-flash-lite` is live and working well; if you want Proton `lumo/lumo-lite` as default (richer detail in the side-by-side test), upload a fresh `lumo-api-key` Version 2 and switch `LLM_PROVIDER=lumo`.
- **Caltrans reachability check:** Run `npm run probe` locally (`poc/i80-donner/`) to compare your residential IP against Cloud Run `us-east1`'s intermittent `149.136.20.0/24` timeouts.
- **After Jan 3, 2027 11:59 PM PT:** `POC_STOP_AFTER` stops upstream and LLM calls automatically; pause or delete `i80-donner-day` and `i80-donner-night` in Cloud Scheduler (and keep or remove the Cloud Run service as desired).
- **Repo direction (PR #1 is intentionally left unmerged):** Decide whether to (a) approve and build the full `docs/` multi-feed runner, (b) keep evolving lightweight micro-feeds and trim `docs/` to just the universal JSON feed contract, and (c) shrink Signalboard to a Thin-Glass viewer vs. using KWGT/PWA/Glance.
