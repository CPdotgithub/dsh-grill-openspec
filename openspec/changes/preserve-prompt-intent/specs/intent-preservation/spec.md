## ADDED Requirements

### Requirement: Preserve meaning before applying a template
The optimizer SHALL accept ordered string lists under items or brief, protect the user's conditions, questions, uncertainty and preferences, and avoid adding inferred scope restrictions.

#### Scenario: Condition detached or request omitted
- **WHEN** a rewrite loses an identified task, separates a protected condition from its action or changes an expressed preference to a question
- **THEN** keep the original wording in order with local numbering and no second model request

#### Scenario: Examples in a question
- **WHEN** a user asks whether phrases are recognized
- **THEN** do not turn examples into an instruction to use one named template

### Requirement: Editable comparison
The client SHALL offer opt-in local comparison before applying an optimization.

#### Scenario: Review and restore
- **WHEN** preview is enabled and the user edits and accepts a proposed result
- **THEN** replace only an unchanged draft in that session and allow restoring the original without sending a message

#### Scenario: Dismiss or stale preview
- **WHEN** the preview closes without acceptance or the draft revision changes
- **THEN** do not write to the editor
