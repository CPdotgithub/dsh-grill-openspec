## ADDED Requirements

### Requirement: Automatic routing
首次和升级后的工作阶段及范围 SHALL 默认为 Auto。全部 P01 至 P44 MUST 有独立指令并可手动选择。

#### Scenario: Specific draft
- **WHEN** 用户要求诊断一个慢接口
- **THEN** 显示后端 P24 并生成含基线和对照验证的草稿

#### Scenario: Override
- **WHEN** 手动指定模板或范围
- **THEN** 模型和进度不得替换指定值

### Requirement: Session scoped signals
插件 SHALL 只在用户触发时从当前会话和注册工作区提取上下文，不向优化模型暴露历史及项目原文。

#### Scenario: Continue
- **WHEN** 输入继续开发且当前变更尚有实施任务
- **THEN** 草稿引用实际变更与下一项，并在全部勾选后优先只读验收

#### Scenario: Uncertain result
- **WHEN** 无法判定应继续的变更或模板
- **THEN** 提供候选且选择前保留草稿，不能根据推测归档或发布

#### Scenario: Late choice
- **WHEN** 选择候选前草稿发生变化
- **THEN** 不得覆盖当前草稿
