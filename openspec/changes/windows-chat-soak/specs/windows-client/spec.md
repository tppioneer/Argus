## ADDED Requirements

### Requirement: Repeatable Windows soak
The CI harness SHALL exercise long histories in an isolated Windows desktop without requiring user credentials or delaying product releases.

#### Scenario: Run the continuous conversation workload
- **WHEN** a maintainer requests the complete soak
- **THEN** the harness exercises the same process for at least two hours, separately measures three five-minute idle periods and minimisation, and reports measurements without user content
