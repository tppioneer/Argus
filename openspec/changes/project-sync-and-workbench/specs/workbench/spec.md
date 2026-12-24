## ADDED Requirements

### Requirement: Project synchronization
The host SHALL verify project, installation, account, native identity and prior history before linking or appending Codex messages.
#### Scenario: Synchronize the same project twice
- **WHEN** the user selects all eligible threads and later synchronizes again
- **THEN** verified new threads and suffixes appear once, with unchanged, skipped and unsuccessful counts and retry options

### Requirement: Nonblocking archive and model discovery
The workbench SHALL archive a single thread without scanning other trees and show model discovery status.
#### Scenario: Keep files while archiving
- **WHEN** an idle thread is archived
- **THEN** other sessions remain interactive and native status is verified before local confirmation

### Requirement: Legible session and Bot state
The client SHALL align project controls, normalize reply spacing, count unique executions and show cited summaries within the authorized scope.
#### Scenario: Select three of five tasks
- **WHEN** three receipts arrive and two tasks are deferred
- **THEN** the report shows three numbered sources, identifies the deferred scope and counts only running executions

### Requirement: Remove a Bot topic independently
The host SHALL allow removal of an idle topic without deleting associated tasks or reopening it.
#### Scenario: Clean up completed history
- **WHEN** the user confirms the identity of a completed conversation
- **THEN** its history entry stays removed across restart and project tasks retain access to receipts and child sessions

### Requirement: Compact Bot concurrency choice
The concurrency menu SHALL list only numbers 1 through 8 and mark the saved choice.
#### Scenario: Update concurrency
- **WHEN** a user selects 5 and reopens the menu
- **THEN** the trigger reads 并发 5 and only 5 is marked in the compact menu

### Requirement: Preserve Codex source project membership
Discovery and sync SHALL distinguish native project identity from folder membership without assigning or moving threads.
#### Scenario: Two native projects share a root
- **WHEN** a user chooses a source project
- **THEN** only matching project IDs in authorized directories are included and unassigned sessions remain separately selectable

### Requirement: Quiet session list and background replies
The workspace SHALL show actionable restrictions instead of generic offline labels and mark successful background replies until viewed.
#### Scenario: Return to a completed thread
- **WHEN** a reply completes in a pinned or ordinary conversation while another view is open
- **THEN** its row displays one accessible unread dot without taking focus, and displaying that conversation clears its dot
#### Scenario: Open a restored conversation
- **WHEN** an ordinary offline conversation is opened
- **THEN** the resume action remains available without a redundant history label or a routine load notice

### Requirement: Model usage by conversation
The automatic session toolbar SHALL expose an accessible usage icon and show model usage across projects by unique conversation.
#### Scenario: Inspect model usage
- **WHEN** the usage dialog opens
- **THEN** it shows the model, distinct historical and live conversation counts and live-first rows, refreshing them together without changing scheduling

### Requirement: Resume on explicit send
The desktop SHALL resume only the verified original session on explicit send or manual restore and never replay queued or uncertain messages.
#### Scenario: Send from a restored conversation
- **WHEN** the user sends a new draft in a resumable offline session
- **THEN** Argus checks the original thread and submits the new draft once, while manual resume in the environment footer only restores the connection

### Requirement: Sent message previews
User messages SHALL retain local image previews by attachment ordinal and validate HTTP links on click.
#### Scenario: Reopen a conversation
- **WHEN** a user opens an earlier image
- **THEN** the matching local image opens in a dismissible preview without resending the message

### Requirement: Eligible agents
New chat and Bot selectors SHALL list only usable connected channels and preserve drafts when the selection requires review.
#### Scenario: Pick a connected worker
- **WHEN** the settings center refreshes the installed channels
- **THEN** each available channel is listed separately, and a stale selection requires explicit reselection
