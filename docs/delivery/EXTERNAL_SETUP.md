# 外部配置预检

2026-12-13（悉尼）使用本地 CLI、GitHub API、GitHub Runner 及 Linear 核对，main 基线为 `ec77246287b25e38d5b4681fe9eadad40805359c`。

| 项目 | 结果 |
| --- | --- |
| 本地工具 | Node 24.15.0、npm 11.12.1、Git 2.45.1、Codex 0.130.0、Wrangler 4.173.1。GitHub CLI 2.107.0 已用官方发布包校验后临时运行。 |
| GitHub 仓库 | `LoveMiku831/Agentship`，Actions 默认权限 `read`，仓库创建和批准 PR 开关已获授权开启。 |
| GitHub Environments | `agentship-control` 和 `pages-production` 均只允许 `main`。待设置各自的 `AGENTSHIP_INTERNAL_TOKEN` 和 `CLOUDFLARE_API_TOKEN`。 |
| GitHub 变量 | `AGENTSHIP_WORKER_URL`、`AGENTSHIP_PAGES_URL`、`AGENTSHIP_PAGES_PROJECT`、`CLOUDFLARE_ACCOUNT_ID` 待取得生产资源后设置。 |
| GitHub 模型 Secrets | 当前仓库没有模型密钥，待选定供应商后录入。 |
| Linear | 已创建 `LM` 团队的 AgentShip 项目及 `ai-ready`、`ai-simple`、`ai-medium`、`ai-complex`，复用 `Todo` 和 `Done`。非敏感资源 ID 已存入 Git 忽略的 `services/dispatcher/.wrangler/linear-production.json`。 |
| Linear 运行环境 | 待设置 `LINEAR_API_KEY`、`LINEAR_WEBHOOK_SECRET` 及指向真实 Worker 的 Issue Webhook。 |
| Cloudflare | Wrangler 未登录，账号暂时无法授权。Worker、D1、Pages 和远程迁移 `0005_model_policy.sql` 为 `BLOCKED_EXTERNAL`。 |
| Worker 运行环境 | Worker 的运行凭据、`/health`、政策指纹和经认证的成本账本为 `BLOCKED_EXTERNAL`。 |

生产入口无付费 Mock 的结果见 [验收证据](../ACCEPTANCE.md)。授权与部署步骤见 [人工操作](../HUMAN_ACTIONS.md) 和 [配置指南](../setup.md)。
