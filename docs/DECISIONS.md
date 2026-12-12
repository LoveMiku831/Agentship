# 技术决策

- 初始工作区只有原始任务书。保留其名称和内容，从真实远端检出项目，在正式路径增加入口。
- 开发在 `feat/agentship-v1`，基于当前 main，保持人工审核与合并。

- Codex Action 固定 v1.9 的已核对提交 `10cb888d2ed3b99867f7e7ccff174a861a75aeb6`，使用该版本的 `sandbox: workspace-write` 和 `drop-sudo`。真实模型兼容性待有凭据时核实。

- Worker 外部 HTTP 使用手动处理重定向，非成功状态直接拒绝，避免凭据跟随重定向。Wrangler 4.173.1 对应 Miniflare 5，集成测试采用它的 Worker 配置格式。
