# Use Case: Read a Feed

## Overview

**Use Case ID:** UC-005  
**Use Case Name:** Read a Feed  
**Primary Actor:** Reader  
**Goal:** Know at a glance what is going on with a topic, and whether to trust it  
**Trigger:** Reader looks at a Feed in a Reader App  
**Status:** Draft  

**Requirements:** [FR-018, FR-022, FR-023, FR-024, FR-025, FR-026, FR-034, NFR-003, NFR-004, NFR-007, C-001, C-004](../requirements.md)

## Preconditions

- The Reader App knows the Feed Address.

## Main Success Scenario

1. Reader App asks for the Feed at its Feed Address.
2. System works out the age of the last Output and whether it is Stale (BR-001).
3. System returns the Output with the Common Fields and the Extra Fields of the Feed (BR-002).
4. Reader sees the Status Word, the headline and the summary, and how old they are.

## Alternative Flows

### A1: Output Is Stale

**Trigger:** The Data Time is older than the Stale Limit, or there is none (step 2)  
**Flow:**

1. System marks the Output as Stale.
2. Use case continues at step 3.

### A2: No Such Feed

**Trigger:** No Feed has the requested name (step 1)  
**Flow:**

1. System says so and lists the published Feeds with their Feed Addresses.
2. Use case ends.

### A3: No Output Yet

**Trigger:** The first Run of the Feed has not finished (step 2)  
**Flow:**

1. System says that there is no Output yet.
2. Use case ends.

### A4: Reader Wants to Check

**Trigger:** Reader wants more than the summary (step 4)  
**Flow:**

1. Reader opens the official page named in the Output.
2. Use case ends.

## Postconditions

### Success Postconditions

- The Reader knows the status of the topic and its age.

### Failure Postconditions

- No old Output is shown as current.

## Business Rules

### BR-001: Age Is Worked Out When Read

The age is the time from the Data Time to the moment of reading. An Output is Stale when that is more than the Stale Limit, whether or not Runs still take place.

### BR-002: Common Fields

Every Output has the name of the Feed, the Status Word and who decided it, the headline, the summary and who wrote them, the Data Time, the age, the Stale mark and the Sources with their state.
