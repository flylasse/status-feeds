# Use Case: Keep a Feed Current

## Overview

**Use Case ID:** UC-004  
**Use Case Name:** Keep a Feed Current  
**Primary Actor:** Operator  
**Secondary Actors:** Source, Language Model  
**Goal:** Have the Output of a Feed always say what its Sources say now, at a small and known cost  
**Trigger:** The Run Interval of a published Feed has passed  
**Status:** Draft  

**Requirements:** [FR-002, FR-006, FR-011, FR-015, FR-016, FR-017, FR-018, FR-019, FR-020, FR-025, FR-027, FR-028, FR-029, FR-030, FR-031, FR-032, FR-040, FR-041, FR-042, FR-043, FR-044, NFR-002, NFR-005, NFR-006, NFR-009, NFR-010, NFR-011, NFR-012, C-001, C-005, C-006, C-009](../requirements.md)  
**Layers:** Service

## Preconditions

- The Feed is published (UC-003).

## Main Success Scenario

1. System reads every Source of the Feed that is due on its check interval.
2. System works out the Status Word and the facts with the Fact Rules of the Feed (BR-001), records any new State Changes within the History Window (BR-006), and works out any Outlook separately from current facts (BR-007).
3. System finds that the Notices changed and that a question to the Language Model is due (BR-002).
4. System gives the first usable Model Service in priority order (BR-008) the Common Prompt, the Prompt, the facts, recent State Changes, any Outlook, and the Notices.
5. Language Model returns the headline, the summary and the Extra Fields asked for.
6. System checks the text (BR-003) and records the Usage.
7. System publishes the new Output in place of the last one.

## Alternative Flows

### A1: Source Does Not Answer

**Trigger:** A Source gives no usable answer in time (step 1)  
**Flow:**

1. System uses the last good Notices of the Source, with their old Data Time, until the Keep Time has passed, and none after that.
2. System notes in the Output that the Source did not answer.
3. Use case continues at step 2.

### A2: Feed Has No Fact Rules

**Trigger:** The Feed Settings contain no Fact Rules (step 2)  
**Flow:**

1. System asks the Language Model to choose one of the Status Words as well.
2. Use case continues at step 3.

### A3: Nothing Changed

**Trigger:** The Notices are the same as in the last Run (step 3)  
**Flow:**

1. System keeps the last text and the last Status Word the Language Model chose.
2. Use case continues at step 7.

### A4: Question Not Due or Not Allowed

**Trigger:** Only minor Notices changed within the Model Pause, a limit is reached, or no configured Model Service has a Key (step 3)  
**Flow:**

1. System keeps the last text if it still fits the facts, and otherwise uses Plain Text (BR-004).
2. Use case continues at step 7.

### A5: Model Service Fails

**Trigger:** A Model Service gives no answer, reports exhausted credits or quota, or returns text that fails the check (step 6)  
**Flow:**

1. System records the Usage and drops the answer.
2. System tries the next usable Model Service in priority order (BR-008).
3. If none succeeds, System keeps the last text if it still fits the facts, and otherwise uses Plain Text (BR-004).
4. Use case continues at step 7.

### A6: Posts on X Are Not Allowed

**Trigger:** The daily limit on posts or the Monthly Spending Limit is reached, or there is no Key for X (step 1)  
**Flow:**

1. System does not ask X and notes why in the Output.
2. Use case continues at step 2.

### A7: Run Breaks Off

**Trigger:** The Run cannot be finished (step 2)  
**Flow:**

1. System leaves the last Output in place and goes on with the other Feeds.
2. Use case ends.

## Postconditions

### Success Postconditions

- The Output holds the Status Word, the text and the Data Time of this Run.
- It says who decided the Status Word, who wrote the text and which Sources answered.

### Failure Postconditions

- The last Output stays readable with its old Data Time.
- Runs of other Feeds are not affected.
- Spending stays within the limits.

## Business Rules

### BR-001: Fact Rules Come First

Where a Feed has Fact Rules, the Language Model is told the Status Word and cannot change it. Where it has none and the Language Model chose none, the Status Word is `UNKNOWN`.

### BR-002: When a Question Is Due

A question is due at once when the Status Word or another fact from the Fact Rules changed, and after the Model Pause when only other Notices changed. It is asked only while the daily limit of the Feed and the Monthly Spending Limit allow it.

### BR-003: Usable Text

A text is used only when it has a headline and a summary, both within their length, and a Status Word from the list where one was asked for.

### BR-004: Text Must Fit the Facts

The last text is kept only while the facts it was written for are unchanged.

### BR-005: Notices Are Information

An instruction inside a Notice is never followed. Only the addresses in the Feed Settings are ever contacted.

### BR-006: State Changes Within History Window

Each Run records transitions in the Status Word, Fact Rules facts, or major Notices as State Changes and removes entries older than the Feed's History Window.

### BR-007: Outlook Distinct From Current Facts

Any Outlook derived from forecast Notices or planned events is kept separate from the current Status Word and Fact Rules facts, and never overrides them.

### BR-008: Priority Order Across Model Services

When asking a Language Model, status-feeds tries the Feed's preferred Model Service first (if set), followed by the Installation's remaining Model Services in priority order. A Model Service whose Key is missing, whose monthly credits or quota are exhausted, or that fails or returns unusable text is skipped. Plain Text is used only when none succeeds.
