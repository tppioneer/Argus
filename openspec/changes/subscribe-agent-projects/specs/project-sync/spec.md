## ADDED Requirements

### Requirement: Project discovery
The host SHALL discover project metadata using selected local installations, support directory matching and preserve explicit native group identity separately from the directory.
#### Scenario: First use
- **WHEN** the user selects detected agents without prior projects
- **THEN** local projects are grouped by directory and expandable by agent and native group, with counts, search and automatic updates enabled by default

### Requirement: Persistent scoped subscriptions
The client SHALL update selected project metadata without fetching bodies, sending prompts or taking foreground focus.
#### Scenario: A new native thread appears
- **WHEN** a selected source reports a new thread during a refresh
- **THEN** it appears once with its agent and freshness indicator and only opening it loads available messages
#### Scenario: Manage sources
- **WHEN** the user unchecks a native group or pauses automatic updates
- **THEN** previously indexed sessions remain visible, with manual refresh limited to the saved sources

### Requirement: Unified project sessions
The project view SHALL present one searchable and filterable list with the latest five entries in the project rail.
#### Scenario: Existing installation
- **WHEN** a user opens an upgraded project
- **THEN** existing active and imported sessions share the list without duplicate native bindings or a history tab
