# v1.6.0 验证记录

105 项离线测试与 6 项 OpenSpec 变更严格校验通过。组件测试使用 Web Crypto 实测中文密码、随机化、密码不一致、错误密码、篡改、预览与确认保存，检查发往 RPC 的参数不含测试密码。Windows 上在两个 Web 版本及 Desktop 内置运行时启动隔离 Web 主机，验证无配对密钥的密文落盘、词典预览与保存及旧版互通。未在实体 Mac 上手动操作。

# v1.5.0 验证记录

- 104 项离线测试和 6 项 OpenSpec 严格校验通过。覆盖不同主机目录间离线配对、加密包导入、错误密钥与损坏文件、未授权请求、预览放弃、过期比较、并行版本和断开目录。
- 在 Windows 的 Web 0.2.1-rc.3、0.3.0-rc.4 和 Desktop 0.3.0-rc.5 内置运行时中启动隔离 Web 主机，真实调用导出、导入、保存、比较、推送与断开 RPC。使用临时密钥和合成词典。设置交互通过组件测试。没有使用真实网盘，也未在实体 Mac 上手工操作。

# v1.4.0 验证记录

- 101 项离线测试和 5 项 OpenSpec 变更严格校验。覆盖常见口语、否定和取消、上下文、手动覆盖、顺序、两种压缩历史、来源隔离、权限、预览纠正和删除。组件测试用模拟交互检查设置，未对桌面图形界面做逐项点击验收。
- Windows 上用两个独立 Web 主机（0.2.1-rc.3、0.3.0-rc.4）和 Desktop 0.3.0-rc.5 内置运行时的隔离 Web 主机，验证词典 RPC、纠正与清空、P02 斜杠指令和原有模型设置。使用临时会话与技能样例，不发送聊天消息。
- 私人历史仅在本机离线回放。仓库和发布包不包含个人词典、原文或个人统计。离线用例通过率不能代表未标注历史的识别准确率。

# v1.3.0 验证记录

83 项离线测试覆盖自动检查合并、权限限制、版本变动、重定向、摘要拒绝、重复安装及故障恢复。在 Windows 的 DSH Web 0.2.1-rc.3 和 0.3.0-rc.4 隔离配置中，让带有新版更新逻辑的测试副本声明版本为 1.1.0，经实际 RPC 检测、下载并安装 GitHub 上的 1.2.0，热重载后核对磁盘版本。此测试模拟旧版本号，原版 1.1.0 没有在线更新功能。未在 macOS 或 Desktop 图形界面执行真实升级。

# v1.2.0 验证记录

- 本地通过 79 项离线测试和 OpenSpec 三项严格校验。覆盖模型能力、四个思考档、自适应、可选本地回填、主动取消、约束保护及三种长度。
- Windows 上分别使用 DSH Web 0.2.1-rc.3、0.3.0-rc.4 及 Desktop 0.3.0-rc.5 内置的 Electron 运行时启动隔离 Web 主机。通过真实 DSH prepareCall 和 RPC 检查 Flash 选择与四档参数。该组使用隔离的测试供应商，未发送聊天消息。
- Windows Web 浏览器验证了默认设置、快速和低思考切换、标准和精简输出、耗时及撤销。未在 macOS 或 Desktop 图形界面点击验证。跨平台任务状态见 [Actions](https://github.com/CPdotgithub/dsh-grill-openspec/actions/workflows/check.yml)。
- 实际模型另用官方 DeepSeek Flash API 流式测试。见[实测报告](flash-benchmark.md)。
- [v1.1.0 验证记录](https://github.com/CPdotgithub/dsh-grill-openspec/blob/v1.1.0/docs/verification.md)

## 重现

在仓库根目录使用与 DSH 兼容的 Node 版本，例如 24.22.3。

```sh
npm test
npm install --prefix .cache/runtime --ignore-scripts --no-fund --no-audit @deepseek-ai/dsh@0.3.0-rc.4
node test/smoke.mjs .cache/runtime/node_modules/@deepseek-ai/dsh/lib/bin.js
openspec validate --all --strict
npm pack --dry-run
```

冒烟脚本创建独立的 .cache/smoke-* 主目录，使用随机本机端口和 DSH 的启动认证。检查模型列表、后端只读模板、拒绝空输入、会话绑定与任务勾选前后的路由后关闭进程。该目录可能含临时认证信息，勿上传。

## 桌面验收

1. 退出桌面应用，按 README 安装后重启。在工作区创建空会话。检查按钮与模型、发送操作共存。
2. 确认 Auto 默认开启，再选本地模板和全栈访谈。输入多行需求，点优化。确认草稿仍可编辑、附件还在、未发送。撤销后逐字核对原文。
3. 配置有权使用的模型并切换固定模型。验证聊天模型不变。分别测试等待时编辑、取消、切换会话、模型不可用和网络失败。
4. 分别在浅色与深色主题、窄窗口和键盘操作下核对。卸载重启后确认入口消失。
