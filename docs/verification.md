# v1.1.0 验证记录

| 环境 | 已验证内容 |
| --- | --- |
| Windows · DSH Web 0.3.0-rc.4 | 在独立配置中用 CLI 从 1.0.0 覆盖升级。浏览器确认 Auto 与上下文默认开启、P02 候选、P24 自动识别、手动 P18、恢复 Auto、模拟模型回填、撤销，未发送聊天消息。 |
| Windows · Web 0.2.1-rc.3 / 0.3.0-rc.4 | 实际创建隔离工作区和会话。相同输入在任务未完成时返回后端 P27，全部完成时返回 P33。 |
| Windows · Desktop 0.3.0-rc.5 | 独立 desktop profile 安装并注册 1.1.0。内置 Electron 运行时启动 Web 主机，通过同一组会话与进度检查。 |
| Windows / macOS CI | [按提交查看 Actions](https://github.com/CPdotgithub/dsh-grill-openspec/actions/workflows/check.yml)，覆盖单元测试、打包预检与真实 DSH Web 主机。 |

71 个本地用例覆盖 P01–P44 独立示例、手动覆盖、设置迁移、会话过滤、多变更、任务提取、模型降级和隐私边界。语义识别使用模拟模型，未测真实供应商的分类准确率。未操作用户现有的 DSH 配置。两平台的桌面图形界面、macOS 桌面安装和 DSH alpha 版未验证。

[1.0.0 的历史记录](https://github.com/CPdotgithub/dsh-grill-openspec/blob/v1.0.0/docs/verification.md)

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
