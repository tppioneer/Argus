## ADDED Requirements
### Requirement: Measured delivery
The client SHALL distinguish connection, submission, first text and display latency without logging conversation or identity data.
#### Scenario: Measure a turn
- **WHEN** an explicit user turn returns text
- **THEN** timings use the same turn and distinguish native transport from WebView delivery

### Requirement: Verified native continuation
The client SHALL reuse an independent Codex process when possible and validate the installation, account, project, thread, provider, model, permission scope and transcript before continuing. It SHALL require a verified prefix for incremental checks and preserve drafts on changes without automatic replay.
#### Scenario: Continue the original thread
- **WHEN** the user resumes an imported thread and sends another message on the connected thread
- **THEN** the original binding is retained, recovery verifies one complete transcript and a proven warm path needs no temporary process

### Requirement: Read before connecting
The client SHALL present cached content immediately and allow background preparation of the selected eligible Codex thread with bounded idle lifetime and no implicit turn.
#### Scenario: Open from the project
- **WHEN** the user opens a previously linked idle thread
- **THEN** local messages are visible during preparation and only user submission can start a turn

### Requirement: Incremental live delivery
The host SHALL wake a single ordered reader after durable updates, retain polling and full snapshot recovery, and send verified incremental message updates.
#### Scenario: Stream a reply
- **WHEN** consecutive commits affect a long conversation
- **THEN** the reader applies changes against the matching revision, retains earlier messages and advances the cursor once per accepted batch
