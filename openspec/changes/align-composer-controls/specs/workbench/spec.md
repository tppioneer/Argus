## ADDED Requirements
### Requirement: Visible worktree intent
Argus SHALL show worktree after model selection for every new conversation and gate isolation by capability and Git readiness.
#### Scenario: Approve an isolated change
- **WHEN** a user selects isolation and later approves the first proposed change
- **THEN** create the worktree at approval and apply there while retaining the original checkout
#### Scenario: Change Agent
- **WHEN** the selected Agent cannot implement an existing isolation choice
- **THEN** explain why and require an explicit choice before sending

### Requirement: Consistent session dialogs
Argus SHALL keep sidebar navigation styles outside session dialogs.
#### Scenario: Review archive
- **WHEN** archive opens from a session row
- **THEN** show the title on one line and center the close icon in a 28px circle without archiving

### Requirement: Shared attachment composer
Argus SHALL remove the standalone proposal action and use the conversation attachment control in Bot messages.
#### Scenario: Submit materials
- **WHEN** a user sends a Bot message with retained files
- **THEN** forward their contents to the controller only on send without granting permissions or overwriting the draft
