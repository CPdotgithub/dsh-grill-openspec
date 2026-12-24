# grillSpec RPC v1

通过 DSH connection.rpc.call 的 /api 通道调用。承载层成功时读取 result.value。provider 和 model 同为空字符串时，仅在 DSH Host 本地组装模板，不调用供应商。

| 方法 | args | 成功值 |
| --- | --- | --- |
| grillSpec/catalog | {} | {models: [{provider, model, label}]} |
| grillSpec/optimize | {request: {draft, provider, model, stage, scope}} | {text: string} |

stage 取 grill、propose、apply、verify、fix。scope 取 full、front、back。非空普通草稿最多 12000 个 UTF-16 单元。仅接受已注册的文本模型。取消信号由网关注入。失败返回 {error: "invalid" 或 "model" 或 "timeout" 或 "failed" 或 "incomplete" 或 "busy"}，承载失败由客户端统一提示。不得回显供应商错误、密钥、附件或历史消息。
