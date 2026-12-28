## ADDED Requirements

### Requirement: Manage indexed and bound sessions locally
Argus SHALL offer management of synchronized sessions even before the first open and SHALL preserve local removal independently of the Agent.

#### Scenario: Remove from Argus
- **WHEN** the user confirms local removal of a synced session
- **THEN** the session disappears from active and archived lists without an Agent write
- **AND** after restart, refresh and reapplication of the subscription do not restore it

#### Scenario: Organize before opening
- **WHEN** a user renames, pins, moves or locally archives an unopened item
- **THEN** Argus persists the display choice without reading native messages or changing the execution directory

### Requirement: Mirror confirmed source archive changes
Argus SHALL use explicit source evidence within the subscribed identity and SHALL preserve entries when status cannot be confirmed.

#### Scenario: Follow source archive and restore
- **WHEN** a source confirms an idle synced thread is archived
- **THEN** it appears under archived sessions and retains available local messages
- **AND** confirmed restoration returns it to the active list respecting local removal and independent local archive choices
