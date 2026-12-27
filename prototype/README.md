# Prototype: Tahoe roads

Built before the requirements in `../docs/`, to learn what the sources give. It is kept as evidence and is not developed further. Run the commands below in this folder.

Small feeds that read public notices, sum them up and publish one JSON status each. Any app can read them; Signalboard is the first.

The only feed so far is **`/tahoe-roads`**: I-80 over Donner Summit and US-50 over Echo Summit, both directions.

## How it works

Every 5 minutes a Cloudflare Worker reads the sources, works out the road facts, and saves one JSON. The web address hands back the latest one.

- **Caltrans' signs decide the facts.** Closures, holds and chain levels come from the sign data, never from Claude.
- **Claude only writes text:** a headline, a two-line summary, and a note when a notice disagrees with the signs. It is asked when the roads change, or at most every 15 minutes for new CHP or X items, and never more than 40 times a day.
- **It works without keys.** With no Claude key the summary is put together by plain rules, and `summary_by` says `rules` instead of `claude`.
- **Old data shows.** `data_timestamp` is Caltrans' own time. `age_minutes` and `stale` are worked out when the address is read, so a dead job can't look fresh.

## Sources of `/tahoe-roads`

| Source | What it gives | Key | Cost |
|---|---|---|---|
| Caltrans chain control signs, District 3 | Chains, holds and closures at each sign, every minute. District 3 covers both roads to the Nevada line. | none | free |
| Caltrans road pages for 80 and 50 | Slides, roadwork, fog and truck rules in words. Can lag behind the signs. | none | free |
| CHP incident log | Crashes and hazards, and the Truckee center's own chain updates for both roads | none | free |
| National Weather Service | Storm alerts, and the forecast at both summits | none | free |
| X: CHP_Truckee, CHPSouthLake, CaltransDist3, TahoeWeather ("Tahoe Daily Snow") | Their posts from the last 12 hours, used only as input for Claude | X developer key | $0.005 per new post, capped at 60 a day ($0.30) |
| Claude | The text | Claude API key | about 2 cents a call with the model set here, capped at 40 a day |

## The JSON

See `samples/2026-12-27T1052/output.json`. The fields every feed should have:

| Field | Meaning |
|---|---|
| `status` | The worst direction: `CLOSED`, `HELD`, `ESCORT`, `CHECK`, `UNKNOWN`, `CHAINS`, `METERED` or `OPEN` |
| `headline`, `summary`, `summary_by` | The text, and who wrote it |
| `data_timestamp`, `age_minutes`, `stale` | How old the data is. Gray the widget out when `stale` is true. |

`/tahoe-roads` adds `roads.i80` and `roads.us50`, each with `eastbound` and `westbound` (`status`, `chain_level`, `from`, `to`, `trucks`, `text`), plus `notices`, `disagreement` and `sources`.

`CHECK` means the Caltrans page reports a closure that no sign shows, or a sign shows a status this code doesn't know. Read the notices then.

### In Signalboard

A REST plugin reads it with no code change, using paths like these in its manifest:

```json
"data_mapping": {
  "status":    { "type": "string", "source_path": "status" },
  "i80_east":  { "type": "string", "source_path": "roads.i80.eastbound.text" },
  "i80_west":  { "type": "string", "source_path": "roads.i80.westbound.text" },
  "us50_east": { "type": "string", "source_path": "roads.us50.eastbound.text" },
  "us50_west": { "type": "string", "source_path": "roads.us50.westbound.text" },
  "summary":   { "type": "string", "source_path": "summary" },
  "age":       { "type": "number", "source_path": "age_minutes" }
}
```

## Run it

Needs Node 22 or later.

```
npm install
npm test
npm run once                               # live sources, prints the JSON
npm run once -- samples/2026-12-27T1052    # the saved sample
```

## Put it online

```
npx wrangler login
npm run deploy                                # prints the address; creates the storage
npx wrangler secret put ANTHROPIC_API_KEY     # optional
npx wrangler secret put X_BEARER_TOKEN        # optional
```

`CLAUDE_MODEL` and the two daily limits are in `wrangler.jsonc`. A smaller model such as `claude-haiku-5-5` costs well under a tenth of a cent a call. The default model needs Anthropic's standard 30-day data retention.

## Not proven yet

- **Live fetching from code.** The parsers were checked against pages read in a browser. `npm run once` is the first real test.
- **Cloudflare's reach.** Whether Caltrans and CHP answer requests that come from Cloudflare is unknown until the first deploy.
- **Cloudflare's free plan.** It allows 10 ms of computing per run. A run took 3 to 5 ms once warm on the build machine and more on a cold start. If runs get cut off, the $5 a month plan fixes it.
- **Claude and X.** Both parts were tested against stand-ins only.
- **Closures.** No sign showed one on these roads that day, so closure handling is tested only with edited data.
