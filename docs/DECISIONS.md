# 技术决策

- 初始工作区只有原始任务书。保留其名称和内容，从真实远端检出项目，在正式路径增加入口。
- 开发在 `feat/agentship-v1`，基于当前 main，保持人工审核与合并。

- Codex Action 固定 v1.9 的已核对提交 `10cb888d2ed3b99867f7e7ccff174a861a75aeb6`，使用该版本的 `sandbox: workspace-write` 和 `drop-sudo`。真实模型兼容性待有凭据时核实。

- Worker 外部 HTTP 使用手动处理重定向，非成功状态直接拒绝，避免凭据跟随重定向。Wrangler 4.173.1 对应 Miniflare 5，集成测试采用它的 Worker 配置格式。

- 选择已公布常规费率的 GPT-5.4 mini 与 GPT-5.4。复杂任务使用既有强模型，未加入高级溢价型号。费率按上限 270,000 输入 token 的标准上下文保守估算。
- Responses API 规划记录供应商 token 并按费率估算。Codex Action 的最终答复不作为用量来源，编码和修复保留预留金额并标记 unknown。用量准确性与 API key 兼容性需小额 live 验证。

- Actions 的候选质量门禁在隔离的禁网 Docker 容器运行，发布作业仅复验补丁与哈希并提交 Git 对象。Worker 回调密钥放在 agentship-control GitHub Environment，仅可信作业引用。当前 Windows 主机没有 Docker，容器路径需要 Actions 工作流验收。

- 生产发布使用经验证的静态 artifact 和独立 pages-production Environment。Worker 按 GitHub 确认的 PR merge SHA 与线上版本的祖先关系回写；公开版本健康轮询可补偿丢失的成功回调。

- Wrangler 4.173.1 的间接 Vitest peer 范围为 4.1 或 5。使用 Vitest 4.1.12，并用远端 Runner 的 Node 22 与 npm 10 版本复核锁文件。
