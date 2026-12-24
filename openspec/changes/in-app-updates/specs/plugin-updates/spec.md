## ADDED Requirements

### Requirement: User-controlled upgrade
插件 SHALL 仅允许当前主机所有者选择新版本并主动发起更新。
#### Scenario: Automatic check
- **WHEN** 用户进入对话且允许检查
- **THEN** 每日检查版本但不自动安装
#### Scenario: Installation
- **WHEN** 用户确认已显示的新版本
- **THEN** 复核版本及包摘要，使用当前配置的插件管理器，失败时尝试恢复，不修改其他客户端
