## ADDED Requirements

### Requirement: Role scoped model allocation
Argus SHALL reuse a configured host model for dialogue and synthesis and rotate workers within the selected product pool using live load and a Bot-specific cursor.
#### Scenario: Four models
- **WHEN** the owner pins A and chooses B, C and D for ten independent tasks with concurrency three
- **THEN** A coordinates and summarizes, B through D execute ten independent sessions, and the normal chat cursor is unchanged

### Requirement: Lean material analysis
Argus SHALL keep supplied evidence and the receipt format while reducing unnecessary Codex context for material-only jobs.
#### Scenario: Analyze supplied tickets
- **WHEN** a material-only batch completes
- **THEN** each result remains traceable to its own task, execution and session

### Requirement: Direct read orchestration
Argus SHALL offer an explicit combined planning and dispatch option for independent current-turn analysis subject to existing authorization and selection checks.
#### Scenario: Dispatch a confirmed batch
- **WHEN** the controller explicitly requests immediate analysis with the original instruction and intent reference
- **THEN** the plan is persisted before dispatch and verified results wake the host once for synthesis
