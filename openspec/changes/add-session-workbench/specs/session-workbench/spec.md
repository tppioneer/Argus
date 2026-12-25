## ADDED Requirements

### Requirement: Persistent board membership
The client SHALL provide a single 工作台 button between 我的 Bot and 项目. Its destination is a gallery of all boards with explicit cross-project membership by logical session. No boards are listed in the sidebar.
#### Scenario: Browse boards and return
- **WHEN** a user opens 工作台, selects a card and uses 返回台面列表 in the detail header
- **THEN** the gallery shows all board names, member totals and state counts, preserving the scroll position and focused card
- **AND** opening a conversation from a board still returns to that board or its waiting list before returning to the gallery
#### Scenario: Maintain the gallery
- **WHEN** a user creates a board in the gallery or deletes a board from its detail
- **THEN** creation enters its new detail and deletion returns to the gallery without opening a sibling board
#### Scenario: Create and reuse
- **WHEN** a user creates 产品研发 and selects six sessions including 发布计划 from 日常工作
- **THEN** the new board persists six unique members, highlights the selection and preserves the original project and other board references
#### Scenario: Manage membership
- **WHEN** a user confirms unlinking 发布计划 or deleting the board
- **THEN** only the selected board relationships and applicable board settings are removed and original conversations, execution and global requests continue

### Requirement: Adaptive canvas
The client SHALL size the radial canvas using available logical space and retain explicit full, compact, aggregate or list choices until automatic layout is selected.
#### Scenario: Grow a board
- **WHEN** the V3 reference window at 1340 × 836 grows from 6 to 12 to 30 to 60 sessions
- **THEN** automatic layout selects full, compact, aggregate and aggregate respectively and the center reports 2/6, 4/12, 16/30 and 26/60
#### Scenario: Follow state without losing position
- **WHEN** the user hovers a legend, zooms, fits the canvas or changes theme
- **THEN** cards retain identity, hover dims unrelated items without reordering, and green solid, blue flowing dashed and orange dotted lines are paired with text and icons including a reduced-motion presentation

### Requirement: Waiting first aggregation
The client SHALL prioritize the longest waiting sessions while keeping each member reachable once per result set.
#### Scenario: Drill into running work
- **WHEN** the user expands the running group of ten on the 30-session board
- **THEN** the full board progress remains 16/30 and the user can return to the same overview
#### Scenario: Triage a large board
- **WHEN** 15 sessions await replies in the V3 60-session layout
- **THEN** three oldest waits are individually visible, the remaining group counts twelve and the group action or legend opens a searchable oldest-first list of all fifteen

### Requirement: Return to the original context
The client SHALL open an actionable request in its original conversation without preselecting an answer and restore the launching view with current data.
#### Scenario: Process one waiting session
- **WHEN** the user answers 登录方案确认 from the third list row and continued execution is confirmed
- **THEN** the list retains its filter and scroll anchor, offers the next item without opening it and the board shows 26 completed, 20 running and 14 waiting
#### Scenario: Return directly to a card
- **WHEN** the same action originates on the six-card canvas and execution resumes
- **THEN** the original card stays in place with a blue dashed line and totals become 2 completed, 3 running and 1 waiting
