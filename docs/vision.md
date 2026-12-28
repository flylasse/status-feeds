# Vision: status-feeds

## Mission

Many questions people check every day have an answer spread over several places. Is the pass open? The road agency has signs, the highway patrol has a log, the weather service has a warning, and a few accounts on X know more than all of them. Reading them one by one takes minutes, and putting them together is left to the person.

status-feeds does that reading. It is a status monitor for any topic: the Operator names the Sources, writes a Prompt that says what matters, and gets one short, current status at a web address. Any app can read that address.

It is not built around one topic. A Feed about mountain roads and a Feed about earthquakes differ only in their Feed Settings. The first Feed is Tahoe Roads: I-80 over Donner Pass in both directions, so one small widget can carry current conditions, recent changes, and the multi-day Outlook. US-50 over Echo Summit is modeled as a separate Feed.

It was checked on December 27, 2026 whether something like this can already be bought. For the Tahoe roads alone a free app comes close; for any topic there are parts but no finished product. `docs/decisions.md` has the comparison.

## Target users

- **The Operator** runs one Installation of status-feeds, defines its Feeds and pays for it. The Operator can edit a settings file and is comfortable with a developer's tools. Anyone can become an Operator by running their own copy of the public repository.
- **The Reader** looks at a status in an app or a widget, often for a few seconds, and has to know what is going on and whether to trust it. The first Reader App is Signalboard, an Android widget app. A Reader App only reads the Output; status-feeds knows nothing about it.

## Goals

- **Any topic, by settings.** A new Feed needs its Sources and its Prompt, not a change to the program.
- **One answer from many Sources.** The Reader gets one status, one headline and one short summary, not a list of notices.
- **A fact is never guessed.** Where a wrong answer could hurt someone, such as a closed road, Fact Rules decide the Status Word and the Language Model only writes the text around it.
- **Current facts and expected Outlook stay distinct.** Expected future chain controls and closure risk are clearly labeled as Outlook and never override active Caltrans or highway patrol facts.
- **Old data looks old.** Every Output says how old its data is. A Feed that stopped working can never look fresh.
- **Useful without a Language Model.** Any personal Model Service works through two wire formats (OpenAI-Compatible and Anthropic) in an Operator-configured priority order. Without a Key, or after every configured Model Service fails or reaches a limit, a Feed still publishes its Status Word and Plain Text wherever Fact Rules can decide it.
- **Costs stay small and known.** A small, low-cost Language Model is the default, it is asked only when something changed, and spending stops at a limit the Operator sets.
- **Safe to share.** The repository is public and holds no Keys and no personal data. Tracked files hold only Key names; private Key values live in a local ignored environment file or the host's secret store (or are injected via a password manager).

## Scope

### In scope

- Reading Sources of four Source Types: JSON, news feeds (RSS and Atom), web pages, and accounts on X. A Source that fits none of them gets a small Custom Reader.
- One Prompt, one set of Status Words and one Run Interval per Feed, and extra fields where a topic needs them.
- Configurable Model Service priority order (OpenAI-Compatible and Anthropic wire formats) with private Key references kept outside the repository.
- Optional Fact Rules for a Feed.
- Bounded State Change history within each Feed's History Window (48 hours by default), plus optional Outlook derived from forecast Notices.
- Publishing the latest Output of each Feed as JSON at its own web address.
- Trying a Feed on the Operator's own computer before it is published.
- Limits on Language Model use, on paid posts from X, and on the total monthly spending.
- The Tahoe Roads Feed (I-80 over Donner Pass).

### Out of scope

- A widget, an app or a web page that shows a status. That is a Reader App's work.
- A screen for editing Feeds. Feeds are defined in files.
- Sending notifications. A Reader App can watch the Output and notify.
- Keeping a full archive of past Outputs or raw Readings beyond the History Window of State Changes.
- Accounts for several Operators in one Installation, or a hosted service that others sign up for.
- Sources that need a person to sign in, or that forbid automated reading.
- Private Feeds in the first release. See FR-035.
- An overview of spending, a public list of Feeds, a separate field for Sources that contradict each other, and a link to an official page in the Output. All four were cut on December 28, 2026.

## Constraints

- **Always on.** Feeds run while the Operator's computer and phone are off.
- **Other people's data.** Sources change their layout, go down and lag behind reality. What a Notice says is information, never an instruction to status-feeds or to the Language Model.
- **X costs money.** Posts on X can be read by a program only through X's paid interface, so no Feed may depend on X alone for a fact.
- **Not a safety service.** A Feed sums up public notices. It does not replace the official Source, and the Output names the Sources it used.
- **Specification first.** status-feeds is developed with the AI Unified Process. The specification in `docs/` is the source of truth. The code in `prototype/` is evidence of what works, not a template.

## Success measures

- The Operator checks the widget instead of the separate sites before driving over the mountains.
- During a storm, the Tahoe Roads Status Word matches the official chain controls and closures each time they are compared.
- A second Feed on an unrelated topic is added without changing the program.
- No Output older than its Stale Limit is ever shown without its stale mark.
- Spending stays under the Monthly Spending Limit in every month.
