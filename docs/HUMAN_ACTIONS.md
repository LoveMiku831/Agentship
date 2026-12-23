# 人工操作

2026-12-24（悉尼）已完成账号和项目核对、main 保护、Worker 与 D1 初始化、内部令牌配对、Pages 建项和 Linear 工单准备。已有资源请复用。[外部状态](delivery/EXTERNAL_SETUP.md)

1. 审核 [维护 PR #3](https://github.com/LoveMiku831/Agentship/pull/3) 并由用户决定合并。合并后由维护者从新 main 重新部署 Worker，运行 main 手动 Mock 确认策略和回调认证，检查真实签名投递及重复保护。
2. 只在本机安全窗口或平台 Secret 页面补齐缺失的专用凭据。重跑 `node scripts/setup-secrets.mjs --apply` 可跳过已有项。Linear Webhook 的管理需要管理员，运行密钥只需 LM 团队读取、评论和工单更新权限。[Linear 权限说明](https://linear.app/docs/api-and-webhooks)
3. 当前没有付费授权。取得独立的累计授权后才能启用 [模型 Secret](https://github.com/LoveMiku831/Agentship/settings/secrets/actions) 和真实接单。先执行 manual-title，再触发现有的重访进度工单，避免重复建单。每单后核对预算和实际账单，有不确定费用时暂停后续工单。
4. 审核通过 CI 的产品 PR，优先人工合并能验证 Linear 回写的候选。维护者跟踪 main CI、Pages、生产版本和工单状态。没有该记录时核心闭环保持 BLOCKED_EXTERNAL。

具体参数和验证命令见 [配置与继续验收](setup.md)。
