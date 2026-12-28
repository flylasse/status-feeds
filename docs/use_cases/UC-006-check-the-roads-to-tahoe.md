# Use Case: Check the Roads to Tahoe

## Overview

**Use Case ID:** UC-006  
**Use Case Name:** Check the Roads to Tahoe  
**Primary Actor:** Reader  
**Goal:** Decide when to drive to or from Tahoe, and whether to take I-80 or US-50  
**Trigger:** Reader plans a drive over the Sierra  
**Status:** Draft  

**Requirements:** [FR-016, FR-036, FR-037, FR-038, FR-039, NFR-004, NFR-005, C-005](../requirements.md)

## Preconditions

- Tahoe Roads is published (UC-003).

## Main Success Scenario

1. Reader opens Tahoe Roads in a Reader App.
2. System returns the Output of Tahoe Roads (UC-005).
3. Reader sees the Status Word of each road and direction, with the chain level and between which places it applies (BR-001, BR-002).
4. Reader reads in the summary what else matters: crashes, delays and coming weather (BR-004).
5. Reader decides when and which way to drive.

## Alternative Flows

### A1: Closure Without a Sign

**Trigger:** Another official Source reports a full closure for a direction and no sign shows it (step 3)  
**Flow:**

1. System shows `CHECK` for that direction and names the Source (BR-003).
2. Reader reads the notice at that Source.
3. Use case continues at step 5.

### A2: No Sign Data

**Trigger:** Caltrans' sign data has been missing for longer than its Keep Time (step 3)  
**Flow:**

1. System shows `UNKNOWN` for every direction and keeps showing the other Notices.
2. Reader checks Caltrans' own road information.
3. Use case ends.

## Postconditions

### Success Postconditions

- The Reader knows for both roads and both directions whether they can be driven and with what equipment.

### Failure Postconditions

- No direction is shown as open unless a recent sign says so.

## Business Rules

### BR-001: Status Words of a Direction

From worst to best: `CLOSED`, `HELD` (traffic is stopped for now), `ESCORT` (the highway patrol leads the traffic), `CHECK`, `UNKNOWN`, `CHAINS`, `METERED` (vehicles are let through in intervals), `OPEN`. The Status Word of the Feed is the worst of the four directions.

### BR-002: Signs Decide

Except for `CHECK` (BR-003), Status Word, chain level and places come only from Caltrans' chain control signs. The chain levels are Caltrans' own: R-1, R-2 and R-3. Signs for trucks alone do not change the Status Word and are shown separately.

### BR-003: When in Doubt, CHECK

A direction shows `CHECK` when an official Source reports a full closure that no sign shows, or when a sign shows a word that the Fact Rules do not know. A closure of a ramp, a truck scale or one lane does not count.

### BR-004: What the Notices Add

The notices of Caltrans, the highway patrol, the National Weather Service and X only add to the text. They never turn a direction to `OPEN`.
