# status-feeds

A status monitor for any topic. Name the sources, write a prompt that says what matters, and get one short, current status as JSON at a web address that any app can read.

The first feed is Tahoe roads: I-80 over Donner Pass, both directions (with US-50 over Echo Summit modeled as a separate feed).

## Where it stands

The specification is a draft, trimmed once and challenged against the I-80 Donner Pass proof of concept, not approved yet. There is no finished program yet, only the earlier Tahoe roads prototype and the standalone I-80 Donner Pass proof of concept.

| Folder | What it holds |
|---|---|
| `docs/` | The specification: `vision.md`, `glossary.md`, `requirements.md`, `entity_model.md`, `use_cases.puml` and `use_cases/`. Start with `review.md`, which sums it up. `decisions.md` has what was decided and why, `first_release_plan.md` what comes next. |
| `poc/i80-donner/` | Standalone one-off proof of concept for I-80 over Donner Pass: past 1–2 days, current Caltrans/CHP status, and multi-day weather/chain/closure outlook formatted for an Android widget |
| `prototype/` | The Tahoe roads prototype (kept unchanged as evidence), with its tests and one saved morning of road data |
| `vendor/aiup-marketplace/` | An unchanged copy of the AI Unified Process skills the project is developed with |
| `tools/` | The check for the specification, `python tools/lint_specs.py --strict`, and the test of the small language model |

`AGENTS.md` says how the work is done.

## License

No license has been chosen yet for this project's own files. `vendor/aiup-marketplace/` is under the Apache License 2.0; see its `LICENSE` and `NOTICE`.
