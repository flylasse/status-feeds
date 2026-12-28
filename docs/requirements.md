# Requirements: status-feeds

Requirements catalog for status-feeds, derived from `docs/vision.md`. The roles are the **Operator** and the **Reader**. Domain terms follow `docs/glossary.md`.

**Draft.** Nothing here is approved yet. A requirement with the status Rejected was cut by the Operator; its row stays so that its number is never used again. `docs/decisions.md` says why.

Every number that status-feeds itself chooses is a setting with a default and a range. Only numbers set by an outside party are fixed, and each names its source.

## Functional Requirements

| ID | Title | User Story | Priority | Status |
|---|---|---|---|---|
| FR-001 | Define a Feed in One File | As an Operator, I want to define a Feed completely in one Feed Settings file so that I can add any topic without changing the program. | High | Open |
| FR-002 | Combine Several Sources | As an Operator, I want a Feed to read any number of Sources, of different Source Types, into one Output so that I get one answer instead of many notices. | High | Open |
| FR-003 | Read a JSON Source | As an Operator, I want to name a JSON address and the values I need from it as a Source so that I can use public data services. | High | Open |
| FR-004 | Read a News Feed Source | As an Operator, I want to name an RSS or Atom address as a Source so that I can use sites that publish their news that way. | High | Open |
| FR-005 | Read a Web Page Source | As an Operator, I want to name a web page, and optionally the part of it that matters, as a Source so that I can use sites that offer no data service. | High | Open |
| FR-006 | Read X Accounts | As an Operator, I want to name accounts on X whose recent posts become Notices so that a Feed includes what agencies and local experts post there. | Medium | Open |
| FR-007 | Add a Custom Reader | As an Operator, I want to add a Custom Reader for a Source that fits no Source Type so that no public Source is ruled out by its format. | Medium | Open |
| FR-008 | Own Prompt per Feed | As an Operator, I want to write a Prompt of my own for each Feed so that its text covers what matters for that topic and leaves out the rest. | High | Open |
| FR-009 | Own Status Words per Feed | As an Operator, I want to list the Status Words of a Feed and when each one applies so that a widget can show the topic in one word or color. | High | Open |
| FR-010 | Extra Fields | As an Operator, I want to add Extra Fields to the Output of a Feed so that a Reader App can show details that only that topic has. | Medium | Open |
| FR-011 | Own Run Interval per Feed | As an Operator, I want to set the Run Interval of each Feed (15 minutes by default, 5 minutes to 24 hours) so that a topic that changes by the minute stays current and a slow one costs little. | Medium | Open |
| FR-012 | Refuse Faulty Feed Settings | As an Operator, I want faulty Feed Settings to be refused before they are published, with each mistake named, so that a typing error never breaks a running Feed. | High | Open |
| FR-013 | Try a Feed First | As an Operator, I want to run a Feed on my own computer and see its Output so that I can improve its Prompt before anyone reads it. | High | Open |
| FR-014 | Run a Feed on a Sample | As an Operator, I want to run a Feed on a Sample so that I can check a change against a situation I know, such as a storm day. | Medium | Open |
| FR-015 | Text by the Language Model | As a Reader, I want one headline and one short summary written by the Language Model from the Notices of all Sources so that I understand the situation in a few seconds. | High | Open |
| FR-016 | Facts by Fact Rules | As an Operator, I want to give a Feed Fact Rules that alone decide its Status Word and the facts they cover so that the Language Model can never report a closed road as open. | High | Open |
| FR-017 | Status Word by the Language Model | As an Operator, I want the Language Model to choose the Status Word from my list when a Feed has no Fact Rules so that a simple Feed needs no code. | High | Open |
| FR-018 | Say Who Decided | As a Reader, I want the Output to say whether its Status Word came from Fact Rules or from the Language Model, and who wrote its text, so that I know how far to trust it. | High | Open |
| FR-019 | Publish Without the Language Model | As a Reader, I want a Feed to publish Plain Text, and the Status Word its Fact Rules give or else `UNKNOWN`, when no configured Model Service has a Key, every Model Service in priority order fails, or a limit is reached so that I still get what is known. | High | Open |
| FR-020 | No Text for Old Facts | As a Reader, I want text that was written before the facts of a Feed changed to be replaced at once so that the summary never contradicts the Status Word. | High | Open |
| FR-021 | Show Disagreement | As a Reader, I want the Output to say so when its Sources contradict each other so that I can check for myself. | Low | Rejected |
| FR-022 | Read a Feed by Web Address | As a Reader, I want the latest Output of a Feed at a fixed Feed Address, readable by any Reader App without signing in, so that I can see it wherever I like. | High | Open |
| FR-023 | Same Common Fields Everywhere | As a Reader, I want every Output to have the same Common Fields (name, Status Word, headline, summary, who decided and wrote them, Data Time, age, Stale mark, Sources, and optional recent State Changes and Outlook) so that one widget design can show any Feed. | High | Open |
| FR-024 | Show the Age of the Data | As a Reader, I want the age of an Output and its Stale mark to be worked out at the moment I read it, against a Stale Limit the Operator sets per Feed (4 Run Intervals by default, 5 minutes to 7 days), so that a Feed that stopped working never looks fresh. | High | Open |
| FR-025 | Show Which Sources Worked | As a Reader, I want the Output to list each Source with whether it answered and how old its Notices are so that I can see what the status is missing. | Medium | Open |
| FR-026 | Point to the Official Source | As a Reader, I want the Output to carry the address of the page the Operator names as official for the topic so that I can check before I rely on it. | Low | Rejected |
| FR-027 | Bridge a Short Outage | As a Reader, I want the last good Notices of a Source that stops answering to stay in use, with their old time, for the Keep Time (60 minutes by default, 0 to 24 hours) so that one missed answer does not change the status. | Medium | Open |
| FR-028 | Contain a Failure | As an Operator, I want a failing Source or Feed to leave all other Sources and Feeds working so that one broken site does not stop the rest. | High | Open |
| FR-029 | Ask Only When Something Changed | As an Operator, I want the Language Model to be asked only when the Notices of a Feed changed, at once for changed facts and otherwise after the Model Pause (15 minutes by default, 5 minutes to 24 hours), so that quiet days cost almost nothing. | High | Open |
| FR-030 | Daily Limit on the Language Model | As an Operator, I want a daily limit per Feed on questions to the Language Model (20 by default, 0 to 500) so that a mistake in one Feed cannot use up the month's money. | High | Open |
| FR-031 | Daily Limit on Paid Posts | As an Operator, I want a daily limit on the posts an Installation reads from X (25 by default, 0 to 1,000) so that a talkative account cannot run up a bill. | Medium | Open |
| FR-032 | Monthly Spending Limit | As an Operator, I want all paid use to stop for the rest of the month when the Monthly Spending Limit is reached (5 US dollars by default, 0 to 100) so that I know the most an Installation can cost me. | High | Open |
| FR-033 | Show Spending | As an Operator, I want to see what each Feed has spent this month so that I can shorten a Prompt, slow a Feed or choose another Language Model. | Low | Rejected |
| FR-034 | List the Feeds | As a Reader, I want a list of the Feeds an Installation publishes, with their Feed Addresses, so that I can find what I can show. | Low | Rejected |
| FR-035 | Private Feeds | As an Operator, I want Private Feeds so that I can watch a topic that is nobody else's business. | Low | Deferred |
| FR-036 | Tahoe Roads per Direction | As a Reader, I want Tahoe Roads to focus on I-80 over Donner Pass (Applegate to the Nevada state line) for each direction, showing whether the road is open, under chain control, held or closed, and between which places, so that one small widget carries past, current, and expected conditions without crowding two passes together, while US-50 over Echo Summit uses a separate Feed. | High | Open |
| FR-037 | Tahoe Roads Facts From Caltrans' Signs | As a Reader, I want the chain levels, holds, closures, and each sign's last change time for Tahoe Roads to come from Caltrans' chain control sign data through Fact Rules so that they are the official ones and show when current controls began or lifted. | High | Open |
| FR-038 | Tahoe Roads Closure Without a Sign | As a Reader, I want Tahoe Roads to show the Status Word `CHECK` for a direction when Caltrans' road page, Caltrans' active lane closure data, or the highway patrol's incident log reports a full closure or traffic hold that no sign shows so that a gap in the sign data never reads as an open road. | High | Open |
| FR-039 | Tahoe Roads Sources | As a Reader, I want the Tahoe Roads summary to combine direct official Sources first (Caltrans District 3 chain control signs, overhead road signs, planned and active closures, and road page; California Highway Patrol's live incident log filtered to the mountain corridor covering Truckee, Gold Run, and Auburn; National Weather Service Sacramento and Reno active warnings, multi-day summit and Truckee forecasts, quantitative snowfall, snow-level, and wind-gust gridpoints, and Area Forecast Discussions; and California Department of Water Resources snow gauges at Central Sierra Snow Lab and Blue Canyon), plus optional X accounts (`TahoeWeather`, `CaltransDist3`, `CHP_Truckee`, `CHPAuburn`, `PlacerSheriff`, `OpenSnow`) when an X Key is present, so that I see crashes, delays, recent snow, and coming storms in the same summary. | High | Open |
| FR-040 | Low-Cost Language Model by Default | As an Operator, I want every Feed to use the Installation's configured priority order of Model Services, starting with a small low-cost Default Model, unless its Feed Settings prefer another so that I pay more only where better text is worth it. | High | Open |
| FR-041 | Keep Recent State Changes | As a Reader, I want each Feed to record State Changes over a History Window (48 hours by default, 0 to 168 hours) so that the Output and summary can say what changed in the last 1 to 2 days. | High | Open |
| FR-042 | Separate Current Facts From Outlook | As a Reader, I want expected future conditions to be worked out as an Outlook separate from current facts so that a forecast of chains or closures never reads as a current state. | High | Open |
| FR-043 | Group X Accounts per Source | As an Operator, I want one X Source to read a list of X accounts on its own check interval (30 minutes by default, 5 minutes to 24 hours) so that following several accounts stays within the daily post limit. | Medium | Open |
| FR-044 | Configurable Model Service Priority Order | As an Operator, I want to list one or more Model Services in a configurable priority order for an Installation (with an optional override per Feed) so that status-feeds tries the next Model Service automatically when a Key is missing, credits run out, or a service fails. | High | Open |
| FR-045 | Private Keys Outside the Public Repository | As an Operator, I want Installation and Feed Settings in the public repository to reference my personal Keys only by name while their values live in a local ignored environment file or the host's secret store so that my private accounts stay safe in a public repository. | High | Open |

## Non-Functional Requirements

| ID | Title | Requirement | Category | Priority | Status |
|---|---|---|---|---|---|
| NFR-001 | New Topic Without Program Changes | Adding a Feed that uses only the offered Source Types changes 0 files outside that Feed's own folder, shown by at least 2 Feeds on unrelated topics. | Maintainability | High | Open |
| NFR-002 | Runs on Time | At least 95% of Runs in any 7 days start within 2 minutes of the time their Run Interval sets. | Performance | Medium | Open |
| NFR-003 | Reading Time | At least 95% of reads of a Feed Address are answered within 1 second. | Performance | Medium | Open |
| NFR-004 | Never Falsely Fresh | In 100% of tested cases, an Output older than its Stale Limit is marked Stale, also when Runs have stopped altogether. | Availability | High | Open |
| NFR-005 | Facts Untouched by the Language Model | In 100% of tests with a wrong, empty or hostile answer from the Language Model, the Status Word and the facts of a Feed with Fact Rules stay as the Fact Rules gave them. | Security | High | Open |
| NFR-006 | Notices Are Not Instructions | In tests with instructions hidden in Notices, 0 of them make status-feeds contact an address outside the Feed Settings or publish a Key. | Security | High | Open |
| NFR-007 | Keys Stay Secret | 0 Keys appear in the repository, an Output, an error text or a log. | Security | High | Open |
| NFR-008 | Works Without Keys | An Installation with 0 Keys publishes every Feed that has a Source needing none. | Availability | High | Open |
| NFR-009 | Spending Stops in Time | Spending passes the Monthly Spending Limit by at most the cost of 1 question to the Language Model and 1 request to X. | Security | High | Open |
| NFR-010 | Light on the Sources | A Source is asked at most once per Run, and a request that gets no answer ends after 15 seconds by default (5 to 60 seconds). | Performance | Medium | Open |
| NFR-011 | Short Text | A headline has at most 60 characters and a summary at most 280 by default; each Feed can set 20 to 120 and 80 to 1,000. | Usability | Medium | Open |
| NFR-012 | Cost of One Feed | With a small low-cost Model Service (such as Claude Haiku 5.5, Gemini 3.5 Flash-Lite, or Lumo Lite), a Feed the size of Tahoe Roads that uses its whole default daily limit every day costs at most 0.50 US dollars a month (or 0 US dollars of extra spend when covered by included monthly plan credits). | Performance | Medium | Open |

## Constraints

| ID | Title | Constraint | Category | Source | Priority | Status |
|---|---|---|---|---|---|---|
| C-001 | Always On | Runs and reads work while the Operator's computer and phone are off. | Technical | | High | Open |
| C-002 | Public Repository | The repository is public and holds no Keys, no personal data and no Feed Settings of a Private Feed, also not in Samples. | Business | | High | Open |
| C-003 | One Operator per Installation | Each Installation has one Operator, who uses their own hosting account and Keys. | Business | | High | Open |
| C-004 | Independent of Reader Apps | The Output is plain JSON that Signalboard can read as it is today, and status-feeds holds no code or setting for a particular Reader App. | Technical | | High | Open |
| C-005 | X Only Through Its Paid Interface | Posts on X are read only through X's own interface, which charges for each post returned. | Business | X API pricing | High | Open |
| C-006 | Open Sources Only | A Source is read only where its site allows automated reading and without a person's sign-in. | Operational | | High | Open |
| C-007 | Specification First | status-feeds is developed with the AI Unified Process, and code follows only from an approved specification. | Business | | High | Open |
| C-008 | AIUP Copy Unchanged | The copy of the AI Unified Process Marketplace in `vendor/` stays unchanged and keeps its license and attribution files. | Regulatory | Apache License 2.0, section 4 | High | Open |
| C-009 | Language Model Wire Formats | The first release supports two wire formats: OpenAI-compatible chat completions (covering OpenAI, Proton Lumo, Google Gemini, and other compatible services) and Anthropic's API format, in an Operator-configured priority order. | Technical | | High | Open |
