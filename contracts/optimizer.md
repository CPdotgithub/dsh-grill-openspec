# grillSpec RPC v1.10.0

按需模式等待 Flash 时若 hint 有本地候选，可显式点击本地正文，校验修订号后填入并丢弃迟到的回复。明显代替用户表决、审批及无实际内容的模型答复按无建议处理。

词典条目可附带 after，按相邻助手回复类型 plan、result、delivery、blocked、question 记录正整数次数，合计不超过该条目的 count。仅主机扫描和导入预览提供数据，客户端保存时不可覆盖计数。加密导入导出与同步保留计数。预测只附带固定类别，最多一个偏好方向。

优化响应也接受非空 brief 字符串数组，与 items 共用同一校验。模型不得将模板建议写入用户要求。按项对照限制、顺序、语气和内容，无法通过保护检查时返回原文整理结果与 reason。Auto 推断的范围不构成硬限制。可选对比预览只在客户端内存处理，不增加 RPC，不持久化原文或改写。

Auto 的供应商响应支持用 items 字符串数组代替 brief，仍只发起一次模型调用。客户端收到的 text 保持字符串。多项任务按序编号，单项不强制编号。明确分项丢失或关键限制不匹配时按原文分条，候选模板仍需用户选择。P38、P39 对应多轮对话设计和共享数据与个人状态。

v1.6 密码模式仅允许 owner 访问。客户端从 status 读取已保存词典，通过 Web Crypto 本地加密，passwordExport 仅接收带 DSH-GRILL-2. 前缀的密文 body，返回固定导出目录下的文件路径。导入时由客户端解密，passwordPreview 仅传输预设短语、编号和次数。服务端检查白名单、长度和重复项，保存仍需 importId。密码和派生密钥不经过 RPC。旧版文件与文件夹同步继续使用 v1.5 协议。

P02 在允许时根据会话技能目录追加一条用户可见的 DSH 访谈指令。手动选择访谈只查询技能可用性，不读取历史或项目进度。优化操作不得主动发送消息。preferFlash 与 fast 同时启用时，唯一锁定的访谈或 Auto 短任务可直接本地生成，响应不含 model。

使用 DSH connection.rpc.call 的 /api 通道，成功时读取 result.value。取消信号由网关注入。1.0 的显式阶段请求仍可使用。

## grillSpec/catalog

参数为 {}。响应包含 models（provider、model、label）、templates（id、stage、title）和 stages（阶段到显示名称的映射）。不返回凭据或工作区数据。

## grillSpec/predict

会话目录只从主机工作区注册表获取。支持旧版 path 和 DSH 0.4 的默认环境主目录，会话目录不匹配时放弃上下文。

仅 owner。接收 sessionId 和 mode（local、hint 或 flash）。主机自行解析会话和工作区。仅在最近一轮完整回复后返回 {text, id, source}，可附带 stage、skill。hint 仅执行本地判断，无本地模板且可以请求 Flash 时返回 {available:true}。无候选时返回空对象。默认本地，不接收草稿。显式启用 flash 后，仅通过 deepseek-official 的 Flash 非思考模式，按时间顺序附上当前会话最多十二条消息原文片段（最新答复 800、较早答复 160、用户消息 320 个 UTF-16 单元）、固定类别的习惯提示、匹配变更信息（下一项最多 160 单元）或变更汇总计数。predictionLength 支持 short、standard（默认）、long、auto，输出上限分别为 40、64、160、256 tokens。生成、忽略和采纳都不会提交消息。

预测独立使用当前会话已发生的问答和启用词典命中的类别，不从 RPC 接收个人习惯。客户端采纳与忽略反馈仅按模板计数，低采纳方向只折叠为按需，不写入服务端。

按需模式先显示本地阶段和技能提示，展开才请求 Flash。自动模式在新回复后直接展示建议。使用 DSH shortcuts.observeFixedInput 监听当前会话编辑器未消费的 Tab 和 Esc。Tab 采纳仅写正文，另有按钮可显式插入含技能的草稿。

mode 为 stats 时仅返回主机本次运行当日的计数 attempts、limit、reported、input、hit、output。客户端传入 dailyLimit，缺省或 0 不限次数，正整数按本次运行当日累计次数判断。按会话和回复去重，不重试。reported 仅统计带明确缓存读数的完整用量记录。无可用模型、超时、超过限额或不安全输出时尝试本地预测。

## grillSpec/optimize

```json
{"request":{"draft":"继续开发","provider":"","model":"","stage":"auto","scope":"auto","sessionId":"session-id","context":true}}
```

- draft 接受 1 至 12000 个 UTF-16 单元的普通文本，排除斜杠命令与 Markdown 引用行。
- provider 和 model 同为空字符串时使用本地模板，否则两者须对应已注册的文本模型。
- stage 取 auto 或 catalog 中的阶段。scope 取 auto、full、front、back。可选 template 取 P01 至 P44，优先于阶段。手动范围始终优先。
- 新增可选字段 preferFlash（布尔，同供应商优先 Flash）、length（short / standard / detailed）与 effort（fast / adaptive / off / low / high / max / default）。旧客户端不传时沿用原来的长模板与供应商默认推理设置。
- sessionId 与 context 可选。Auto 在允许上下文、具有 owner 身份、会话已绑定到工作区时查询主机。手动模板、指定阶段、关闭上下文均跳过读取。忽略调用方传入的目录、任务或历史。
- 响应为 {id, stage, scope, title, label, reason, status, readOnly, text} 或 {choices: [上述对象]}。候选不自动回填。直接成功可附 ms（主机耗时），模型结果可附实际 model、effort。status 可含变更标识、已勾选数、总数和下一任务编号。回填前核实草稿、修订号、输入状态和会话。
- 错误返回 {error}，枚举为 cancelled、invalid、model、effort、timeout、failed、incomplete、busy。快速及关闭为 6 秒，自适应及低为 12 秒，高 30 秒，最大 45 秒，其他 90 秒。主动设置档位的模型请求达到主机截止时间时，返回 {fallback: "timeout", choices}，等待用户决定。取消不自动套用。最多四个请求同时处理。不得回显供应商错误。

## 数据边界与降级

当前会话最近 96 个非继承事件中，最多取 6 条用户和未中断助手文本，每条最多 1000 个 UTF-16 单元。仅扫描注册工作区的 openspec/changes，最多 32 个以字母或数字开头的常规变更目录，排除 archive。仅判断 proposal.md、design.md、specs 目录是否存在，并解析不超过 64 KiB 的 tasks.md 复选框，忽略围栏示例。无法读取时按已有信息处理。

Auto 的单次模型请求包含本次草稿、通用指令、模板分类线索和可用的进度计数，不附带历史、变更名、任务原文或路径。用户草稿本身包含的内容会随草稿发送。模型按 id、scope、confidence、brief 返回 JSON。锁定的规则不接受改选，非法分类回退本地判断，纯文本沿用原分类，截断或破损 JSON 返回错误。模型建议不能自主将其它请求改为 P27、P35 或 P36。

## grillSpec/updates

仅 owner。request.action 为 auto、check 或 install，安装还需传已检查的 version。URL、路径、包名和目标配置由主机限定。检查返回 current、latest、available、at 和 restart。安装前再次检查，成功返回 installed 版本。失败返回 error，不回传下载链接中的签名、主机路径或包管理器日志。

## grillSpec/personal

仅主机 owner 可调用。scan 接受 sources 数组（dsh、codex），不接收路径。status 获取运行状态、来源计数、允许的模板编号及词典或待确认预览。cancel 停止扫描，discard 放弃预览，clear 清空词典。save 接受非空 entries，每项含 phrase、id，只允许当前预览或已保存的固定短语和受限模板。计数由主机填充。默认 RPC 不调用供应商。scan 可显式传入 refinement 对象（provider 和 model），此时只将命中的预设短语和本地意图计数交给指定模型，固定使用其最高可用思考档。status 可附 analysis，含 model、effort 和 phase。提炼预览可附 basis，值为 confirmed、default、suggested 或 saved，分别对应模型与默认一致、沿用默认、模型建议调整或保留已保存纠正。basis 仅在预览中使用，不写入文件。提炼失败或取消不生成新预览。个人命中仅在 Auto 使用，直接在本地生成草稿或候选。未授权、参数错误、并发操作或失败时仅返回错误码。

### 词典交换

v1.5 仅 owner 可执行。transferStatus 返回配对状态和主机路径，不返回密钥。export 将已保存词典加密导出至固定主机目录。import 仅接受不超过 32 KiB 的版本化密文 body。import 与 pull 只创建预览，save 须带对应 importId。connect 接受已有绝对目录 folder，disconnect 只解除关联。compare 返回版本列表及 revision，push 和 pull 必须提交未过期的 revision，pull 另需版本编号 version。仅处理目录内匹配固定命名的加密版本文件。密钥不通过 RPC 传输。
