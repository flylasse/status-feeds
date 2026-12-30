# Entity Model

**Draft**, not approved yet. It follows `requirements.md` and `glossary.md`.

The first five entities are what the Operator writes. The others are what status-feeds keeps: the latest Reading and Output, plus a bounded rolling log of State Changes for each Feed's History Window (no full archive of past Outputs or raw Readings).

## Entity Relationship Diagram

```mermaid
erDiagram
    INSTALLATION ||--o{ FEED : "publishes"
    INSTALLATION ||--o{ MODEL_SERVICE : "configures"
    FEED ||--|{ SOURCE : "reads"
    FEED ||--|{ STATUS_WORD : "may show"
    FEED ||--o{ EXTRA_FIELD : "adds"
    FEED ||--o{ STATE_CHANGE : "records"
    SOURCE ||--o| READING : "last gave"
    READING ||--o{ NOTICE : "contains"
    FEED ||--o| OUTPUT : "last published"
    STATUS_WORD ||--o{ OUTPUT : "sums up"
    OUTPUT ||--o{ EXTRA_FIELD_VALUE : "carries"
    EXTRA_FIELD ||--o{ EXTRA_FIELD_VALUE : "is filled by"
    FEED ||--o{ USAGE : "causes"
```

### INSTALLATION

One running copy of status-feeds with the limits that hold for all its Feeds.

| Attribute | Description | Data Type | Length/Precision | Validation Rules |
|---|---|---|---|---|
| id | Unique identifier | Long | 19 | Primary Key, Sequence |
| monthly_spending_limit | Most that may be spent in a calendar month, in US dollars, 5 by default | Decimal | 10,2 | Not Null, Min: 0, Max: 100 |
| daily_post_limit | Most posts read from X in a day, 25 by default | Integer | 10 | Not Null, Min: 0, Max: 1000 |

### FEED

One topic that status-feeds watches, as its Feed Settings define it.

| Attribute | Description | Data Type | Length/Precision | Validation Rules |
|---|---|---|---|---|
| id | Unique identifier | Long | 19 | Primary Key, Sequence |
| installation_id | Installation that publishes the Feed | Long | 19 | Not Null, Foreign Key (INSTALLATION.id) |
| name | Short name, also the last part of the Feed Address | String | 50 | Not Null, Unique |
| title | Name for people | String | 100 | Not Null |
| prompt | The Prompt | String | 10000 | Not Null |
| has_fact_rules | Whether Fact Rules decide the Status Word | Boolean | 1 | Not Null |
| preferred_model_service | Optional Model Service name tried before the Installation priority order | String | 50 | Optional |
| run_interval_minutes | Run Interval, 15 by default | Integer | 10 | Not Null, Min: 5, Max: 1440 |
| stale_limit_minutes | Stale Limit, 4 Run Intervals by default | Integer | 10 | Not Null, Min: 5, Max: 10080 |
| model_pause_minutes | Model Pause, 15 by default | Integer | 10 | Not Null, Min: 5, Max: 1440 |
| daily_question_limit | Most questions to the Language Model in a day, 20 by default | Integer | 10 | Not Null, Min: 0, Max: 500 |
| headline_length | Most characters in the headline, 60 by default | Integer | 10 | Not Null, Min: 20, Max: 120 |
| summary_length | Most characters in the summary, 280 by default | Integer | 10 | Not Null, Min: 80, Max: 1000 |
| history_window_hours | History Window, 48 by default | Integer | 10 | Not Null, Min: 0, Max: 168 |

#### Constraints

- The Run Interval is a multiple of 5 minutes.
- The Stale Limit is at least as long as the Run Interval.
- When set, preferred_model_service matches a MODEL_SERVICE name of the Installation.

### SOURCE

One public place a Feed reads.

| Attribute | Description | Data Type | Length/Precision | Validation Rules |
|---|---|---|---|---|
| id | Unique identifier | Long | 19 | Primary Key, Sequence |
| feed_id | Feed that reads the Source | Long | 19 | Not Null, Foreign Key (FEED.id) |
| name | Name shown in the Output | String | 50 | Not Null |
| source_type | How the Source is read | String | 20 | Not Null, Values: JSON, News Feed, Web Page, X, Custom |
| address | Web address, or comma-separated account names on X | String | 500 | Not Null |
| selection | Which part of the answer to keep | String | 1000 | Optional |
| keep_time_minutes | Keep Time, 60 by default | Integer | 10 | Not Null, Min: 0, Max: 1440 |
| answer_wait_seconds | How long to wait for an answer, 15 by default | Integer | 10 | Not Null, Min: 5, Max: 60 |
| check_interval_minutes | Own check interval when slower than the Feed's Run Interval | Integer | 10 | Optional |

#### Constraints

- The name is unique within the Feed.
- When set, check_interval_minutes is between 5 and 1440.

### STATUS_WORD

One word that may sum up a Feed.

| Attribute | Description | Data Type | Length/Precision | Validation Rules |
|---|---|---|---|---|
| id | Unique identifier | Long | 19 | Primary Key, Sequence |
| feed_id | Feed the word belongs to | Long | 19 | Not Null, Foreign Key (FEED.id) |
| word | The word, in capitals | String | 20 | Not Null |
| applies_when | When the word applies, in the Operator's words | String | 300 | Not Null |

#### Constraints

- The word is unique within the Feed.
- Every Feed has the word UNKNOWN.

### EXTRA_FIELD

A field that only one Feed's Output has.

| Attribute | Description | Data Type | Length/Precision | Validation Rules |
|---|---|---|---|---|
| id | Unique identifier | Long | 19 | Primary Key, Sequence |
| feed_id | Feed the field belongs to | Long | 19 | Not Null, Foreign Key (FEED.id) |
| name | Name of the field in the Output | String | 50 | Not Null |
| filled_by | Who fills the field | String | 20 | Not Null, Values: Fact Rules, Language Model |
| instruction | What the Language Model is asked to write in it | String | 500 | Optional |

#### Constraints

- The name is unique within the Feed and is not the name of a Common Field.
- A field the Language Model fills has an instruction.

### READING

What status-feeds got the last time it asked a Source.

| Attribute | Description | Data Type | Length/Precision | Validation Rules |
|---|---|---|---|---|
| id | Unique identifier | Long | 19 | Primary Key, Sequence |
| source_id | Source that was asked | Long | 19 | Not Null, Foreign Key (SOURCE.id) |
| answered | Whether the last request got a usable answer | Boolean | 1 | Not Null |
| problem | Why it did not, without any Key | String | 300 | Optional |
| asked_at | When the Source was last asked | DateTime | - | Not Null |
| good_at | When the Source last gave the Notices kept here | DateTime | - | Optional |
| data_time | Data Time of those Notices | DateTime | - | Optional |

### NOTICE

One item from the last good answer of a Source.

| Attribute | Description | Data Type | Length/Precision | Validation Rules |
|---|---|---|---|---|
| id | Unique identifier | Long | 19 | Primary Key, Sequence |
| reading_id | Reading that contains the Notice | Long | 19 | Not Null, Foreign Key (READING.id) |
| content | What the Notice says | String | 2000 | Not Null |
| noticed_at | Time the Source gives for the Notice | DateTime | - | Optional |

### OUTPUT

What a Feed published after its last Run.

| Attribute | Description | Data Type | Length/Precision | Validation Rules |
|---|---|---|---|---|
| id | Unique identifier | Long | 19 | Primary Key, Sequence |
| feed_id | Feed that published it | Long | 19 | Not Null, Foreign Key (FEED.id) |
| status_word_id | Status Word shown | Long | 19 | Not Null, Foreign Key (STATUS_WORD.id) |
| status_decided_by | Who decided the Status Word | String | 20 | Not Null, Values: Fact Rules, Language Model, Nobody |
| headline | The headline | String | 120 | Not Null |
| summary | The summary | String | 1000 | Not Null |
| text_written_by | Who wrote headline and summary | String | 20 | Not Null, Values: Language Model, Plain Text |
| text_model | Model Service and model name that wrote the text, empty for Plain Text | String | 100 | Optional |
| data_time | Data Time of the facts | DateTime | - | Optional |
| run_at | When the Run took place | DateTime | - | Not Null |

#### Constraints

- An Output whose Status Word nobody decided shows UNKNOWN.
- The age and the Stale mark are not kept. They are worked out each time the Output is read.

### EXTRA_FIELD_VALUE

The value of one Extra Field in an Output.

| Attribute | Description | Data Type | Length/Precision | Validation Rules |
|---|---|---|---|---|
| output_id | Output that carries the value | Long | 19 | Primary Key, Foreign Key (OUTPUT.id) |
| extra_field_id | Extra Field the value is for | Long | 19 | Primary Key, Foreign Key (EXTRA_FIELD.id) |
| content | The value | String | 2000 | Optional |

### USAGE

What one Feed used of a paid service on one day.

| Attribute | Description | Data Type | Length/Precision | Validation Rules |
|---|---|---|---|---|
| id | Unique identifier | Long | 19 | Primary Key, Sequence |
| feed_id | Feed that caused the Usage | Long | 19 | Not Null, Foreign Key (FEED.id) |
| used_on | The day | Date | - | Not Null |
| service | The paid service | String | 20 | Not Null, Values: Language Model, X |
| units | Questions asked, or posts read | Integer | 10 | Not Null, Min: 0, Max: 100000 |
| cost | What they cost, in US dollars | Decimal | 10,4 | Not Null, Min: 0, Max: 1000 |

#### Constraints

- There is one row per Feed, day and service.

### STATE_CHANGE

One recorded transition in a Feed's Status Word, Fact Rules facts, or major Notices within its History Window.

| Attribute | Description | Data Type | Length/Precision | Validation Rules |
|---|---|---|---|---|
| id | Unique identifier | Long | 19 | Primary Key, Sequence |
| feed_id | Feed that recorded the change | Long | 19 | Not Null, Foreign Key (FEED.id) |
| occurred_at | When the change was observed or reported | DateTime | - | Not Null |
| category | Kind of change | String | 30 | Not Null, Values: Status, Fact, Warning, Source |
| summary | Short description of what changed | String | 300 | Not Null |
| source_name | Name of the Source that reported it | String | 50 | Optional |

#### Constraints

- Entries older than the Feed's History Window are removed.

### MODEL_SERVICE

One external service that runs a Language Model, listed in priority order for an Installation without storing secret Key values.

| Attribute | Description | Data Type | Length/Precision | Validation Rules |
|---|---|---|---|---|
| id | Unique identifier | Long | 19 | Primary Key, Sequence |
| installation_id | Installation that owns the service | Long | 19 | Not Null, Foreign Key (INSTALLATION.id) |
| name | Short name, such as lumo, gemini, openai, or claude | String | 50 | Not Null |
| wire_format | Wire format spoken by the service | String | 30 | Not Null, Values: OpenAI-Compatible, Anthropic |
| base_address | Base web address of the service | String | 500 | Not Null |
| model_name | Model name sent to the service | String | 100 | Not Null |
| key_name | Environment or secret-store variable name holding the Key, never the value | String | 100 | Not Null |
| priority | Order in which the service is tried, lower first | Integer | 10 | Not Null, Min: 1, Max: 100 |
| schema_mode | How structured JSON is requested | String | 20 | Not Null, Values: JsonSchema, JsonObject, Prompt |
| billing_mode | Whether calls draw from included monthly plan credits or metered spend | String | 20 | Not Null, Values: IncludedCredits, Metered |
| input_price_per_million | Optional input rate in US dollars per million units | Decimal | 10,4 | Optional |
| output_price_per_million | Optional output rate in US dollars per million units | Decimal | 10,4 | Optional |

#### Constraints

- The name is unique within the Installation.
- The priority is unique within the Installation.
- A Metered service specifies both input_price_per_million and output_price_per_million.
