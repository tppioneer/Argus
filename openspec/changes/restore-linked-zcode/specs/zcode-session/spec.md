## ADDED Requirements

### Requirement: Resolve linked desktop sessions by native identity
Argus SHALL query the bound ZCode store by thread ID, validate the project and classify failures without inferring occupancy from a filtered catalog.

#### Scenario: Refresh and continue a synchronized local conversation
- **WHEN** a user opens an indexed thread, restarts Argus, refreshes and sends
- **THEN** the same local binding and original thread are used without importing again
- **AND** only verified equivalent directory identities are accepted

### Requirement: Project the current conversation branch
Argus SHALL verify native branch membership before comparing or appending visible history. Changed prefixes, unknown branches, missing records, archive state, unrelated workspaces and real occupancy SHALL be distinguished without automatically retrying a send.

#### Scenario: Continue on a verified active branch
- **WHEN** the native branch retains the previously synchronized history and has new messages after its cut
- **THEN** Argus appends only the visible active suffix and preserves the existing draft for review before sending
