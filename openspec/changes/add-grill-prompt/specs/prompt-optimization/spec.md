## ADDED Requirements

### Requirement: Editable optimization

插件 SHALL 在会话输入栏提供一键优化并保留人工发送。

#### Scenario: Replace and restore

- **GIVEN** 当前草稿为普通文本且可编辑
- **WHEN** 优化成功
- **THEN** 替换当前文本，保留附件，允许撤销，且不发送消息

#### Scenario: Delayed result

- **WHEN** 用户在等待期间编辑、切换会话或取消
- **THEN** 迟到结果不得写回

#### Scenario: Special drafts

- **WHEN** 输入为空、含命令或引用
- **THEN** 不调用模型且保留原文

### Requirement: Configurable models

插件 SHALL 支持跟随会话、独立选择 DSH 模型和本地模板。

#### Scenario: Explicit choice

- **WHEN** 用户选择固定模型
- **THEN** 仅使用该模型，失效时提示重新选择，保持聊天设置不变

#### Scenario: Local workflow

- **WHEN** 用户选择本地模板
- **THEN** 生成包含原文和阶段约束的提示词，不请求模型

#### Scenario: Model error

- **WHEN** 调用超时、被拒或返回不完整
- **THEN** 提示错误，保留原文，禁止静默换模型

### Requirement: Project workflows

插件 SHALL 根据前端、后端、全栈范围和工作阶段构建指令。

#### Scenario: Grill with docs

- **WHEN** 用户选择需求访谈
- **THEN** 指令要求先查证事实、分轮追问、记录术语及重大决策，并约束进入 OpenSpec 的条件

#### Scenario: Verification

- **WHEN** 选择只读验收
- **THEN** 指令要求按场景提交可复现证据且禁止修改与归档
