## ADDED Requirements

### Requirement: Non-disruptive indexed session opening
The client SHALL deduplicate indexed and materialized sessions by `IndexID` and show loading state only on the clicked row.

#### Scenario: First open of a synced session
- **WHEN** the user clicks an unopened indexed session in the sidebar or project page
- **THEN** only that row indicates reading progress, sibling rows remain enabled, and no duplicate row flashes when the session opens

### Requirement: High-contrast dark steering button
The client SHALL render the composer steering button with the theme's primary action fill and white foreground in dark mode.

#### Scenario: Typing while a turn is running in dark mode
- **WHEN** the user enters guidance text during an active turn in dark theme
- **THEN** the 「立即引导」 button uses `--argus-action-fill` and `--argus-primary-foreground` with clear enabled contrast

### Requirement: Codex directory grouping threshold
The sync picker SHALL group Codex sources under a directory only when more than one distinct Codex project ID shares that directory, excluding empty IDs.

#### Scenario: Single Codex project with unassigned sessions
- **WHEN** a directory has at most one Codex project ID and unassigned sessions
- **THEN** the picker displays a single merged Codex row with total session count and one checkbox without expanding empty or unassigned groups

### Requirement: Explicit default directory registration
The host SHALL NOT auto-register the internal `conversation` directory on startup, registering it idempotently only via `UseDefaultProject`.

#### Scenario: Fresh start and v20 upgrade
- **WHEN** Argus starts fresh or upgrades from v19 with an unused empty internal default project
- **THEN** the unused default project is absent from the sidebar while user projects named `conversation` and existing data are preserved

### Requirement: Per-agent default session access and one-click YOLO
The client and host SHALL support opt-in one-click YOLO confirmation during initial setup and per-agent default permission settings with single-session overrides, including Antigravity `--dangerously-skip-permissions` and protocol-probed ZCode YOLO support.

#### Scenario: Enable YOLO in setup and override once in composer
- **WHEN** the user confirms YOLO for eligible agents in setup and starts a new ordinary session
- **THEN** the composer displays and launches the confirmed YOLO mode by default, and choosing native default overrides only that single session

### Requirement: Fixed-width effort trigger and concise auto-rotation hint
The effort picker SHALL fix its label slot to `2em` centered and omit the fallback suffix in auto-rotation mode.

#### Scenario: Switching effort levels
- **WHEN** the user switches between 「低」「中」「高」「极高」
- **THEN** the trigger button width stays constant and auto-rotation shows only the model support count
