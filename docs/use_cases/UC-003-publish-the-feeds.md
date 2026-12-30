# Use Case: Publish the Feeds

## Overview

**Use Case ID:** UC-003  
**Use Case Name:** Publish the Feeds  
**Primary Actor:** Operator  
**Goal:** Have the Feeds run by themselves and be readable at their Feed Addresses  
**Trigger:** Operator asks to publish new or changed Feeds  
**Status:** Draft  

**Requirements:** [FR-001, FR-012, FR-022, FR-030, FR-031, FR-032, FR-044, FR-045, NFR-007, NFR-008, C-001, C-002, C-003](../requirements.md)

## Preconditions

- The Operator has a hosting account.

## Main Success Scenario

1. Operator asks to publish the Feeds.
2. System checks the Feed Settings of every Feed (UC-001 BR-001, UC-001 BR-002).
3. System puts all Feeds, the Model Service priority order with Key names only, and the limits of the Installation in place together (BR-001, BR-003).
4. System shows the Feed Address of each Feed.
5. System makes the first Run of each new Feed (UC-004).
6. Operator reads the first Output at the Feed Address.

## Alternative Flows

### A1: Feed Settings Have Mistakes

**Trigger:** The check finds a mistake in at least one Feed (step 2)  
**Flow:**

1. System names every mistake and publishes nothing.
2. Use case ends.

### A2: Add a Key

**Trigger:** A Source or Model Service names a Key the hosting account's secret store does not have (step 3)  
**Flow:**

1. System names the missing Key and what works without it.
2. Operator saves the Key in the hosting account's secret store, or goes on without it (BR-002, BR-003).
3. Use case continues at step 4.

### A3: Hosting Account Refuses

**Trigger:** The hosting account does not accept the new version (step 3)  
**Flow:**

1. System shows the reason.
2. Use case ends.

## Postconditions

### Success Postconditions

- Every Feed runs at its Run Interval without the Operator's computer.
- Every Feed can be read at its Feed Address.

### Failure Postconditions

- The Feeds that were published before go on unchanged.

## Business Rules

### BR-001: All or Nothing

One publish replaces the whole set of Feeds. A Feed that was removed from the files is no longer published.

### BR-002: Keys Are Optional

A Feed is published without the Keys it names. A Source that needs a missing Key is shown as switched off, a Model Service whose Key is missing is skipped, and when no Model Service has a Key the Feed uses Plain Text.

### BR-003: Private Keys Stay Out of the Repository

The public repository stores only Key names and non-secret Model Service settings. Private Key values reside solely in the hosting account's secret store or a local ignored environment file, and never appear in an Output, error text, or log.
