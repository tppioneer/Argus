## ADDED Requirements

### Requirement: Verified native continuation
Argus SHALL distinguish runtime ownership from pending inputs and preserve the original workspace, model and transcript checks.

#### Scenario: Resume a released desktop session
- **WHEN** a user sends to a previously opened thread without another owner
- **THEN** Argus lets the native server resume the thread and verifies its readiness before sending once
- **AND** Argus does not modify the native database or replay previous inputs

### Requirement: Optional desktop credential service
Argus SHALL negotiate unsupported credential services without terminating unrelated protocol operations.

#### Scenario: Custom model conversation
- **WHEN** the App Server asks its host for credential processing
- **THEN** Argus replies unsupported with the same ID and continues consuming the original response
- **AND** failures are reported using sanitized categories without attributing an incidental request to the selected model
