## ADDED Requirements

### Requirement: Capability-aware session policy
Argus SHALL expose only scoped choices with an identifiable source and report pending and observed access separately.

#### Scenario: Native thread and process presets
- **WHEN** a user selects an offered mode in an ordinary conversation
- **THEN** Codex and ZCode verify native thread state, Antigravity verifies advertised ACP modes, and DSH identifies its verified launch preset
- **AND** the client preserves identity and never interprets a historical snapshot as a request to elevate

#### Scenario: OpenCode approval
- **WHEN** a user explicitly enables scoped automatic approval and the matching OpenCode turn requests an eligible operation
- **THEN** Argus selects only the native single-use option and records the decision for review
- **AND** project rules, unrelated prompts, tasks and other sessions retain their native handling
