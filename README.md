# DSH Grill OpenSpec

在 DeepSeek Harness（DSH）的聊天输入框下方点 **优化**，把一句开发需求整理成可编辑、可撤销的任务提示词。默认开启 **Auto**，结合当前草稿、近期对话和 OpenSpec 进度，匹配 [P01–P44 共 44 个模板](docs/templates.md)。支持手动切换、指定模型和本地模板。插件不会替你发送消息。

[下载 v1.4.0](https://github.com/CPdotgithub/dsh-grill-openspec/releases/tag/v1.4.0) · [首次验证](#首次验证) · [模型与隐私](#模型与隐私) · [升级与卸载](#升级与卸载) · [常见问题](#常见问题) · [MIT 许可](LICENSE)

**v1.4.0 新增[个人口语词典](#个人口语词典)**　可分别分析 DSH、Codex 的本机记录。默认不扫描，先预览再保存。　打开「优化设置 → 关于与更新」，点击「检查更新」。有新版时入口会出现红点。[查看更新流程](#升级与卸载)

**推荐设置**　优先 Flash · 快速（关闭思考）· 标准长度。44 条短需求复测的中位耗时为 0.74 秒，P95 为 1.31 秒。查看[四档实测、评分规则和局限](docs/flash-benchmark.md)。

## 安装

**macOS 和 Windows 都可以从 DSH 图形界面安装，无需输入终端命令。** 在「插件」页打开右上角 **添加插件 ▾ → 安装第三方插件**，把下面这一行粘贴到 **包名或地址**。

```text
https://github.com/CPdotgithub/dsh-grill-openspec
```

### 用 GitHub 仓库安装

1. 打开你要使用的 DSH Desktop 或 Web，从侧边栏进入 **插件 → 已安装**。
2. 点右上角 **＋ 添加插件** 右侧的小箭头，选 **安装第三方插件**。如果已出现「添加插件」对话框，直接进行下一步。
3. 在 **包名或地址** 中粘贴上面的 GitHub 仓库地址。只填一行地址，不加引号、Markdown 链接或 `git clone`，也不用填写 npm 包名。
4. 点击 **安装**。如果出现来源确认，核对仓库所有者为 `CPdotgithub`、项目名为 `dsh-grill-openspec`。第三方插件会以 DSH 主机的权限运行，请只安装你信任的代码。
5. 等待安装结束，回到 **已安装**，点击 **刷新**，查找 `dsh-grill-openspec` 并确认已启用。按 DSH 的提示重新加载或重启。然后[用一句话验证](#首次验证)。

> **Web 和 Desktop 要分别安装。** 两者使用不同的配置目录（profile）。只用桌面版就在桌面版安装一次。若浏览器连接的是远程 DSH，插件运行在远程主机上，GitHub 访问和本地文件路径都以该主机为准。

### 固定安装 v1.4.0

仓库地址会在安装时解析默认分支。希望所有设备使用相同发布版本时，在同一个 **包名或地址** 输入框改填下面的安装包直链，后续步骤相同。两种地址任选其一。

```text
https://github.com/CPdotgithub/dsh-grill-openspec/releases/download/v1.4.0/dsh-grill-openspec-1.4.0.tgz
```

[下载安装包 .tgz](https://github.com/CPdotgithub/dsh-grill-openspec/releases/download/v1.4.0/dsh-grill-openspec-1.4.0.tgz) · [下载源码 .zip](https://github.com/CPdotgithub/dsh-grill-openspec/releases/download/v1.4.0/dsh-grill-openspec-1.4.0-source.zip) · [SHA-256 校验清单](https://github.com/CPdotgithub/dsh-grill-openspec/releases/download/v1.4.0/SHA256SUMS.txt)

### 从本地文件安装

如果 DSH 访问 GitHub 超时，可先用浏览器下载上面的文件，放到运行 DSH 的电脑上。再次打开 **安装第三方插件**，填入本机实际的**绝对路径**。本地安装后请保留原文件或目录，方便包管理器重装。

| 下载内容 | 操作 | 「包名或地址」填写示例 |
| --- | --- | --- |
| macOS 安装包 | 保留 .tgz，无需解压 | `/Users/alex/Plugins/dsh-grill-openspec-1.4.0.tgz` |
| Windows 安装包 | 保留 .tgz，无需解压 | `C:\Users\Alex\Plugins\dsh-grill-openspec-1.4.0.tgz` |
| macOS 源码 ZIP | 解压，找到包含 package.json 的文件夹 | `/Users/alex/Plugins/dsh-grill-openspec-1.4.0` |
| Windows 源码 ZIP | 解压，找到包含 package.json 的文件夹 | `C:\Users\Alex\Plugins\dsh-grill-openspec-1.4.0` |

- **macOS** 在访达中选中文件或目录，按 **⌥ Option + ⌘ Command + C** 复制路径。若浏览器自动解压了 .tgz，可改用源码 ZIP。
- **Windows** 在资源管理器中右键选择「复制文件地址」或「复制为路径」，粘贴时去掉可能带上的外层双引号。
- 选择源码目录时，应能直接看到 `package.json`、`cordis.patch.yml`、`index.js` 和 `client.js`。无需编译。不要填 ZIP 文件、外层下载目录、`package.json` 文件或 `skills` 子目录。

## 首次验证

无需 API Key、OpenSpec CLI 或已有 OpenSpec 项目即可完成这次检查。

1. 打开任意工作区，进入新会话。在输入框下方找到 **优化 Auto**。窄窗口里可以找星光图标，悬停时显示「优化提示词」。
2. 点击优化按钮旁的小箭头。在 **工作阶段** 和 **项目范围** 选择 **Auto · 自动识别**，**提示词模板** 保持 **按阶段匹配**，**优化模型** 选择 **本地模板 · 不调用模型**，点 **完成**。
3. 在聊天框输入 `这个接口查询太慢了`，点 **优化**，无需发送。预期显示 **性能优化 · 后端 · P24**，草稿中会出现性能基线、瓶颈定位及对照验证要求。
4. 点击 **撤销优化**，原句应完整恢复。要测试手动切换，可指定 **P18 · API 契约设计** 再优化同一句话。完成后把工作阶段改回 **Auto**。

## 个人口语词典

打开输入框下方 **优化旁的小箭头 → 个人口语词典**。不启用词典时，Auto 也能识别常见口语。

1. 勾选 **DSH** 或 **Codex**，也可以两者都选。点 **分析所选记录**。首次打开设置、日常优化和插件更新都不会自动扫描历史。
2. 查看每个来源的处理进度及符合条件的短消息数量。分析时可以点 **停止分析**。关闭设置不会停止已启动的任务。分析超时、取消或放弃预览都不会改动已保存的词典。
3. 查看常用说法及命中消息数。点右侧下拉框纠正匹配，例如将“我希望”从 P02 改为 P07。也可以选 **忽略此说法**。模糊表达可能只提供候选，明确指定的模板优先。
4. 点 **保存并启用**，以后 Auto 在本机使用这些偏好。重复扫描并保存会替换旧词典。要停用，点 **清空词典 → 确认清空并停用**。卸载前如需移除偏好，请先清空。这个操作不删聊天。
5. Web 和 Desktop 分开管理。远程 Web 的“本机”指运行 DSH 的主机，浏览器不能扫描本地电脑。只有主机所有者能查看和修改词典。

**数据范围**　只统计预设中文短语，每条短消息对同一短语最多计一次。当前支持 DSH 的 `session*.jsonl` 和 Codex CLI、编辑器或桌面端的 `rollout-*.jsonl`，包括支持的 Zstandard 压缩记录。默认读取 `~/.dsh/sessions` 和 `~/.codex/sessions`，也遵循主机的 `DSH_HOME` 和 `CODEX_HOME`。仅分析符合条件的主会话用户文本，每条不超过 300 个 UTF-16 单元。每个来源最多处理 500 个文件，一次分析最多 3 分钟。跳过子代理、非用户内容、部分敏感模式和不支持的格式。没有找到记录时，检查主机账号、目录和文件格式。仅存在于云端或数据库中的会话无法分析。

**存储与隐私**　预览只在内存中。保存后，当前 DSH 配置目录下的 `grill-personal-v1.json` 只包含预设短语、计数、模板编号和纠正标记。词典仅允许调研、访谈、设计、性能、检查及续接等方向，不能配置发布、归档或实施授权。扫描和个人匹配不调用模型，不上传词典或历史。普通模型优化仍会按设置发送当前草稿。词典为本机明文文件，请注意主机账号和备份权限。

## 使用

Auto 仅在点击优化时运行。以下示例展示不同意图和进度下的推荐结果。

| 输入 | 参考信息 | 推荐方向 |
| --- | --- | --- |
| 梳理需求、梳理功能 | 未明确在盘点已有系统 | P02 需求访谈 |
| 梳理现有功能 | 已有功能盘点 | P01 项目现状摸底 |
| 方案调研、对比几种方案 | 技术选型 | P03 方案研究 |
| 按建议实现，测试通过后再发布 | 有明确顺序 | P27 → P33 → P35，保留发布条件 |
| 好的 | 未指定具体操作 | 列出候选，不自动实施 |
| 算了，不用了 | 取消意图 | 保留原文，不改写 |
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

## 速度与长度

从 1.4.0 起，选择「优先 Flash」和「快速」时，已确定的 P02 访谈和 Auto 锁定的短任务（最多 180 个 UTF-16 单元）直接保留原文并套用模板。看到「本地快速匹配」表示没有调用优化模型。需要润色可以改选固定模型或「跟随当前会话」。其他任务如需完全跳过网络请求，可选「本地模板」。

### 如何确认访谈技能已启用

输入「先澄清需求，再设计订单接口」，点击优化，检查 P02 草稿末尾。DSH 当前会话可用 `grill-with-docs` 且允许模型调用 `grilling`、`domain-modeling` 时，会插入 `/grill-with-docs`。只安装在 Codex 中的技能可能对 DSH 不可见。可将这三个技能的完整目录放在 DSH 主机的 `~/.dsh/skills/`，然后重启对应客户端。仅安装自己信任的技能。

缺少依赖、关闭上下文或 500 毫秒内无法确认技能目录时，使用内置 `/grill-openspec`。你可以编辑或删掉指令，点击发送后 DSH 才会加载技能。直接加载不一定会显示模型工具调用卡片。只读任务不自动附加指令。若仅想立即使用访谈，可手动选 P02 和本地模板。

打开 **优化设置**，模型、思考深度和提示词长度只影响优化，主会话可以继续使用 Pro 或其他模型。

1. **优化模型** 选「优先 Flash · 同一供应商」。首次安装默认使用此项。优先使用当前供应商列出的 deepseek-flash、deepseek-v4.1-flash 或 deepseek-v4-flash。如果没有，保持会话模型。升级后保留已经保存的选项，包括「跟随当前会话」和本地模式。要确保始终用 Flash，可从列表直接指定。
2. **优化思考深度** 日常选「快速」。模型支持时关闭思考，否则优先低思考，再回退模型默认。自适应在输入超过 180 个 UTF-16 单元或命中分布式、多租户、数据迁移等复杂信号时优先选低思考。手动档位不可用会给出提示。使用本地模板时隐藏该选项。
3. **提示词长度** 默认「标准」，简述目标、范围和验收。小修改可选「精简」，需要完整流程与交付清单可选「详细」。复杂需求仍需核对原文约束。检测到部分关键标识或限制缺失时会保留原句套用模板。
4. **查看结果** 在回填后查看实际模型、思考模式和主机耗时。超时后可以选择本地模板或关闭保留原文，取消不会自动重试或回填。

| 优化深度 | 适用情况 | 等待上限 |
| --- | --- | --- |
| 快速、关闭 | 常规开发需求、Bug 和提示词润色 | 6 秒 |
| 自适应、低 | 复杂需求或有歧义的表达 | 12 秒 |
| 高、最大 | 手动尝试更深入的分析 | 30 秒、45 秒 |
| 模型默认 | 交给所选供应商决定 | 90 秒 |

## 模型与隐私

- **跟随当前会话**使用该会话的供应商和模型。未选模型时打开优化设置。**固定模型**从 DSH 已启用的文本模型中选取，独立于聊天设置。自定义供应商、API 地址和凭据均在 DSH 中配置。模型失效时不自动切换。
- **本地模板**由 DSH Host 套用固定指令，不调用模型。远程部署 Web 时，草稿会传至你连接的 DSH 主机。
- Auto 可在优化设置中关闭「参考当前会话和 OpenSpec 进度」。默认只在主机分析当前会话最近至多 6 条有效消息、规划文件是否存在和任务勾选。模型模式向所选供应商发送草稿、编辑指令、模板候选及可能的进度计数，可能产生费用。插件不附加附件、历史或项目文件原文，不自行记录正文和密钥。草稿中的敏感内容请先移除。模型可能误解要求，发送前请检查。
- 仅处理 1 至 12000 个 UTF-16 单元的普通文本。以斜杠开头、带引用芯片或含 Markdown 引用行的草稿会保留原貌。模型请求按档位限时。取消只能保证不再回填，供应商可能已经计费。
- 插件负责生成提示词。深入调研仓库、追问、编写文档和运行 OpenSpec 发生在你发送后，由 DSH 按权限执行。也可以在技能选择器中查找 `grill-openspec` 手动启动访谈。只有需要实际执行 OpenSpec 命令时才需安装相应 CLI。

## 升级与卸载

### 在插件里更新（v1.3.0 起）

1. 打开会话，点输入框下方「优化」旁的箭头，滚动到 **关于与更新**。
2. 查看当前版本。默认在进入会话后延迟检查 GitHub 正式版，同一主机进程内合并请求并缓存 24 小时。也可以取消「每天自动检查 GitHub 更新」，随时点 **检查更新**。
3. 发现新版时，箭头旁出现红点。点击 **更新日志** 查看变更。保存正在进行的工作，点 **立即更新 → 确认安装**。只更新当前 Web 或 Desktop 配置，另一端单独操作。
4. 等待 DSH 完成安装。若热重载让弹窗关闭，重新打开设置确认版本。仍显示旧版时请重启对应客户端。原模型与模板偏好继续保存在当前客户端。

检查请求只访问本项目的 GitHub 发布地址，不附带聊天内容或项目文件。安装仅允许 DSH 主机所有者发起。下载新旧版本并核对各自的 SHA-256 后，由 DSH 自带的插件管理器安装。若安装失败且磁盘版本已改变，会尝试恢复旧版。校验清单与包同源，不能防止发布账号失陷。安装包存放在当前 profile 的 `.grill-updates` 目录，请保留正在引用的文件。

**从 v1.2.0 或更早版本升级**，首次需用下面的安装方式升级到 v1.4.0。之后才有内置更新入口。这个入口与 DSH 原生插件列表的「更新」分开工作。通过它更新后，安装来源会变为校验过的本地包。希望保持 npm 来源的用户应使用支持 npm 检查的 DSH 原生管理器。

**图形界面升级**。先在「插件 → 已安装」查看当前版本，保存要保留的草稿和模型选择。若 DSH 提示「该插件已安装」，在插件详情中卸载旧版，然后按[安装步骤](#安装)填入新版发布包直链或仓库地址。按提示重启，再做一次[首次验证](#首次验证)。如需回退，可从 [Releases](https://github.com/CPdotgithub/dsh-grill-openspec/releases) 找到旧版 .tgz 重新安装。

**命令行升级**。用对应客户端的 `add` 命令指定新的 .tgz 路径。在同一客户端保留原本地存储的情况下，从 1.0.0 升级保留模型选择，从 1.1.0 升级也会沿用已保存的阶段、模板及范围。

**卸载**。在对应客户端的「插件 → 已安装」中找到 `dsh-grill-openspec`，选择卸载并按提示重启。用命令行时将下文的 `add <路径>` 换成 `remove dsh-grill-openspec`。若两端都使用本地文件，等两端都卸载后再移走文件。

## 常见问题

| 现象 | 处理方法 |
| --- | --- |
| 找不到「安装第三方插件」 | 进入「插件 → 已安装」，展开右上角「添加插件」右侧的下拉菜单。如果当前版本没有这个入口，请使用下方命令行方式。 |
| 提示包名不存在或地址无效 | 复制完整的 GitHub 仓库地址或以 .tgz 结尾的直链。只填包名会查询 npm。Release 介绍页、GitHub 文件浏览页和 ZIP 链接不能直接用作安装地址。 |
| GitHub 连接失败或下载超时 | 检查 DSH 所在主机能否访问 GitHub。使用[本地文件安装](#从本地文件安装)可跳过在线下载。 |
| 提示本地目录无效或没有声明组合包 | 确认已解压源码 ZIP，路径指向插件根目录。使用完整路径，不能用 `~`、`./` 或带引号的示例。 |
| 已安装但没有优化按钮 | 检查是否装在正在使用的 Web 或 Desktop，确认插件启用并打开工作区会话。Mac 用 ⌘Q 完全退出后重开，Windows 退出应用后重开。Web 重启对应的 DSH Web 服务并刷新浏览器。重启前先保存工作。 |
| 提示版本不兼容 | 先核对警告中的包名。若确为本插件，请查看[版本与验证范围](docs/verification.md)，选择相容的 DSH 和插件版本。不要为安装本插件而放宽其他插件的权限或兼容性检查。 |
| 点击优化只弹出设置，或模型不可用 | 选择本地模板验证入口。要用模型，请先在 DSH 配置可用的文本模型，再选择跟随会话或指定模型。 |
| 「继续」没有匹配预期变更 | 确认启用了「参考当前会话和 OpenSpec 进度」，当前会话绑定了正确的工作区，变更未归档且 tasks.md 使用 Markdown 复选框。可在草稿写明变更 ID，或手动选模板。 |
| 提示保留了原文 | 斜杠命令、引用和编辑中的新草稿受保护。可复制普通文本重新优化。候选列表关闭后也会保留原文。 |

## 命令行安装

适合没有图形安装入口的版本或需要脚本安装的环境。先启动一次目标客户端完成初始化。将 [v1.4.0 安装包](https://github.com/CPdotgithub/dsh-grill-openspec/releases/download/v1.4.0/dsh-grill-openspec-1.4.0.tgz) 保存在固定目录，**在该目录打开终端**。命令中的当前目录必须能找到这个 .tgz 文件。选择对应系统与客户端执行即可。

<details>
<summary>macOS · Desktop 和 Web</summary>

**Desktop** 使用桌面应用自带的 CLI。如果安装位置不同，请按实际路径修改第一行。

```sh
DSH="/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh"
"$DSH" plugin --profile desktop add "$PWD/dsh-grill-openspec-1.4.0.tgz"
"$DSH" plugin --profile desktop list dsh-grill-openspec
```

**Web** 在运行 Web 服务的主机上使用支持 Web 的 DSH CLI 和 pnpm。

```sh
dsh plugin --profile web add "$PWD/dsh-grill-openspec-1.4.0.tgz"
dsh plugin --profile web list dsh-grill-openspec
```

</details>

<details>
<summary>Windows · Desktop 和 Web（PowerShell）</summary>

**Desktop** 使用应用自带的 CLI。如果应用装在其他位置，以下命令会尝试从正在运行的桌面进程查找路径。

```powershell
$dsh = "$env:LOCALAPPDATA\Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd"
if (!(Test-Path -LiteralPath $dsh)) {
  $exe = Get-Process -Name 'DeepSeek Harness' | Where-Object Path | Select-Object -First 1 -ExpandProperty Path
  if (!$exe) { throw '请先启动 DeepSeek Harness，或直接指定桌面版 dsh.cmd 的完整路径。' }
  $dsh = Join-Path (Split-Path $exe) 'resources\runtime\cli\bin\dsh.cmd'
}
& $dsh plugin --profile desktop add (Resolve-Path .\dsh-grill-openspec-1.4.0.tgz).Path
& $dsh plugin --profile desktop list dsh-grill-openspec
```

**Web** 使用支持 Web 的 DSH CLI 和 pnpm。

```powershell
dsh.cmd plugin --profile web add (Resolve-Path .\dsh-grill-openspec-1.4.0.tgz).Path
dsh.cmd plugin --profile web list dsh-grill-openspec
```

</details>

列表中应出现 `dsh-grill-openspec@1.4.0`。安装后重启对应客户端。若 Web 由终端启动，请在原服务退出后运行 `dsh web`。

## npm 发布状态

现阶段公开下载以 GitHub Releases 为准。仓库已准备 npm 可信发布工作流，正式启用前请使用上述 GitHub 地址。维护者完成包名授权并按 [npm 可信发布文档](https://docs.npmjs.com/trusted-publishers/) 关联本仓库的 release.yml 后，可将 GitHub Actions 仓库变量 NPM_PUBLISH 设为 true，后续稳定版将使用同一份发布包。

## 开发与贡献

本项目采用 [MIT 许可证](LICENSE)，无运行时 npm 依赖。欢迎[报告问题或建议模板改进](https://github.com/CPdotgithub/dsh-grill-openspec/issues)。请附操作系统、DSH 版本、Web 或 Desktop、安装方式、脱敏后的复现步骤和预期结果。请勿提交 API Key、登录令牌、完整会话或私有项目内容。

在仓库根目录用 Node.js 运行测试。OpenSpec CLI 用于校验规格。修改安装或交互逻辑后，按[验证记录](docs/verification.md)运行独立的 Web 冒烟测试。

```sh
npm test
openspec validate --all --strict
npm pack --dry-run
```

用 `npm pack` 可生成本地 .tgz。模板定义见 [templates.js](templates.js)，识别规则见 [routing.js](routing.js)，会话和任务读取见 [context.js](context.js)。

查阅 [RPC 契约](contracts/optimizer.md)、[OpenSpec 变更](openspec/changes/auto-route-prompts/proposal.md) 和 [跨平台检查](https://github.com/CPdotgithub/dsh-grill-openspec/actions)。本项目是独立社区插件，基于 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 的扩展机制，工作流参考 [Grill with Docs](https://github.com/mattpocock/skills/tree/main/skills/engineering/grill-with-docs) 与 [OpenSpec](https://github.com/Fission-AI/OpenSpec)。
