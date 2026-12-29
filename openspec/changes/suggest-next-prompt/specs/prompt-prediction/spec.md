## ADDED Requirements

### Requirement: Contextual suggestion
DSH SHALL 在开启预测、当前会话回复完成且输入框为空时，按会话意图和 OpenSpec 进度提供一条建议。

#### Scenario: Interview and implementation
- **WHEN** 仍有需求待确认或已有唯一活跃变更
- **THEN** 优先澄清未决问题，或定位下一项与验收证据，不推断批准、提交或发布

#### Scenario: Ambiguous changes
- **WHEN** 多个变更且用户没有明确指向
- **THEN** 不擅自选中一个变更。仅在需要明确续接目标时请求选择，普通问答不被多个变更拦截

#### Scenario: Personalized follow-up
- **WHEN** 用户经常在方案后要求实施或实测，在交付后追问使用方式
- **THEN** 按当前会话前序问答的意图、启用的本地词典分类与当前变更状态推荐下一步，不重复已完成操作，不推断任何授权。没有明确依据可不建议

#### Scenario: Feedback
- **WHEN** 用户采纳或显式忽略展开的建议
- **THEN** 客户端仅在本机保存模板级计数。反复忽略的方向在自动模式下降为按需展开，可清空，计数与原文不上传。主动输入不当作负反馈

#### Scenario: Stage and skill
- **WHEN** 能判断下一阶段
- **THEN** 在本地显示阶段和模板编号，仅推荐会话目录可用的技能或内置访谈技能。仅在明确选择带技能插入时将可见指令写入草稿，不执行技能

#### Scenario: On-demand and automatic display
- **WHEN** 新回复后当前会话空编辑器收到未被占用的普通 Tab
- **THEN** 默认按需模式首次展开建议、再次填入草稿；自动展示模式直接采纳。Esc 可忽略，不接管输入法、其他会话、弹窗、修饰键或已有草稿的按键，支持鼠标操作

#### Scenario: Editing and dismissal
- **WHEN** 草稿变化、切换会话、运行中、关闭建议或用户开始输入
- **THEN** 取消或丢弃过期建议，只有显式采纳且修订号仍一致才插入可编辑文本，绝不发送

### Requirement: Privacy and cost
预测 SHALL 仅允许绑定工作区的主机所有者使用。本地模式不调用供应商。

#### Scenario: Optional generation
- **WHEN** 用户明确启用 DeepSeek Flash 且前台会话刚结束回复，按需模式另需用户主动展开
- **THEN** 只向 DSH 的 DeepSeek 官方供应商发送固定指令、当前会话最近至多十二条原文片段、固定类别的习惯提示与唯一匹配的 OpenSpec 进度或汇总计数，不附加草稿、工作区路径、其他会话或词典原文。关闭思考，失败回到本地建议

#### Scenario: Cost control
- **WHEN** 用户重开会话、持续输入、并发请求同一回复或达到配额
- **THEN** 不额外发起模型调用。默认不限制每日次数，可设置正整数上限。预测长度独立于优化长度，提供仅含计数的使用情况，缺失缓存数据时不推测命中率

### Requirement: Plugin preferences
插件 SHALL 将完整配置放在 DSH 设置的独立页面，并保留对话框快捷选择。

#### Scenario: Shared preferences
- **WHEN** 在设置页面或对话框快捷菜单修改选项
- **THEN** 同一客户端的配置即时同步，保留原有已保存的偏好。完整设置可在没有会话时打开，不读取草稿，不自动扫描历史

#### Scenario: Bounded and unlimited
- **WHEN** 用户选择不同的预测长度或每日上限
- **THEN** 主机按所选档位控制输出，零表示不限次数。达到正数上限后回退本地提示，不影响手动优化
