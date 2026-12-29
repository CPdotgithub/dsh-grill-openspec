## ADDED Requirements

### Requirement: Recent context and behavior
预测 SHALL 优先保留最近答复，按本轮问题、进度与历史相邻问答选择后续方向。每轮最多调用一次官方 Flash。

#### Scenario: Recent answer
- **WHEN** 请求模型预测
- **THEN** 只发送至多十二条当前会话片段，最新答复上限 800，较早答复 160，用户消息 320 个 UTF-16 单元。没有可靠方向可跳过，禁止代替决策或执行动作。

#### Scenario: Prior transitions
- **WHEN** 以往同类答复之后重复出现同类行为
- **THEN** 仅传递固定类别作为弱提示，不发送历史词典原文、统计数字或其他会话。当前限制优先，关联不构成授权。

#### Scenario: Slow link
- **WHEN** 手动展开时已有本地候选且正在等待 Flash
- **THEN** 可点击明确展示的本地建议填入并停止等待。晚到结果不得写入或展示。

### Requirement: Portable counts
手动扫描 SHALL 仅为同一会话中相邻的完整助手答复与用户短消息统计类别关联。

#### Scenario: Persistence
- **WHEN** 确认保存词典并进行加密迁移
- **THEN** 仅允许固定类别和正整数计数，保留旧词典兼容性，清空词典也清除关联。
