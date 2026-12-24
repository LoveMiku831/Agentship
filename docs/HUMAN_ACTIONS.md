# 人工操作

2026-12-24（悉尼）已人工合并 [维护 PR #3](https://github.com/LoveMiku831/Agentship/pull/3)。已从新 main 发布 Worker 并验证真实 Linear 投递、自动评论、认证账本、模型策略指纹与 Pages 自动部署。已有凭据和资源请复用。[外部状态](delivery/EXTERNAL_SETUP.md)

1. 已配置 AgentShip 专用 Gemini 免费项目。只允许免费层执行，不启用结算。保留原有重访进度工单的 Todo 与 ai-simple，等待审核后的模型策略在 main 和 Worker 上同步。
2. 由维护者复核免费层和策略指纹，运行 main 手动 Mock，再执行 manual-title 和已有 Linear 产品单。工单只写可公开内容。遇到账单、未知费用或配额问题时先停单核实。只有经过单独授权才能启用付费项目。
3. 用户审核通过 CI 的产品 PR，优先人工合并能验证 Linear 回写的候选。维护者跟踪 main CI、Pages、生产版本、工单 Done 和 D1 最终状态。没有该记录时核心闭环保持 BLOCKED_EXTERNAL。

具体参数和验证命令见 [配置与继续验收](setup.md)。
