## ADDED Requirements

### Requirement: ACP ordered history
Argus SHALL keep assistant text in order across tools and permission decisions and accept proven equivalent legacy splits only.
#### Scenario: Resume from a tool turn
- **WHEN** a user opens a session containing progress, a tool approval and final text
- **THEN** the original messages and decisions stay linked and one new prompt can continue the same session without replaying actions

### Requirement: Observable onboarding
Argus SHALL distinguish unavailable models, detection errors, permission support and confirmed preferences.
#### Scenario: Continue with configured agents
- **WHEN** the user continues with multiple selected agents
- **THEN** each scan has visible progress and redacted timing, missing configuration can be skipped in one click even for the entire selection and the destination shows what was skipped

### Requirement: Bounded message view
Argus SHALL bound mounted history and avoid rerendering unchanged rows during streaming.
#### Scenario: Read a long conversation
- **WHEN** a user scrolls to older messages and returns to the latest reply
- **THEN** the reading anchor and draft survive and diagnostics report the loaded and mounted counts separately

### Requirement: Exact copy
Argus SHALL offer isolated copy actions for inline paths and commands.
#### Scenario: Copy a terminal path
- **WHEN** the user activates copy with a keyboard or pointer
- **THEN** the clipboard receives only the corresponding literal without opening it or changing the saved reply
