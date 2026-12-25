## ADDED Requirements

### Requirement: Local vocabulary
The plugin SHALL require owner opt-in for each history scan and persist only reviewed vocabulary mappings and counts.

#### Scenario: Review
- **WHEN** an owner scans a selected source
- **THEN** only supported user text contributes to fixed phrase counts and no transcript is returned or sent to a model

#### Scenario: Forget
- **WHEN** the owner confirms clearing the dictionary
- **THEN** the profile mapping is deleted without changing sessions

### Requirement: Highest effort for model-assisted history analysis
Explicit model-assisted analysis SHALL select the highest supported reasoning effort independently of chat and optimization preferences. Its input MUST be limited to preset phrases and locally aggregated category counts.

#### Scenario: Review suggestions
- **WHEN** the owner starts model analysis on selected sources and matches exist
- **THEN** make one highest-effort request and preview validated suggestions without replacing saved corrections or sending history text

#### Scenario: Unsupported or interrupted analysis
- **WHEN** reasoning cannot be enabled, the result is invalid, or analysis is cancelled
- **THEN** report the problem, never silently switch models or save partial suggestions, and preserve the active dictionary

#### Scenario: Offline analysis
- **WHEN** the owner selects local statistics only
- **THEN** no provider request occurs

### Requirement: Intent boundaries
Auto SHALL prioritize explicit stages and limits over learned matches and preserve execution order.

#### Scenario: Gated release
- **WHEN** implementation is followed by release only after tests pass
- **THEN** start with implementation and preserve verification and release conditions

#### Scenario: Feedback
- **WHEN** a saved preference disambiguates a short phrase
- **THEN** use the preference locally without a provider call or automatic submission
