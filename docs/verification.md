# v1.0.0 验证记录

| 环境 | 验证范围 |
| --- | --- |
| Windows · DSH Web 0.3.0-rc.4 | 隔离 profile 通过官方 CLI 安装。浏览器实际点击了优化、设置、取消和撤销。跟随会话、固定模型使用本地测试适配器，本地模板不调用模型。实测在途编辑不被覆盖，未发送聊天消息。 |
| Windows · DSH Web 0.2.1-rc.3 | 真实 Host 启动及 RPC 冒烟测试。 |
| Windows · Desktop 0.3.0-rc.5 | 桌面版内置 CLI 在独立 desktop profile 安装、注册、卸载成功。用内置 Electron 运行时启动 Web profile，RPC 冒烟测试通过。 |
| macOS / Windows CI | [两平台均通过](https://github.com/CPdotgithub/dsh-grill-openspec/actions/runs/51578942387) 16 个用例、打包预检和真实 DSH Web 0.3.0-rc.4 启动及 RPC 检查。自动化检查不包含桌面 GUI。 |

本机通过 npm test 的 16 个用例和 OpenSpec 2.3.0 的严格变更校验。没有使用真实付费模型，没有操作用户现有的 DSH profile。未验证两平台的 Electron 图形界面和 macOS 桌面安装。版本选择依据为 npm latest 与本机桌面版，未验证 alpha。

## 重现

在仓库根目录使用与 DSH 兼容的 Node 版本，例如 24.22.3。

```sh
npm test
npm install --prefix .cache/runtime --ignore-scripts --no-fund --no-audit @deepseek-ai/dsh@0.3.0-rc.4
node test/smoke.mjs .cache/runtime/node_modules/@deepseek-ai/dsh/lib/bin.js
openspec validate --all --strict
npm pack --dry-run
```

冒烟脚本创建独立的 .cache/smoke-* 主目录，使用随机本机端口和 DSH 的启动认证。检查模型列表、后端只读模板、拒绝空输入后关闭进程。该目录可能含临时认证信息，勿上传。

## 桌面验收

1. 退出桌面应用，按 README 安装后重启。在工作区创建空会话。检查按钮与模型、发送操作共存。
2. 在设置中选本地模板和全栈访谈。输入多行需求，点优化。确认草稿仍可编辑、附件还在、未发送。撤销后逐字核对原文。
3. 配置有权使用的模型并切换固定模型。验证聊天模型不变。分别测试等待时编辑、取消、切换会话、模型不可用和网络失败。
4. 分别在浅色与深色主题、窄窗口和键盘操作下核对。卸载重启后确认入口消失。
