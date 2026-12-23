# 外部配置预检

2026-12-24（悉尼）接入检查点。首次生产部署采用已人工合并的 `ec77246287b25e38d5b4681fe9eadad40805359c`。用户环境中的具体 ID、Webhook 签名及私有工单链接不提交。

| 项目 | 结果 |
| --- | --- |
| 本地工具 | Node 24.15.0、npm 11.12.1、Git 2.45.1、Codex 0.130.0、Wrangler 4.173.1。GitHub CLI 2.107.0 已用官方发布包校验后临时运行。 |
| GitHub 仓库 | `LoveMiku831/Agentship`，Actions 默认 `read`，创建 PR 开关开启。规则 30328229 对 main 要求 PR、解决讨论、分支同步和 GitHub Actions 的 test、mock-result、opencode-boundary。无绕过主体，禁止删除和强推。个人仓库不强制另一名审批人，必须由用户决定合并。 |
| GitHub Environments | `agentship-control` 和 `pages-production` 均只允许 `main`。内部令牌已随机生成，同步至 agentship-control 和 Worker。Pages 使用单独的部署凭据。 |
| GitHub 变量 | `AGENTSHIP_WORKER_URL`、`AGENTSHIP_PAGES_URL`、`CLOUDFLARE_ACCOUNT_ID` 均经 API 回读。启用上传前核对 pages-production 的 `CLOUDFLARE_API_TOKEN` 和 `AGENTSHIP_PAGES_PROJECT`。 |
| GitHub 模型 Secrets | 当前仓库没有模型密钥，待选定供应商后录入。 |
| Linear | 已创建 `LM` 团队的 AgentShip 项目及 `ai-ready`、`ai-simple`、`ai-medium`、`ai-complex`，复用 `Todo` 和 `Done`。非敏感资源 ID 已存入 Git 忽略的 `services/dispatcher/.wrangler/linear-production.json`。 |
| Linear 运行环境 | 通过项目 URL 反查并验证八个 ID，保留本机已核实的配置。已建立一张验收单并回读 Todo、ai-simple，未设置 ai-ready。`LINEAR_API_KEY` 已入 Worker，评论和状态更新待真实验证。 |
| Cloudflare | Wrangler 登录已核实。新建专用 D1 agentship、Worker agentship-dispatcher 及 Pages 直传项目 agentship-microlearn。无 Git 自动构建，生产分支 main。迁移前已记录 Time Travel 恢复点，五个迁移均已回读。Cron 注册为 `*/5 * * * *`，实际执行需从状态变更验证。 |
| Worker 运行环境 | 健康、认证账本、main 策略指纹一致性通过。专用 dispatch 令牌已验证读取目标工作流、PR 和 main，写权限待实际触发。首个上线版本对成功 Webhook 返回 202，修正为 200 的版本见 [PR #3](https://github.com/LoveMiku831/Agentship/pull/3)。 |

生产入口无付费 Mock 的结果见 [验收证据](../ACCEPTANCE.md)。授权与部署步骤见 [人工操作](../HUMAN_ACTIONS.md) 和 [配置指南](../setup.md)。
