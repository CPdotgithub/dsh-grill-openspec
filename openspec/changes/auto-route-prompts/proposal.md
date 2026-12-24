## Why

用户需要根据当前输入和工作进度选用细分开发模板，尤其要区分“继续”所指的规划、实施和验收。

## What Changes

- 默认启用 Auto，支持手动阶段、范围和 P01–P44 模板。
- 由主机提取当前会话与 OpenSpec 进度信号，冲突时由用户选择。

## Capabilities

### New Capabilities

- `prompt-routing`：模板选择、上下文边界和不确定性处理。

## Impact

优化 RPC 增加可选参数及返回字段，旧版显式阶段保持可用。仅改变待发送文本。
