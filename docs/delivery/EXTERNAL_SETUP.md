# 外部配置预检

此表由 npm run setup:check -- --write 生成，并补入 2026-12-13（Sydney）的 GitHub API 与 Wrangler 检查。未验证表示当前环境未能确认远端设置。

| 项目 | 结果 |
| --- | --- |
| Node | 24.15.0 |
| npm | 11.12.1 |
| Git | 2.45.1 |
| gh | unavailable |
| Codex | 0.130.0 |
| Wrangler | 4.173.1 |
| GitHub repository | LoveMiku831/Agentship |
| gh session | not verified |
| GitHub repository OPENAI_API_KEY | missing · GitHub API |
| GitHub environment agentship-control / AGENTSHIP_INTERNAL_TOKEN | not verified |
| GitHub environment pages-production / CLOUDFLARE_API_TOKEN | not verified |
| AGENTSHIP_WORKER_URL | missing · GitHub API |
| AGENTSHIP_PAGES_URL | missing · GitHub API |
| AGENTSHIP_PAGES_PROJECT | missing · GitHub API |
| CLOUDFLARE_ACCOUNT_ID | missing · GitHub API |
| AGENTSHIP_D1_DATABASE_ID | not visible locally |
| LINEAR_TEAM_ID | not visible locally |
| LINEAR_PROJECT_ID | not visible locally |
| LINEAR_READY_STATE_ID | not visible locally |
| LINEAR_READY_LABEL_ID | not visible locally |
| LINEAR_API_KEY | not visible locally |
| LINEAR_WEBHOOK_SECRET | not visible locally |
| GITHUB_DISPATCH_TOKEN | not visible locally |
| AGENTSHIP_INTERNAL_TOKEN | not visible locally |
| Worker health | not verified |
| Authenticated ledger | not verified |
| GitHub Actions 创建 PR | disabled · GitHub API |
| Cloudflare 身份 | not authenticated · Wrangler whoami |

需要的人工操作见 [HUMAN_ACTIONS](../HUMAN_ACTIONS.md)。部署步骤见 [setup](../setup.md)。
