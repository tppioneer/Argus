## ADDED Requirements

### Requirement: Explicit tool selection
Argus SHALL bind external tools by host, project, service identity and exact name to one Bot across its main conversations, without expiry or implicit approval.

#### Scenario: Authorize two services
- **WHEN** a user selects tools from two native services and creates the Bot
- **THEN** the Bot remembers just those names and ordinary chats and workers keep their own configuration

### Requirement: Isolated host
Argus SHALL retain forced engineering delegation, per-turn endpoint identity, summary narrowing, revision checks and isolation of the effective external tool set.

#### Scenario: Query and delegate
- **WHEN** the host queries issues and delegates an investigation
- **THEN** the worker reports from a separate conversation and the host summarizes without acquiring worker access

### Requirement: Change authorization
The client SHALL support revocation and display observed invocation metadata without copying credentials or call arguments into the audit log.

#### Scenario: Remove a tool
- **WHEN** the user removes one tool and starts another conversation
- **THEN** the host applies only the remaining selection before sending

### Requirement: Host adapters
Every enabled host SHALL use its own isolated runtime, apply its host policy and never substitute the worker executable.

#### Scenario: Select a host
- **WHEN** a user selects an available host and a different worker
- **THEN** Argus sends orchestration to the bound host and engineering to the chosen worker
