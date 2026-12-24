# DSH Grill OpenSpec

在 DeepSeek Harness 的聊天输入框下方点击 **优化**，把一句开发需求整理成可以继续编辑的任务提示词。适合已有项目和新项目，无需指定前后端技术栈。MIT 开源，无运行时 npm 依赖。

[下载安装包](https://github.com/CPdotgithub/dsh-grill-openspec/releases/download/v1.0.0/dsh-grill-openspec-1.0.0.tgz) · [下载源码](https://github.com/CPdotgithub/dsh-grill-openspec/archive/refs/heads/main.zip) · [验证记录](docs/verification.md) · [独立技能](skills/grill-openspec/SKILL.md)

## 使用

1. 在 Web 或 Desktop 选择工作区，打开会话，写下需求。例如「给订单列表加状态筛选，刷新后保留条件，不能改旧接口」。
2. 点 **优化** 旁的下拉箭头，选择工作阶段、项目范围和优化模型。默认采用需求访谈、全栈、跟随当前会话。选择会记在当前客户端，下次直接点 **优化**。
3. 查看回填的草稿，必要时编辑或点 **撤销优化**。点 DSH 原有的发送按钮才会开始对话。模型等待中再次点击可取消。

| 工作阶段 | 交给 DSH 的任务 |
| --- | --- |
| Grill with Docs | 查项目事实，分轮追问关键决策，形成术语表和 ADR 草案；确认后整理 OpenSpec |
| Propose | 明确范围与非目标，建立 proposal、delta specs、必要的 design 和可验证 tasks |
| Apply | 按批准的变更逐条实施，从一条可演示路径开始 |
| Verify | 只读核对场景、实现、测试和缺失证据 |
| Fix | 复现问题、补回归测试、最小修复 |

范围可选 **前端 / 后端 / 全栈**。例如前端模式强调加载、空态、失败恢复与键盘操作，后端模式关注权限、幂等、并发与回滚，全栈模式增加界面到数据的联调路径。详见[示例与模板](docs/examples.md)。

## 安装

Web 和 Desktop 使用同一个 tgz，分别安装到各自的 profile。先启动一次对应版本的 DSH 以初始化配置。把安装包保存在固定目录，打开该目录的终端。使用本地文件依赖时，请保留安装包供包管理器重装。安装后重启对应客户端。

### Web · Windows / macOS

使用支持 Web 的 DSH CLI 和 pnpm。先查看 `dsh --version`。官网 npm 包名是 `@deepseek-ai/dsh`。

Windows PowerShell

```powershell
dsh.cmd plugin --profile web add (Resolve-Path .\dsh-grill-openspec-1.0.0.tgz).Path
dsh.cmd web
```

macOS 终端

```sh
dsh plugin --profile web add "$PWD/dsh-grill-openspec-1.0.0.tgz"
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
& $dsh plugin --profile desktop add (Resolve-Path .\dsh-grill-openspec-1.0.0.tgz).Path
```

macOS 终端

```sh
DSH="/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh"
"$DSH" plugin --profile desktop add "$PWD/dsh-grill-openspec-1.0.0.tgz"
```

如只下载了源码，在解压目录运行 `npm pack` 即生成同名 tgz。也可直接把源目录的绝对路径交给 DSH 插件管理器安装。

### 卸载

使用安装时对应的 CLI，将 `add <路径>` 替换为 `remove dsh-grill-openspec`，然后重启。插件不会在项目里安装全局命令或改写项目配置。

## 模型、隐私和边界

- **跟随当前会话**使用该会话的供应商和模型。未选模型时打开优化设置。**固定模型**从 DSH 已启用的文本模型中选取，独立于聊天设置。自定义供应商、API 地址和凭据均在 DSH 中配置。模型失效时不自动切换。
- **本地模板**由 DSH Host 套用固定指令，不调用模型。远程部署 Web 时，草稿会传至你连接的 DSH 主机。
- 模型模式将草稿文字和编辑指令提交给所选供应商，可能产生费用。插件不上传附件、历史或项目文件，不自行记录正文和密钥。草稿中的敏感内容请先移除。模型可能误解要求，发送前请检查。
- 仅处理 1 至 12000 个 UTF-16 单元的普通文本。以斜杠开头、带引用芯片或含 Markdown 引用行的草稿会保留原貌。模型请求上限 90 秒。取消只能保证不再回填，供应商可能已经计费。
- 插件负责生成提示词。查仓库、追问、编写文档和运行 OpenSpec 发生在你发送后，由 DSH 按权限执行。也可以在技能选择器中查找 `grill-openspec` 手动启动访谈。只有需要实际执行 OpenSpec 命令时才需安装相应 CLI。

## 开发

```sh
npm test
openspec validate --all --strict
npm pack --dry-run
```

查阅 [RPC 契约](contracts/optimizer.md)、[OpenSpec 变更](openspec/changes/add-grill-prompt/proposal.md) 和 [跨平台检查](https://github.com/CPdotgithub/dsh-grill-openspec/actions)。本项目是独立社区插件，基于 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 的扩展机制，工作流参考 [Grill with Docs](https://github.com/mattpocock/skills/tree/main/skills/engineering/grill-with-docs) 与 [OpenSpec](https://github.com/Fission-AI/OpenSpec)。
