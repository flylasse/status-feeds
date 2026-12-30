# Use Case: Check the Roads to Tahoe

## Overview

**Use Case ID:** UC-006  
**Use Case Name:** Check the Roads to Tahoe  
**Primary Actor:** Reader  
**Goal:** Decide when to drive I-80 over Donner Pass based on current conditions, the last 1 to 2 days of changes, and the multi-day Outlook  
**Trigger:** Reader plans a drive over Donner Pass  
**Status:** Draft  

**Requirements:** [FR-016, FR-036, FR-037, FR-038, FR-039, FR-041, FR-042, NFR-004, NFR-005, C-005](../requirements.md)

## Preconditions

- Tahoe Roads is published (UC-003).

## Main Success Scenario

1. Reader opens Tahoe Roads in a Reader App.
2. System returns the Output of Tahoe Roads (UC-005).
3. Reader sees the Status Word of each direction of I-80 over Donner Pass, with the chain level, between which places it applies, and when the signs last changed (BR-001, BR-002).
4. Reader reads the compact summary of Caltrans and highway patrol conditions now, State Changes from the last 1 to 2 days (including recent snow), and the multi-day Outlook for weather, expected chain controls, and closure risk (BR-004, BR-005).
5. Reader decides when and how to drive.

## Alternative Flows

### A1: Closure Without a Sign

**Trigger:** Caltrans' road page, Caltrans' active lane closure data, or the highway patrol's incident log reports a full closure or traffic hold for a direction and no sign shows it (step 3)  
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

- The Reader knows for both directions of I-80 over Donner Pass whether the road can be driven and with what equipment, what changed in the last 1 to 2 days, and what weather and controls are expected next.

### Failure Postconditions

- No direction is shown as open unless a recent sign says so.

## Business Rules

### BR-001: Status Words of a Direction

From worst to best: `CLOSED`, `HELD` (traffic is stopped for now), `ESCORT` (the highway patrol leads the traffic), `CHECK`, `UNKNOWN`, `CHAINS`, `METERED` (vehicles are let through in intervals), `OPEN`. The Status Word of the Feed is the worst of both directions.

### BR-002: Signs Decide

Except for `CHECK` (BR-003), Status Word, chain level, places, and last sign change time come only from Caltrans' chain control signs. The chain levels are Caltrans' own: R-1, R-2 and R-3. Signs for trucks alone do not change the Status Word and are shown separately.

### BR-003: When in Doubt, CHECK

A direction shows `CHECK` when Caltrans' road page, Caltrans' active lane closure data, or the highway patrol's incident log reports a full closure or traffic hold that no sign shows, or when a sign shows a word that the Fact Rules do not know. A closure of a ramp, a rest area, a truck scale or one lane does not count.

### BR-004: What the Notices Add

The notices of Caltrans, the highway patrol, the National Weather Service, snow gauges, and X only add to the text. They never turn a direction to `OPEN`.

### BR-005: Outlook Never Overrides Current Facts

The multi-day Outlook summarizes expected weather, R-1, R-2, or R-3 chain likelihood, and closure risk from forecast Notices and planned closures. It stays labeled as expected and never changes the current Status Word of either direction.
