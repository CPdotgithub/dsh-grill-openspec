## Context

Web 与 Desktop 使用不同传输。选择共享的 Cordis 插槽和 Typert RPC，避免独立 HTTP 服务、DOM 操作和平台原生依赖。

## Goals / Non-Goals

选择独立优化模型并保护草稿。文档读取、追问和规格编写由用户发送提示词后的 Agent 执行，优化器不代替 Agent 操作文件。

## Decisions

- 客户端通过 useInput 获取快照，insertText 按 draftRev 执行替换。仅记住一次可撤销文本。附件保持原位，含引用或命令的草稿拒绝转换。
- 模型默认跟随会话，也支持固定 DSH 模型或离线模板。只有显式点击才将文字送到 Host。协议见 contracts/optimizer.md。
- 复用 DSH 的 LLM 适配器和连接认证，分离系统指令和原文，仅接受完整的最终文本。模型个性化提炼目标与场景，固定阶段指令约束范围。

## Risks / Trade-offs

客户端插槽或网关可能随预发布版本变更。用隔离 profile 实测并明确版本。模型输出可能偏离原意，始终可编辑，发送需用户决定。卸载时撤销 bundle 并重启。
