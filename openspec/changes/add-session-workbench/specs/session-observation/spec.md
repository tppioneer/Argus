## ADDED Requirements

### Requirement: Scope capabilities to the executing source
The host SHALL resolve session identity using the existing native product, namespace, thread and verified local bindings and independently assess listing, sampling, streaming, terminal evidence, waiting and reply capabilities per source instance.
#### Scenario: Observe an indexed member
- **WHEN** a board links a synchronized thread with only directory metadata
- **THEN** it shows the source, synchronization time and unknown execution state without loading messages, activating a thread, sending a prompt or granting new permissions
#### Scenario: Bind an original session
- **WHEN** an indexed member is explicitly opened and verified as the same local session
- **THEN** every linked board retains a single logical member and its original slot

### Requirement: Reuse local execution evidence
The host SHALL derive current state from committed execution, turn, blocking request and terminal records for Codex, OpenCode, DSH, Antigravity and ZCode.
#### Scenario: Follow a local turn
- **WHEN** a verified local turn runs and its adapter accepts a successful outcome
- **THEN** all linked boards show running followed by completed once, independently of accumulated messages and later queued commands
#### Scenario: Classify a board
- **WHEN** the board contains current successes, active work, explicit waits and other outcomes
- **THEN** all members count once in the denominator and only confirmed successes count toward completion, with queued, stopped, failed, idle and unknown outcomes distinguishable

### Requirement: Preserve request ownership
The host SHALL distinguish pending, submitted, delivered and subsequent progress and preserve the existing question, approval and permission flows.
#### Scenario: Submit an answer
- **WHEN** an answer is submitted and delivered on the verified connection
- **THEN** the board prevents repeat submission and retains the receipt indicator until matching progress, a new authoritative state or a terminal outcome is observed
#### Scenario: Observe an external question
- **WHEN** the original client reports a verified blocking question without local reply ownership
- **THEN** the board identifies the original client as the action destination and creates no local approval or duplicate actionable reminder

### Requirement: Bounded read-only observation
The host SHALL observe only authorized original instances, expose freshness and capability limitations, and keep project discovery independent of runtime observations.
#### Scenario: Sample the original service
- **WHEN** a verified original service supplies periodic status snapshots
- **THEN** the client shows the sampling time and method and never labels a sample as continuous live coverage or idle as success
#### Scenario: Resume observation
- **WHEN** a source reconnects after observation was suspended
- **THEN** the host reconciles a fresh snapshot and applicable newer events before showing live state and does not resume or replay the task

### Requirement: Lightweight shared projections
The host SHALL share observation resources across linked boards and provide consistent snapshots and revisioned changes without conversation bodies.
#### Scenario: Update one shared session
- **WHEN** one session on a 60-member board receives new progress while also linked to another board
- **THEN** one source observation updates both projections without per-card polling, full message transfers, extra Agent launches or focus changes

### Requirement: Adapter-specific observation evidence
The host SHALL preserve each adapter's execution protocol and enable only the fields evidenced for that execution source and mode.
#### Scenario: Codex thread status
- **WHEN** a verified owning App Server reports an active thread waiting on approval
- **THEN** the observer identifies approval separately from a user question and only the original matching request may be acted on
#### Scenario: OpenCode status
- **WHEN** an authorized OpenCode service reports busy together with an outstanding question in the selected workspace
- **THEN** the matching session shows an external wait and the existing CLI JSON and ACP execution paths retain their own result validation
#### Scenario: DSH history and execution
- **WHEN** an authorized original Host provides a follow snapshot and subsequent ordered changes
- **THEN** the observer distinguishes prior history from current execution without sending a prompt or activating a cold session
#### Scenario: Antigravity form
- **WHEN** a supported Antigravity form arrives on a local ACP prompt
- **THEN** it is scoped to the matching connection, session and profile independently of Google login state in other clients
#### Scenario: ZCode sequence
- **WHEN** a locally owned ZCode turn advances beyond the subscription watermark
- **THEN** matching ordered events update that turn and external index observation does not acquire a resident session or change its delivery mode

### Requirement: Explicit per-source access
The host SHALL scope observations to linked native identities and distinguish recent signals from sampled state and confirmed results.
#### Scenario: Use an existing Host
- **WHEN** an authorized DSH Host lists a running session in the matching project
- **THEN** all linked boards share the sample without attaching a controller or replaying the conversation
#### Scenario: Receive a native hook
- **WHEN** the selected Antigravity or ZCode client reports activity for a linked thread
- **THEN** the board identifies a time-limited original-client signal without granting any permission or interpreting Stop as success
