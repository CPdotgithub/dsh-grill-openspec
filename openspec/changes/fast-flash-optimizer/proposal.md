## Why
优化短草稿时不应等待主会话的深度推理或收到冗长的通用流程。需要实测各档的延迟与可用性。
## What Changes
独立选择 Flash、思考档与输出长度，超时可选本地草稿，保留手动选择与隐私约束。
## Capabilities
### New Capabilities
- `fast-optimization` 速度、长度及可观测验证。
## Impact
仅扩展优化插件。离线测试与付费基准分开，后者不接入 CI。
