# 人工操作

2026-12-24（悉尼）已人工合并 [维护 PR #3](https://github.com/LoveMiku831/Agentship/pull/3)。已从新 main 发布 Worker 并验证真实 Linear 投递、自动评论、认证账本、模型策略指纹与 Pages 自动部署。已有凭据和资源请复用。[外部状态](delivery/EXTERNAL_SETUP.md)

1. 当前没有付费授权。保留现有重访进度工单的 Todo 与 ai-simple，不加 ai-ready。准备启用时，先确认本轮累计支出授权，再通过安全入口配置专用 [模型 Secret](https://github.com/LoveMiku831/Agentship/settings/secrets/actions)。不要在工单、聊天或仓库中粘贴密钥。
2. 由维护者先执行 manual-title，再触发现有 Linear 产品单。每次核对预算、用量和账单，有未知费用时暂停后续工单。仍需验证 Worker 发起 GitHub dispatch、自动创建产品 PR、该 PR 的 CI 和 Linear 回写。
3. 用户审核通过 CI 的产品 PR，优先人工合并能验证 Linear 回写的候选。维护者跟踪 main CI、Pages、生产版本、工单 Done 和 D1 最终状态。没有该记录时核心闭环保持 BLOCKED_EXTERNAL。

具体参数和验证命令见 [配置与继续验收](setup.md)。
