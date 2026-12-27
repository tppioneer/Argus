## ADDED Requirements

### Requirement: Browse project sessions inline
The client SHALL show the ten most recently active unpinned conversations of each expanded project, merging synchronized and local entries by identity. It SHALL window long lists and preserve per-project expansion while navigating.
#### Scenario: Browse and return
- **WHEN** the user expands a 43-session project, scrolls to session eleven and opens it
- **THEN** session eleven immediately follows ten, expansion alone keeps the workspace unchanged, and returning from the conversation retains the board, expansion and scroll position
- **AND** the sticky project header and the final row both allow returning to ten at the prior scroll position, without folding other projects or closing the open session
#### Scenario: Review two projects
- **WHEN** a second project with seven sessions is expanded
- **THEN** all seven appear without an expansion link and project titles still navigate to project details

### Requirement: Share desktop navigation
Both workspaces SHALL expose boards, pending items and bots as primary navigation, followed by pinned threads and projects, with archive and account controls in the footer.
#### Scenario: Open a draft
- **WHEN** the user chooses the compose icon on a project or the new conversation action in its details
- **THEN** the draft uses the selected project and only the first send contributes a new session
#### Scenario: Use compact navigation
- **WHEN** the user collapses the sidebar
- **THEN** a 64 pixel rail retains the primary actions, with temporary project and pin panels and the same inline expansion semantics

### Requirement: Find and resume
The client SHALL keep global search in the title bar, retain local project filters, and expose pending preview separately from the inbox.
#### Scenario: Search from a board
- **WHEN** the user searches local project, thread or message metadata, navigates matches and opens a conversation
- **THEN** the existing open flow applies and the user can return to their board
#### Scenario: Inspect pending work
- **WHEN** the user clicks the pending count
- **THEN** a cross-project preview shows actionable items, routes to their source, and never submits a reply
