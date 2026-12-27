# Plan for the first release

What happens in which order. The specification says what status-feeds is; this file only says what comes next, and it is deleted when the release is done.

| Step | What | Done when |
|---|---|---|
| 1 | Trim the draft | The Operator has said what stays, and the documents match |
| 2 | Test whether Caltrans and the highway patrol answer requests from a hosting service | Each Source of Tahoe Roads was read once from the chosen host, and what came back is written down here |
| 3 | Try the Default Model on the saved storm morning | The Operator has compared its summaries with those of a larger model |
| 4 | Approve the use cases | The Operator has set each one to Approved |
| 5 | Record the stack: host, storage, language, tests | `docs/architecture/stack.md` exists |
| 6 | Build Tahoe Roads from the use cases, tests first | It gives the prototype's facts for the saved morning, and has run live for a week |
| 7 | Add the second Feed, on an unrelated topic | It needed only its own folder (NFR-001) |

**Step 2 comes before the approval on purpose.** If a Source refuses requests from a hosting service, Tahoe Roads needs another place to run, and C-001 and UC-003 change with it. The test needs a hosting account, which the Operator opens. The free ones are enough for it.

**Step 3 needs a Key** for the Language Model and costs a few cents.
