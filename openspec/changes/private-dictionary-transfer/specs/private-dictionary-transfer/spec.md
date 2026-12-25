## ADDED Requirements

### Requirement: Offline transfer
The plugin SHALL export only saved vocabulary data in an authenticated encrypted envelope and keep its pairing key outside the envelope and RPC response.

#### Scenario: Untrusted input
- **WHEN** a file is malformed or the key differs
- **THEN** import fails without changing saved preferences

#### Scenario: Preview
- **WHEN** a paired device loads a valid file
- **THEN** the local dictionary remains active until an explicit save

### Requirement: Password-only migration
The client SHALL support a portable password-encrypted file without creating a pairing key, persisting the password or sending it to the host.

#### Scenario: Another device
- **WHEN** the owner opens a valid password file and supplies the correct password
- **THEN** offer a validated preview and require confirmation before replacing the profile

#### Scenario: Wrong password or tampered file
- **WHEN** authenticated decryption fails
- **THEN** do not submit a preview or alter any saved preferences

### Requirement: Explicit sync
The plugin SHALL keep sync disconnected by default and require a fresh comparison for each transfer.

#### Scenario: Concurrent heads
- **WHEN** two devices publish independently
- **THEN** display each competing revision and preserve past files

#### Scenario: Changed directory
- **WHEN** another revision appears after comparison
- **THEN** reject the stale push or pull and request a new comparison
