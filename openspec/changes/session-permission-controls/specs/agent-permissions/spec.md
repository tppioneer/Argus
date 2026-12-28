## ADDED Requirements

### Requirement: Verified session permissions
Argus SHALL expose the native permission state for the current conversation and offer only verifiable controls, with explicit confirmation for full access.

#### Scenario: Start and switch an ordinary Codex thread
- **WHEN** a user confirms full access for a new or idle supported conversation
- **THEN** the client verifies both unrestricted sandbox and never approval before showing full access
- **AND** returning to defaults restores the native project policy without editing user configuration or sending a message

#### Scenario: Resume and preserve separation
- **WHEN** an existing thread is resumed
- **THEN** the returned policies determine the displayed state and cached privileges are not replayed
- **AND** other conversations, native prompts, Bot isolation and delivery scope remain independent

### Requirement: Review a permission decision
Argus SHALL retain and present the available original authorization context.

#### Scenario: Review a command approval
- **WHEN** the user expands an answered command request
- **THEN** the user sees the available command, reason, scope, source and chosen response
