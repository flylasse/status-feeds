# AIUP Marketplace snapshot (read-only)

An unchanged copy of part of the AI Unified Process Marketplace, <https://github.com/AI-Unified-Process/marketplace>. Every file here except this README is byte for byte the Marketplace's own, and `.gitattributes` keeps git from changing line endings. Never edit it here.

| | |
|---|---|
| Commit | `93e8d5926c2b5f46ebac60a49f7a61e0e0826858` (2026-10-24) |
| Version | `aiup-core` 3.0.0 |
| Copied | 2026-12-27 |
| Files | `aiup-core/` (whole), `docs/workflow.md`, `LICENSE`, `NOTICE`: 685 files, each blob id checked against the commit |

On the day of the copy the Marketplace's `main` was at `b17b436132d459df8229231b517a460c4450a692`, `aiup-core` 3.34.0. The older version was taken on purpose, because it has already been used in another project. The newer one adds, among others, skills for open questions, architecture decisions and release notes, and a much larger linter.

## License

Apache License 2.0 (`LICENSE`) with the attribution in `NOTICE` (Copyright 2025-2026 Simon Martinelli, Martinelli LLC, and the AI Unified Process contributors). Both files stay with the copy.

## Moving to another commit

The Operator decides that. With a clone of the Marketplace that has the commit, from the root of this repository:

```sh
git rm -r -q vendor/aiup-marketplace/aiup-core vendor/aiup-marketplace/docs vendor/aiup-marketplace/LICENSE vendor/aiup-marketplace/NOTICE
git -C <clone> -c core.autocrlf=false -c core.eol=lf archive <commit> aiup-core docs/workflow.md LICENSE NOTICE | tar -x -C vendor/aiup-marketplace
git add vendor/aiup-marketplace
```

Then update the table above.
