## ADDED Requirements

### Requirement: Readable Bot replies
Argus SHALL render Bot discussion and synthesis text as Markdown without changing message content, authority or provenance.

#### Scenario: Reading an answer
- **WHEN** a Bot streams a reply and then finishes it
- **THEN** one reply shows headings, lists, quotes, inline code, tables and fenced code in place, and the user can copy the original Markdown or a code block

#### Scenario: Reviewing a summary
- **WHEN** a structured summary is reopened
- **THEN** formatted findings keep their types and independently actionable source references, and wide content scrolls inside the message
