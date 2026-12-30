## ADDED Requirements

### Requirement: Readable Bot selectors
The client SHALL keep the compact concurrency menu width local to the concurrency control.

#### Scenario: Choose a project and host
- **WHEN** the user opens either selector in the Bot creation form
- **THEN** the menu fits the viewport and allows names and paths to wrap without clipping the selection mark

### Requirement: Project removal from the sidebar
The client SHALL expose the existing project removal confirmation through the project row menu.

#### Scenario: Remove a project
- **WHEN** the user selects 移除 and confirms the named project
- **THEN** the existing removal service removes that project from Argus and the list refreshes without deleting local files

### Requirement: Aligned question timeline
The client SHALL center both navigation arrows and all question ticks on the same vertical axis.

#### Scenario: Navigate a long conversation
- **WHEN** the user switches questions with either arrow or selects a question in the timeline
- **THEN** the active tick changes while the arrow and tick horizontal centers remain aligned at the current zoom
