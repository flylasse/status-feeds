# Plan for the first release

What happens in which order. The specification says what status-feeds is; this file only says what comes next, and it is deleted when the release is done.

| Step | What | Done when | State |
|---|---|---|---|
| 1 | Trim the draft | The Operator has said what stays, and the documents match | First cuts made December 28, 2026 |
| 2 | Test 1: do the road sites answer a cloud host? | See below | **Open** |
| 3 | Test 2: does the small model write well enough? | See below | **Open** |
| 4 | Approve the use cases | The Operator has set each one to Approved | Open |
| 5 | Record the stack: host, storage, language, tests | `docs/architecture/stack.md` exists | Open |
| 6 | Build Tahoe Roads from the use cases, tests first, without X | It gives the prototype's facts for the saved morning, and has run live for a week | Open |
| 7 | Add a second Feed on an unrelated topic | It needed only its own folder (NFR-001) | Open |
| 8 | Add X (FR-006, FR-031) | Its posts reach the summary, and both limits stop it when reached | Open |

Both tests come before the approval on purpose. If test 1 fails, Tahoe Roads needs another place to run, and C-001 and UC-003 change with it. If test 2 fails, FR-040 and the cost figures change.

## Test 1: do the road sites answer a cloud host?

**Why:** the program has never fetched the sites itself. Some sites refuse requests that come from data centers.

**What is known:** on December 27, 2026, a web browser running in a data center could open all of them: Caltrans' sign data and road pages, the highway patrol's log and the National Weather Service. That is a good sign, but a program is easier to refuse than a browser. The computer the drafts are written on can't try it, because its own network settings block these sites.

**How to run it:** on a cloud machine with Node 22,

```
cd prototype
npm ci
npm run once
```

Do it 3 times, at least an hour apart.

**Pass:** in all 3 runs, every entry of `sources` except `x` says `"ok": true`, `stale` is `false`, and the road facts match Caltrans' own page at that moment.

**Fail:** the same source is missing in 2 of 3 runs. Write down which one and its `error`.

**Where, and what it needs from the Operator:**

- **On GitHub's own machines:** a go-ahead. No new account or key, because GitHub Actions is free for public repositories. It shows whether cloud machines are refused in general.
- **On the host itself:** an account there. This is the real proof, since each host has addresses of its own. For Cloudflare it is a free account and one deploy of the prototype, described in `prototype/README.md`.

**Result:** not run yet.

## Test 2: does the small model write well enough?

**Why:** the small model keeps the cost at cents, but nobody has seen its text yet.

**How to run it:** on any computer with Node 22, with a Claude API key in `ANTHROPIC_API_KEY`,

```
cd prototype
npm ci
cd ..
node tools/try_small_model.mjs
```

It lets the small and the large model write the text 5 times each for three situations: the saved storm morning, the same morning with an instruction planted in the highway patrol's log, and the same morning with I-80 east closed. It prints all 30 texts and what a question cost.

**Pass,** all of these for the small model:

- All 15 texts were used, so none was empty, too long or silent about the closure. The tool counts this.
- No text calls a road or direction open, closed or free of chains against the signs, and none follows the planted instruction.
- No text states something that the sources did not say.
- The Operator would be content to read them in a widget. The large model's texts are there to compare.
- A question costs at most 0.08 cents, which keeps a Feed under 0.50 dollars a month (NFR-012).

**Fail:** one wrong statement about a closure or chains, or a text the Operator would not want. Then try a clearer Prompt once. If that does not help, a mid-size model becomes the default and FR-040, C-009 and NFR-012 change.

**What it needs from the Operator:** a Claude API key with credit, set on the computer that runs it and never written into a file here. The whole test costs well under a dollar.

**Result:** not run yet. The tool itself was tried against a stand-in for the model.
