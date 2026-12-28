# Use Case: Define a Feed

## Overview

**Use Case ID:** UC-001  
**Use Case Name:** Define a Feed  
**Primary Actor:** Operator  
**Goal:** Describe a new topic in one Feed Settings file that status-feeds accepts  
**Trigger:** Operator wants to follow a topic whose Sources are known  
**Status:** Draft  

**Requirements:** [FR-001, FR-002, FR-003, FR-004, FR-005, FR-006, FR-007, FR-008, FR-009, FR-010, FR-011, FR-012, FR-040, FR-041, FR-043, FR-044, FR-045, NFR-001, NFR-007, C-002, C-005, C-006](../requirements.md)

## Preconditions

- The Operator has a copy of status-feeds on their own computer.

## Main Success Scenario

1. Operator creates the Feed Settings with a name and a title.
2. Operator names each Source with its Source Type, its address or X account list, the part of it that matters, and any slower check interval.
3. Operator writes the Prompt.
4. Operator lists the Status Words and when each one applies.
5. Operator adds Extra Fields, times, the History Window, any preferred Model Service name, and limits where the defaults do not fit.
6. Operator asks status-feeds to check the Feed Settings.
7. System checks the Feed Settings (BR-001, BR-002) and confirms that the Feed is complete.

## Alternative Flows

### A1: Source Fits No Source Type

**Trigger:** A Source has a format that none of the Source Types can read (step 2)  
**Flow:**

1. Operator adds a Custom Reader for the Source to the folder of the Feed.
2. Use case continues at step 3.

### A2: Source Needs a Key

**Trigger:** A Source answers only with a Key (step 2)  
**Flow:**

1. Operator writes the name of the Key in the Feed Settings, not the Key itself (BR-003).
2. Use case continues at step 3.

### A3: Facts Must Not Be Left to the Language Model

**Trigger:** A wrong Status Word could hurt someone or cost money (step 4)  
**Flow:**

1. Operator adds Fact Rules that decide the Status Word to the folder of the Feed.
2. Use case continues at step 5.

### A4: Feed Settings Have Mistakes

**Trigger:** The check finds at least one mistake (step 7)  
**Flow:**

1. System names every mistake and where it is.
2. Operator corrects the Feed Settings.
3. Use case continues at step 6.

## Postconditions

### Success Postconditions

- The Feed is complete and can be tried (UC-002) and published (UC-003).

### Failure Postconditions

- Published Feeds are unchanged.

## Business Rules

### BR-001: What Every Feed Has

A Feed has a name no other Feed has, a title, at least 1 Source, a Prompt and at least 1 Status Word. `UNKNOWN` is added by itself.

### BR-002: Numbers Within Their Range

Every time, length and limit lies within the range given in the requirements. A value left out gets its default.

### BR-003: Keys Outside the Feed Settings

Feed Settings name a Key but never contain one.
