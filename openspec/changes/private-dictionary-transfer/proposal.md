## Why
用户希望在不同的 DSH 主机和配置间复用已确认的词典，同时隔离聊天原文与配对密钥。

## What Changes
新增离线加密导入导出、显式目录比较、拉取预览和确认推送。默认断开，不做后台同步。

## Capabilities
### New Capabilities
- `private-dictionary-transfer` 跨设备词典交换与冲突保护。

## Impact
仅扩展 owner 词典 RPC 和设置界面，使用 Node 内置库。
