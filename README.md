# DSH Grill OpenSpec

在 DeepSeek Harness 的聊天输入框下方点击 **优化**，把一句开发需求整理成可以继续编辑的任务提示词。适合已有项目和新项目，无需指定前后端技术栈。MIT 开源，无运行时 npm 依赖。

[下载安装包](https://github.com/CPdotgithub/dsh-grill-openspec/releases/download/v1.1.0/dsh-grill-openspec-1.1.0.tgz) · [下载源码](https://github.com/CPdotgithub/dsh-grill-openspec/archive/refs/heads/main.zip) · [验证记录](docs/verification.md) · [独立技能](skills/grill-openspec/SKILL.md)

## 使用

默认开启 **Auto 自动识别**。在 Web 或 Desktop 的会话里写下需求，点击输入框下方的 **优化**。插件会根据当前草稿、近期对话和 OpenSpec 进度，从 [P01–P44 模板](docs/templates.md) 中选择开发阶段和前端、后端或全栈范围。识别仅在点击时运行。

| 输入 | 参考信息 | 推荐方向 |
| --- | --- | --- |
| 我想做一个阅读器，先帮我澄清需求 | 新想法 | P02 需求澄清，按 Grill with Docs 逐轮访谈 |
| 按设计稿还原首页 | 明确界面任务 | P12 参考稿实现 UI |
| 这个接口查询太慢了 | 明确性能问题 | P24 后端性能与缓存 |
| 继续开发 | 已选变更，下一项是后端接口实现 | P27 按规格实施，注明变更及下一任务编号 |
| 继续开发 | 该变更任务已全部勾选 | P33 只读验收，核实场景和证据 |
| 优化一下 | 意图不明确 | 保留原文，列出候选供选择 |

- **手动切换**。点优化旁的箭头，在「提示词模板」里直接选编号，或在「工作阶段」里指定阶段。项目范围可以单独锁定。选择即时保存。将工作阶段改回 Auto 即可解除模板锁定，范围也可调回 Auto。
- **检查与撤销**。回填后显示编号和判定依据。选择候选前可关闭弹窗。等待时再次点击可取消，回填后可点撤销。只有点 DSH 发送按钮才会提交对话。
- **没有模型时**，选「本地模板 · 不调用模型」即可用规则识别。选择会话模型或固定模型时，单次模型请求同时完成语义识别和润色。手动模板优先。
- **续接任务**。可在草稿里写变更 ID。存在多个变更时，优先采用明确提到的目标，无法区分则列出选项。只识别工作区下标准的 `openspec/changes/<id>/`，不跟踪外置规划根目录。没有可用上下文时依据草稿判断。

参阅[从需求访谈到验收的示例](docs/examples.md)。

## 安装

**从 1.0.0 升级**也可直接运行下方对应的 add 命令，重启相应客户端。旧版模型选择保留，阶段和项目范围首次切换为 Auto。

Web 和 Desktop 使用同一个 tgz，分别安装到各自的 profile。先启动一次对应版本的 DSH 以初始化配置。把安装包保存在固定目录，打开该目录的终端。使用本地文件依赖时，请保留安装包供包管理器重装。安装后重启对应客户端。

### Web · Windows / macOS

使用支持 Web 的 DSH CLI 和 pnpm。先查看 `dsh --version`。官网 npm 包名是 `@deepseek-ai/dsh`。

Windows PowerShell

```powershell
dsh.cmd plugin --profile web add (Resolve-Path .\dsh-grill-openspec-1.1.0.tgz).Path
dsh.cmd web
```

macOS 终端

```sh
dsh plugin --profile web add "$PWD/dsh-grill-openspec-1.1.0.tgz"
dsh web
```

### Desktop · Windows / macOS

Desktop profile 由桌面应用自带的命令管理。若已在应用中安装了命令行入口，使用桌面版的 `dsh plugin --profile desktop add` 加安装包绝对路径。若系统中的 dsh 指向 npm 版，使用以下命令直接指定桌面版。非默认安装位置需调整路径。

Windows PowerShell

```powershell
$dsh = "$env:LOCALAPPDATA\Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd"
if (!(Test-Path -LiteralPath $dsh)) {
  # 自定义安装位置可在 Desktop 正在运行时读取其所在目录
  $exe = Get-Process -Name 'DeepSeek Harness' | Where-Object Path | Select-Object -First 1 -ExpandProperty Path
  $dsh = Join-Path (Split-Path $exe) 'resources\runtime\cli\bin\dsh.cmd'
}
& $dsh plugin --profile desktop add (Resolve-Path .\dsh-grill-openspec-1.1.0.tgz).Path
```

macOS 终端

```sh
DSH="/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh"
"$DSH" plugin --profile desktop add "$PWD/dsh-grill-openspec-1.1.0.tgz"
```

如只下载了源码，在解压目录运行 `npm pack` 即生成同名 tgz。也可直接把源目录的绝对路径交给 DSH 插件管理器安装。

### 卸载

使用安装时对应的 CLI，将 `add <路径>` 替换为 `remove dsh-grill-openspec`，然后重启。插件不会在项目里安装全局命令或改写项目配置。

## 模型、隐私和边界

- **跟随当前会话**使用该会话的供应商和模型。未选模型时打开优化设置。**固定模型**从 DSH 已启用的文本模型中选取，独立于聊天设置。自定义供应商、API 地址和凭据均在 DSH 中配置。模型失效时不自动切换。
- **本地模板**由 DSH Host 套用固定指令，不调用模型。远程部署 Web 时，草稿会传至你连接的 DSH 主机。
- Auto 可在优化设置中关闭「参考当前会话和 OpenSpec 进度」。默认只在主机分析当前会话最近至多 6 条有效消息、规划文件是否存在和任务勾选。模型模式向所选供应商发送草稿、编辑指令、模板候选及可能的进度计数，可能产生费用。插件不附加附件、历史或项目文件原文，不自行记录正文和密钥。草稿中的敏感内容请先移除。模型可能误解要求，发送前请检查。
- 仅处理 1 至 12000 个 UTF-16 单元的普通文本。以斜杠开头、带引用芯片或含 Markdown 引用行的草稿会保留原貌。模型请求上限 90 秒。取消只能保证不再回填，供应商可能已经计费。
- 插件负责生成提示词。深入调研仓库、追问、编写文档和运行 OpenSpec 发生在你发送后，由 DSH 按权限执行。也可以在技能选择器中查找 `grill-openspec` 手动启动访谈。只有需要实际执行 OpenSpec 命令时才需安装相应 CLI。

## 开发

```sh
npm test
openspec validate --all --strict
npm pack --dry-run
```

查阅 [RPC 契约](contracts/optimizer.md)、[OpenSpec 变更](openspec/changes/auto-route-prompts/proposal.md) 和 [跨平台检查](https://github.com/CPdotgithub/dsh-grill-openspec/actions)。本项目是独立社区插件，基于 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 的扩展机制，工作流参考 [Grill with Docs](https://github.com/mattpocock/skills/tree/main/skills/engineering/grill-with-docs) 与 [OpenSpec](https://github.com/Fission-AI/OpenSpec)。
