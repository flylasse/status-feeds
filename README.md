# status-feeds

A status monitor for any topic. Name the sources, write a prompt that says what matters, and get one short, current status as JSON at a web address that any app can read.

The first feed is Tahoe roads: I-80 over Donner Summit and US-50 over Echo Summit, both directions.

## Where it stands

The specification is a first draft, waiting to be trimmed. There is no finished program yet, only a prototype of the Tahoe roads feed.

| Folder | What it holds |
|---|---|
| `docs/` | The specification: `vision.md`, `glossary.md`, `requirements.md`, `entity_model.md`, `use_cases.puml` and `use_cases/`. Start with `review.md`, which sums it up and says what could go. |
| `prototype/` | The Tahoe roads prototype, with its tests and one saved morning of road data |
| `vendor/aiup-marketplace/` | An unchanged copy of the AI Unified Process skills the project is developed with |
| `tools/` | The check for the specification: `python tools/lint_specs.py --strict` |

`AGENTS.md` says how the work is done.

## License

No license has been chosen yet for this project's own files. `vendor/aiup-marketplace/` is under the Apache License 2.0; see its `LICENSE` and `NOTICE`.
