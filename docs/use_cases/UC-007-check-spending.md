# Use Case: Check Spending

## Overview

**Use Case ID:** UC-007  
**Use Case Name:** Check Spending  
**Primary Actor:** Operator  
**Goal:** Know what each Feed cost this month, to decide whether to change it  
**Trigger:** Operator asks for the spending of the Installation  
**Status:** Draft  

**Requirements:** [FR-032, FR-033, NFR-007](../requirements.md)

## Preconditions

- At least one Feed is published (UC-003).

## Main Success Scenario

1. Operator asks for the spending.
2. System adds up the Usage of the current month per Feed and paid service.
3. System shows the sums, the total and what is left of the Monthly Spending Limit (BR-001).

## Alternative Flows

### A1: Limit Is Reached

**Trigger:** The total has reached the Monthly Spending Limit (step 3)  
**Flow:**

1. System says since when paid use has stopped and when it starts again.
2. Operator changes the limit and publishes the Feeds again (UC-003), or waits.
3. Use case ends.

## Postconditions

### Success Postconditions

- The Operator knows the cost of each Feed this month.

### Failure Postconditions

- The spending is not shown to anyone but the Operator.

## Business Rules

### BR-001: Own Count, Not the Bill

The sums are worked out from the Usage and the published prices. The bill of the paid service is what counts.
