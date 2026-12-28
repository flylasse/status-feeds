# Use Case: Try a Feed

## Overview

**Use Case ID:** UC-002  
**Use Case Name:** Try a Feed  
**Primary Actor:** Operator  
**Secondary Actors:** Source, Language Model  
**Goal:** See the Output a Feed would publish, to improve its Prompt before anyone reads it  
**Trigger:** Operator asks to try a Feed on their own computer  
**Status:** Draft  

**Requirements:** [FR-013, FR-014, FR-018, FR-019, FR-045, NFR-007, NFR-008, C-002](../requirements.md)

## Preconditions

- The Feed Settings are complete (UC-001).

## Main Success Scenario

1. Operator asks to try the Feed.
2. System reads every Source of the Feed.
3. System works out the Status Word and the text as in a published Run (UC-004 BR-001, UC-004 BR-003, UC-004 BR-008).
4. System shows the Output and which Sources answered.
5. Operator is satisfied with the Output.

## Alternative Flows

### A1: Use a Sample

**Trigger:** Operator asks to try the Feed on a Sample (step 1)  
**Flow:**

1. System takes the Notices and the time from the Sample and asks no Source.
2. Use case continues at step 3.

### A2: No Key for Any Model Service

**Trigger:** The Operator's computer has no Key for any configured Model Service (step 3)  
**Flow:**

1. System uses Plain Text and says so in the Output.
2. Use case continues at step 4.

### A3: Source Does Not Answer

**Trigger:** At least one Source gives no usable answer (step 2)  
**Flow:**

1. System notes the reason next to the Source and goes on with the others.
2. Use case continues at step 3.

### A4: Output Is Not Good Enough

**Trigger:** Operator wants a better Output (step 5)  
**Flow:**

1. Operator changes the Feed Settings (UC-001).
2. Use case continues at step 1.

### A5: Keep the Answers as a Sample

**Trigger:** Operator wants to keep the situation for later (step 5)  
**Flow:**

1. System saves what the Sources returned as a Sample (BR-001).
2. Use case ends.

## Postconditions

### Success Postconditions

- The Operator has seen the Output of the Feed for the current situation or for a Sample.

### Failure Postconditions

- Nothing is published, and published Feeds are unchanged.

## Business Rules

### BR-001: Samples Stay Private Until Checked

A saved Sample stays out of the repository until the Operator adds it, because a Source may contain personal data.

### BR-002: Local Keys Stay Ignored

During local trials, personal Keys are loaded from a local environment file excluded from version control or from the shell environment (or injected by a secret manager), never from tracked repository files.
