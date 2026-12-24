## ADDED Requirements

### Requirement: Local vocabulary
The plugin SHALL require owner opt-in for each history scan and persist only reviewed vocabulary mappings and counts.

#### Scenario: Review
- **WHEN** an owner scans a selected source
- **THEN** only supported user text contributes to fixed phrase counts and no transcript is returned or sent to a model

#### Scenario: Forget
- **WHEN** the owner confirms clearing the dictionary
- **THEN** the profile mapping is deleted without changing sessions

### Requirement: Intent boundaries
Auto SHALL prioritize explicit stages and limits over learned matches and preserve execution order.

#### Scenario: Gated release
- **WHEN** implementation is followed by release only after tests pass
- **THEN** start with implementation and preserve verification and release conditions

#### Scenario: Feedback
- **WHEN** a saved preference disambiguates a short phrase
- **THEN** use the preference locally without a provider call or automatic submission
