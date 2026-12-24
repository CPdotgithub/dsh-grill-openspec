## ADDED Requirements

### Requirement: Independent optimizer
插件 SHALL 按模型能力选择优化推理档，保留显式选项与原有主对话设置。

#### Scenario: Fast Flash
- **WHEN** 当前供应商提供可关闭思考的 Flash，用户使用快速设置
- **THEN** 仅优化请求关闭思考，不修改聊天模型和深度

#### Scenario: Missing capability
- **WHEN** 指定的档位不可用
- **THEN** 清晰告知用户，不静默更换供应商或强制非法参数

### Requirement: Compact and recoverable output
输出 SHALL 支持精简、标准和详细，保留原文限制与只读边界。取消或超时 MUST NOT 覆盖用户的输入。

#### Scenario: Timeout
- **WHEN** 选择了模型而快速请求超时
- **THEN** 中止请求，允许用户选择本地模板，选择前草稿不变

#### Scenario: Local
- **WHEN** 选择本地模板或明确的歧义需先确认
- **THEN** 不发出模型请求即可展示草稿或候选
