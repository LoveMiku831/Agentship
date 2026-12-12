# 人工操作

实施 PR #2 已人工合并，main 的无付费 Mock 已通过。GitHub 的创建及批准 PR 开关已开启，两个部署环境均限制为 `main`。生产接入当前为 `BLOCKED_EXTERNAL`。 [主入口运行记录](https://github.com/LoveMiku831/Agentship/actions/runs/49027169272)

1. Cloudflare 账号可授权时，在项目终端执行 `npx --no-install wrangler login`，在浏览器选择 AgentShip 使用的账号。账号授权后可继续初始化或复用 Worker、D1 和 Pages，应用生产迁移。 [Wrangler 登录](https://developers.cloudflare.com/workers/wrangler/commands/general/#login)
2. 通过平台设置或受信任终端提供生产凭据。GitHub dispatch token 仅限 AgentShip 仓库，授予 Actions 读写、Contents 和 Pull requests 读权限。Pages token 使用目标账号的 Pages Write 权限，存入 `pages-production` 环境的 `CLOUDFLARE_API_TOKEN`。Linear 运行密钥使用 `LM` 团队权限，允许接单读取、评论及部署后的状态更新。Worker URL 可用后，为 `LM` 团队创建 Issue Webhook，目标为 Worker 的 `/webhooks/linear`，并通过 Wrangler 设置签名密钥。 [GitHub 令牌创建](https://github.com/settings/personal-access-tokens/new) · [GitHub 环境](https://github.com/LoveMiku831/Agentship/settings/environments) · [Linear 权限](https://linear.app/docs/security-and-access) · [Linear Webhook](https://linear.app/developers/webhooks)
3. 选定实际可用的 API 供应商及模型，通过仓库 Actions Secrets 保存选定路由使用的密钥。若采用新政策，先人工审核发布，再核对 Worker 与 main 的政策指纹、Worker 健康及账本。准备完毕后，明确批准小额试运行的最高预算。 [GitHub 仓库 Secrets](https://github.com/LoveMiku831/Agentship/settings/secrets/actions)
4. 审核真实工单生成的产品 PR，人工合并其中一张通过验证的 PR。核对 Pages 的 `/version.json` 与实际发布的 main SHA，以及对应 Linear 工单的部署回写。

具体参数和验证命令见 [配置与继续验收](setup.md)。
