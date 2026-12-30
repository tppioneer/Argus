## ADDED Requirements

### Requirement: Event driven completion
Argus SHALL return a terminal dispatch receipt and rely on the persisted result wake for a cited report.
#### Scenario: Dispatch an analysis
- **WHEN** the coordinator dispatches an approved task
- **THEN** it can finish its reply without polling and a later user turn can query progress

### Requirement: Single delegation owner
Argus SHALL own task creation and disable native nested agents in Codex Bot worker sessions.
#### Scenario: Analyze an issue
- **WHEN** a worker receives a material analysis
- **THEN** it returns its own result linked to the assigned execution

### Requirement: Product model selection
Argus SHALL honor fixed product defaults across Bot roles and use the configured pool in automatic mode.
#### Scenario: Fixed route
- **WHEN** a Bot runs with a fixed model for the selected product
- **THEN** the host, same-product worker and report use that model without changing native configuration

### Requirement: Scoped discovery
Argus SHALL restrict worker discovery to the requested transports when the assignment is known.
#### Scenario: Select OpenCode ACP
- **WHEN** a plan requests OpenCode ACP
- **THEN** unrelated adapters are not started to create that plan
