## ADDED Requirements

### Requirement: Resolve local sessions and synchronized references
The host SHALL resolve session identity using the existing native product, namespace, thread and verified local bindings and derive board progress only from committed local records.
#### Scenario: Observe an indexed member
- **WHEN** a board links a synchronized thread with only directory metadata
- **THEN** it shows the source, synchronization time and idle (空闲) in the other group without loading messages, activating a thread, sending a prompt or granting new permissions
#### Scenario: Bind an original session
- **WHEN** an indexed member is explicitly opened and verified as the same local session
- **THEN** every linked board retains a single logical member and its original slot and remains idle until work starts in Argus
#### Scenario: Continue an imported thread in Argus
- **WHEN** the user starts a task in Argus on that same thread
- **THEN** the existing card follows local queue, execution, blocking request and outcome records, and only a successful local outcome contributes to completed

### Requirement: Reuse local execution evidence
The host SHALL derive current state from committed execution, turn, blocking request and terminal records for Codex, OpenCode, DSH, Antigravity and ZCode.
#### Scenario: Follow a local turn
- **WHEN** a verified local turn runs and its adapter accepts a successful outcome
- **THEN** all linked boards show running followed by completed once, independently of accumulated messages and later queued commands
#### Scenario: Classify a board
- **WHEN** the board contains current successes, active work, explicit waits and other outcomes
- **THEN** all members count once in the denominator and only confirmed successes count toward completion, with queued, stopped, failed, idle and unverified outcomes distinguishable

### Requirement: Preserve request ownership
The host SHALL distinguish pending, submitted, delivered and subsequent progress and preserve the existing question, approval and permission flows.
#### Scenario: Submit an answer
- **WHEN** an answer is submitted and delivered on the verified connection
- **THEN** the board prevents repeat submission and retains the receipt indicator until matching progress, a new authoritative state or a terminal outcome is observed

### Requirement: Share local board state
The host SHALL return consistent snapshots, revisioned changes and counts from local storage without opening threads or starting agents.
#### Scenario: Update one shared session
- **WHEN** a session on a 60-member board receives new progress while also linked to another board
- **THEN** both boards reflect the same local state without per-card polling, full message transfers or focus changes
