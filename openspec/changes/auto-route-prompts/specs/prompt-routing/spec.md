## ADDED Requirements

### Requirement: Generic multi-item prompts
P38 和 P39 SHALL 保留编号，分别用于通用多轮对话设计与共享数据和个人状态隔离。插件 SHALL 在一次改写中提示模型按原顺序组织独立事项。

#### Scenario: Multiple tasks
- **WHEN** 模型把多个独立任务返回为数组
- **THEN** 合成一份可编辑的编号清单，不自动发送、不分次请求

#### Scenario: Missing item
- **WHEN** 已识别出明确分项，模型回复缺项或移动明确禁止条件
- **THEN** 按原文分条保留要求

### Requirement: Automatic routing
首次和升级后的工作阶段及范围 SHALL 默认为 Auto。全部 P01 至 P44 MUST 有独立指令并可手动选择。

#### Scenario: Specific draft
- **WHEN** 用户要求诊断一个慢接口
- **THEN** 显示后端 P24 并生成含基线和对照验证的草稿

#### Scenario: Override
- **WHEN** 手动指定模板或范围
- **THEN** 模型和进度不得替换指定值

### Requirement: Session scoped signals
插件 SHALL 只在用户触发优化或已启用下一句预测时从当前会话和注册工作区提取上下文。点击优化时不向优化模型暴露历史及项目原文。另行启用的 DeepSeek 预测遵循 prompt-prediction 的原文与用量限制。

#### Scenario: Continue
- **WHEN** 输入继续开发且当前变更尚有实施任务
- **THEN** 草稿引用实际变更与下一项，并在全部勾选后优先只读验收

#### Scenario: Environment-backed workspace
- **WHEN** DSH 使用默认环境标识代替工作区路径
- **THEN** 从注册表解析默认环境主目录，校验会话工作目录一致后再用于进度读取和访谈技能选择

#### Scenario: Uncertain result
- **WHEN** 无法判定应继续的变更或模板
- **THEN** 提供候选且选择前保留草稿，不能根据推测归档或发布

#### Scenario: Late choice
- **WHEN** 选择候选前草稿发生变化
- **THEN** 不得覆盖当前草稿
