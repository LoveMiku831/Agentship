# 外部配置预检

2026-12-24（悉尼）接入检查点。首次生产部署使用 `ec77246`。人工合并 [PR #3](https://github.com/LoveMiku831/Agentship/pull/3) 后，生产 Worker 与 Pages 均已同步至 `86986f7286a81b78dcbc8e3680207dceaf1ccdcb`。用户环境中的具体 ID、Webhook 签名及私有工单链接不提交。

| 项目 | 结果 |
| --- | --- |
| 本地工具 | Node 24.15.0、npm 11.12.1、Git 2.45.1、Codex 0.130.0、Wrangler 4.173.1。GitHub CLI 2.107.0 已用官方发布包校验后临时运行。 |
| GitHub 仓库 | `LoveMiku831/Agentship`，Actions 默认 `read`，创建 PR 开关开启。规则 30328229 对 main 要求 PR、解决讨论、分支同步和 GitHub Actions 的 test、mock-result、opencode-boundary。无绕过主体，禁止删除和强推。个人仓库不强制另一名审批人，必须由用户决定合并。 |
| GitHub Environments | `agentship-control` 和 `pages-production` 均只允许 `main`。内部令牌已随机生成，同步至 agentship-control 和 Worker。Pages 使用单独的部署凭据。 |
| GitHub 变量 | `AGENTSHIP_WORKER_URL`、`AGENTSHIP_PAGES_URL`、`AGENTSHIP_PAGES_PROJECT`、`CLOUDFLARE_ACCOUNT_ID` 均经 API 回读。已使用 pages-production 的 `CLOUDFLARE_API_TOKEN` 完成两次发布。 |
| GitHub 模型 Secrets | 已核实独立免费项目的 `GEMINI_FREE_API_KEY`。保留原有 `GEMINI_API_KEY`，两者不互相回退。模型目录可见，真实工具调用待验收。 |
| Linear | 已创建 `LM` 团队的 AgentShip 项目及 `ai-ready`、`ai-simple`、`ai-medium`、`ai-complex`，复用 `Todo` 和 `Done`。非敏感资源 ID 已存入 Git 忽略的 `services/dispatcher/.wrangler/linear-production.json`。 |
| Linear 运行环境 | 通过项目 URL 反查并验证八个 ID。`LINEAR_API_KEY` 和 `LINEAR_WEBHOOK_SECRET` 已入 Worker。产品单保留 Todo 和 ai-simple。越界验收单已验证去重及自动评论，已撤下触发标签。产品 PR、部署链接和 Done 回写待实测。 |
| Cloudflare | 专用 D1 agentship、Worker agentship-dispatcher 及 Pages 直传项目 agentship-microlearn。无 Git 自动构建，生产分支 main，由 GitHub Actions 发布。迁移前已记录 Time Travel 恢复点，五个迁移均已回读。Cron 为 `*/5 * * * *`，半小时观察窗口记录 3 次成功、0 次异常。 |
| Worker 运行环境 | 健康 200，无签名及未认证账本请求 401。真实 Linear 更新确认 HTTP 200。新 Worker 与 main 策略指纹均为 `1dcc762cf502600fe93590b48dd5a00977aaf270004b6e0f55b6b0172e1887dc`。专用 dispatch 令牌已验证读取目标工作流、PR 和 main，写权限待实际触发。 |

生产入口无付费 Mock 的结果见 [验收证据](../ACCEPTANCE.md)。授权与部署步骤见 [人工操作](../HUMAN_ACTIONS.md) 和 [配置指南](../setup.md)。
