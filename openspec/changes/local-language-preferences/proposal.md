## Why
用户用短句交代需求、追问、补充限制或接续工作。优化器需要区分这些意图，并在不外传历史的前提下允许用户纠正偏好。

## What Changes
扩展 Auto 的口语匹配、分阶段指令与本机词典。使用固定词表统计用户主动选择的历史来源，保存前展示预览。

## Capabilities
### New Capabilities
- `local-language-preferences` 本机历史分析、纠正和删除。

## Impact
新增 owner 专用 RPC 和配置目录文件。无新增运行时依赖。
