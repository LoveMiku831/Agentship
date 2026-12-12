# 配置与继续验收

先运行 `npm run setup:check`。已确认的缺项见 [外部配置预检](delivery/EXTERNAL_SETUP.md)。启动 mock 验收只需要安装依赖。

## 本地 Worker

```sh
npm ci --ignore-scripts
npm run worker:migrate:local
npm run worker:dev
```

访问 `http://127.0.0.1:8787/health`，预期返回 `{"ok":true}`。需要在本地调用内部路由时，将自己的测试值放入被 Git 忽略的 `services/dispatcher/.dev.vars`。使用 `npm run test:integration` 可由 Miniflare 自动配置隔离测试数据库。

## GitHub

1. 在仓库 Actions General 启用 **Allow GitHub Actions to create and approve pull requests**。保留默认读取权限，并用 main 分支规则要求 PR 和 CI。产品 PR 可能需要人工批准 CI，然后由维护者人工合并。 [Actions 权限设置](https://github.com/LoveMiku831/Agentship/settings/actions)
2. 将已授权的 API 项目密钥保存为仓库 Secret `OPENAI_API_KEY`。确认 API 账户支持已选模型并批准试运行额度。 [仓库 Secrets](https://github.com/LoveMiku831/Agentship/settings/secrets/actions)
3. 创建 `agentship-control` Environment，其 Secret 为 `AGENTSHIP_INTERNAL_TOKEN`。生成随机值后通过 GitHub 和 Wrangler 分别设置同一值。创建 `pages-production` Environment，其 Secret 为具有已选账号 Pages Write 权限的 `CLOUDFLARE_API_TOKEN`。根据主分支保护设置限制两个环境。 [GitHub Environments](https://github.com/LoveMiku831/Agentship/settings/environments)
4. 在仓库 Variables 中填写 `AGENTSHIP_WORKER_URL`、`AGENTSHIP_PAGES_PROJECT`、`AGENTSHIP_PAGES_URL` 和 `CLOUDFLARE_ACCOUNT_ID`。Worker 与 Pages URL 使用直接访问的 HTTPS origin。生产 Pages 项目选择 Direct Upload、生产分支 main。 [仓库 Variables](https://github.com/LoveMiku831/Agentship/settings/variables/actions)

## Cloudflare

先在授权账号中运行 `wrangler login`。用 `npm run setup:cloudflare -- --dry-run` 获取准备命令，选择已有或获准创建的 D1 和 Pages 项目。将 `CLOUDFLARE_ACCOUNT_ID`、`AGENTSHIP_D1_DATABASE_ID`、`AGENTSHIP_PAGES_URL` 和下节 Linear 配置复制到本地环境；可设置 `AGENTSHIP_D1_DATABASE_NAME`、`AGENTSHIP_WORKER_NAME`。执行 `npm run setup:cloudflare -- --apply` 会应用远端迁移并发布所选 Worker，生成被忽略的 `services/dispatcher/.wrangler/production.json`。 [Pages Direct Upload](https://developers.cloudflare.com/pages/how-to/use-direct-upload-with-continuous-integration/)

依次通过终端隐式输入 Worker 的回调、dispatch 和 Linear 密钥。

```sh
npx wrangler secret put AGENTSHIP_INTERNAL_TOKEN --config services/dispatcher/.wrangler/production.json
npx wrangler secret put GITHUB_DISPATCH_TOKEN --config services/dispatcher/.wrangler/production.json
npx wrangler secret put LINEAR_API_KEY --config services/dispatcher/.wrangler/production.json
npx wrangler secret put LINEAR_WEBHOOK_SECRET --config services/dispatcher/.wrangler/production.json
```

GitHub dispatch 凭据限定到 AgentShip 仓库，具有 Actions 读写、Contents 与 Pull requests 读权限。确认 Worker 的 `/health` 成功，导出 `AGENTSHIP_WORKER_URL` 和受保护的 `AGENTSHIP_INTERNAL_TOKEN` 后运行 `npm run report:cost -- --json` 核实账本访问。Pages 上传用独立的环境 token。

## Linear

运行 `npm run setup:linear -- --dry-run`。已有 API Key 时命令列出团队、工作流状态、匹配项目和标签 ID。也可从 Linear team 设置的 Workflow / Labels 与项目菜单复制 ID。配置下列 Worker 变量。

| 字段 | 作用 |
| --- | --- |
| `LINEAR_TEAM_ID` / `LINEAR_PROJECT_ID` | 允许接单的团队和项目 |
| `LINEAR_READY_STATE_ID` / `LINEAR_READY_LABEL_ID` | 实际 Ready 状态和 ai-ready 标签 |
| `LINEAR_SIMPLE_LABEL_ID` / `LINEAR_MEDIUM_LABEL_ID` / `LINEAR_COMPLEX_LABEL_ID` | 可选路由标签 |
| `LINEAR_DONE_STATE_ID` | 可选。部署确认且工单仍为 Ready 时的目标状态 |

在 Linear Webhooks 配置向 Worker 的 `/webhooks/linear` 发送 Issue 事件，复制该 webhook 的签名密钥至 Worker。用 `npm run smoke:live -- --case linear-progress` 输出示例，可保存为团队模板。试运行批准前把工单留在未就绪状态。 [Linear Webhooks](https://linear.app/developers/webhooks)

## 人工合并后继续验收

1. 合并实施 PR 后运行 `npm run setup:check` 和 `npm run report:cost -- --json`。运行 GitHub Actions 的 `mock` 模式可验证 Runner 的隔离门禁，无需模型调用。
2. 启用并批准小额真实调用后，在 main 手动运行 AgentShip 工作流，使用 `npm run smoke:live -- --case manual-title` 输出的字段。终端已登录 gh 时，可运行同一命令加 `--execute`。验证真实 Codex run、候选 PR、CI 和 D1。
3. 使用 `npm run smoke:live -- --case linear-progress` 的内容建立 Linear 工单，加 `ai-ready` 并切换到配置的 Ready 状态。验证 webhook 到 PR 的路径和 Linear 评论。获得额外小额授权后可执行 `manual-plan`，覆盖真实跨文件规划。
4. 人工审核并合并其中一张产品 PR。在部署运行中确认站点和 `/version.json`，其 `sha` 应与这次发布的 main 提交一致。查看 Linear 评论的 PR 与 Pages URL，并在 [验收矩阵](ACCEPTANCE.md) 追加实际链接和运行 ID。

部署失败可在 main 重新运行 **Deploy MicroLearn to Pages**，再核对生产 SHA。需要回退时在 Pages 的 Deployments 中选中先前成功的生产部署并确认 Rollback。核对恢复后的 `version.json`。 [Cloudflare 回滚](https://developers.cloudflare.com/pages/configuration/rollbacks/)

费用对账由维护者在账单与阶段记录可对应时执行。核对 `model_usage` 的 `job_id`、`stage`、`attempt` 和原月份，填写整型微美元 `cost_microusd`、`cost_status='actual'` 和可追溯的 `usage_source`，再运行费用报告。无法对应的费用持续占额。
