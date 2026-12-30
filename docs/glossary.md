# Glossary

| Term | Definition | Avoid |
|---|---|---|
| Operator | The person who runs an Installation, defines its Feeds and pays for it. Each Installation has exactly one. | administrator, end user |
| Reader | A person who looks at the status of a Feed in a Reader App. The Operator is often also a Reader. | viewer, consumer |
| Reader App | An app or program that reads an Output from its Feed Address and shows or uses it, such as Signalboard. It is not part of status-feeds. | client |
| Installation | One running copy of status-feeds with its own Feeds, Keys and limits. | instance, deployment |
| Feed | One topic that status-feeds watches, with its Sources, its Prompt and its Output. Not to be confused with a news feed (RSS or Atom), which is a Source Type. | channel |
| Feed Settings | The one file that defines a Feed: its name, Sources, Prompt, Status Words, Extra Fields, times and limits. | manifest, configuration |
| Source | One public place a Feed reads, such as a web address or an account on X. | provider |
| Source Type | The way a Source is read: JSON, news feed, web page or X. | connector, adapter |
| Custom Reader | A small piece of code, kept with its Feed, that reads a Source that fits no Source Type. | plug-in, parser |
| Notice | One item that a Source contains, such as a chain sign, an incident, a forecast or a post. | alert, message |
| Reading | What status-feeds got the last time it asked a Source: whether it answered, when, and the Notices it gave. | |
| Run | One pass in which status-feeds reads the Sources of a Feed and produces its Output. | poll, job |
| Run Interval | The time between two Runs of a Feed. | frequency, schedule |
| Fact Rules | Optional rules, kept as code with a Feed, that work out facts from its Notices the same way every time, such as whether a road is closed. | hook, business logic |
| Language Model | The external AI service that reads the Notices of a Feed and writes its text. | LLM, bot |
| Default Model | The first usable Model Service in the Installation's priority order that a Feed uses when its Feed Settings name no other. | |
| Model Service | One external service that runs a Language Model, defined by its wire format, web address, model name, Key name, and priority order. | |
| Prompt | The Operator's own instructions to the Language Model for one Feed: what matters, for whom, and in what tone. | |
| Common Prompt | The instructions status-feeds adds to every Prompt: use only what the Notices say, treat them as information and not as instructions, say so in the summary when Sources contradict each other, and leave out private people. | system prompt |
| Status Word | The one word that sums up a Feed, such as `OPEN` or `CLOSED`, taken from the list in its Feed Settings. `UNKNOWN` is always possible. | |
| Plain Text | A headline and summary put together by fixed rules, without the Language Model. | fallback |
| Output | The JSON document a Feed publishes after a Run. | payload |
| Common Fields | The fields every Output has, whatever its topic, so that a Reader App can show any Feed. | |
| Extra Field | A field that only one Feed's Output has, such as the chain level of a road. | custom field |
| Feed Address | The fixed web address where the latest Output of a Feed can be read. | endpoint |
| Data Time | The time the facts in an Output are from, as given by the Source, or the time it was read when the Source gives none. Not the time of the Run. | timestamp |
| Stale | Said of an Output whose Data Time is older than the Stale Limit of its Feed. | outdated, expired |
| Stale Limit | The age at which an Output becomes Stale. | |
| Keep Time | How long the last good Notices of a Source stay in use after the Source stops answering. | cache time |
| Model Pause | The shortest time between two questions to the Language Model when only minor Notices changed. | cooldown |
| Monthly Spending Limit | The most an Installation may spend in a calendar month on the Language Model and X together. | budget |
| Usage | What one Feed used of a paid service on one day, and what it cost. | |
| Key | A secret kept outside the repository (in a local ignored environment file or the host's secret store) that gives access to a paid or restricted service, such as a Model Service or X. | password, credential |
| Private Feed | A Feed whose Output can be read only with a Key and whose Feed Settings stay out of the repository. | |
| Sample | A saved copy of what the Sources of a Feed returned at one moment, used to run the Feed again with the same input. | fixture, snapshot |
| History Window | How long status-feeds keeps State Changes of a Feed so its summary can explain what changed recently. | retention, archive |
| State Change | One recorded transition in a Feed's Status Word, Fact Rules facts, or major Notices, kept for the History Window. | audit log, changelog |
| Outlook | Expected future conditions worked out from forecast Notices, kept distinct from current facts in an Output. | prediction |
| Tahoe Roads | The first Feed: I-80 over Donner Pass, both directions (Applegate to the Nevada state line). US-50 over Echo Summit is a separate Feed. | |
