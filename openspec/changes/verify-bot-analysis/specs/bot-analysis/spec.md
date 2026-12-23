## ADDED Requirements

### Requirement: Scoped analysis
The host SHALL preserve source text separately from confirmed single-task analysis inputs.

#### Scenario: Three selected issues
- **WHEN** the user first requests a five-item plan and then confirms only three read-only analyses
- **THEN** the first turn launches no worker and each selected worker receives its own facts and current analysis requirements, with two deferred.

### Requirement: Receipt assessment
The host SHALL distinguish an authenticated receipt from a completed analysis across cards, summaries and exported results.

#### Scenario: Evidence-based report
- **WHEN** workers report evidence, hypothesis and verification steps based on the provided descriptions
- **THEN** the host accepts material analysis without requiring repository access or running tests and automatically summarizes the three independent receipts.

#### Scenario: Planning remains unresolved
- **WHEN** a receipt only proposes a plan, awaits confirmation or contradicts the assignment
- **THEN** it remains traceable as pending review, cannot count as analyzed or unblock work, and is cited as a gap in synthesis.
