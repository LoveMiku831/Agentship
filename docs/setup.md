# 配置与继续验收

先运行 `npm run setup:check`。已确认的缺项见 [外部配置预检](delivery/EXTERNAL_SETUP.md)。启动 mock 验收只需要安装依赖。

## 日常用 Linear 发需求

1. 确认接入和费用授权均已完成。在 LM 团队的 AgentShip 项目创建工单，先不加 `ai-ready`。仓库公开，标题、验收条件、代码及工作流产物可能公开。只写可公开的产品需求，绝不放凭据、客户资料或内部文档。
2. 写一个可验证的标题，例如「在课程详情显示阅读时间」。正文按下面四个二级标题填写。Scope 可以精确到一个允许的文件，也可以写产品源码目录。

```md
## Goal
进入课程详情后，在正文前看到预计阅读时间。

## Scope
apps/microlearn/src/

## Acceptance
- 阅读时间以整数分钟显示，最少 1 分钟。
- 不影响现有答题、返回及进度保存。

## Constraints
不增加依赖，不改变存储格式。
```

3. 局部修改选 `ai-simple`，跨文件交互选 `ai-medium`，复杂任务选 `ai-complex`。只加一种。未指定时按 medium。需要开始执行时将状态设为 `Todo`，最后加 `ai-ready`。涉及支付、凭据、工作流或生产数据的变更交维护者处理。
4. 从工单评论打开 Actions 和 PR。若出现 **Approve workflows to run**，先审查差异，再批准 CI。保护规则要求分支与 main 同步，且 `test`、`mock-result`、`opencode-boundary` 全部通过。检查验收条件后人工合并。[GitHub 对自动 PR 的处理](https://docs.github.com/en/actions/concepts/security/github_token)
5. 查看 Deploy MicroLearn to Pages 和工单的部署链接，核对 `/version.json` 的 `sha` 为该次发布的 main 提交。确认上线后，仍在 Todo 的工单才会改成 Done。若失败，先查评论里的错误码。移除再加同一标签不会重跑相同修订。发布故障只重试部署，避免重复计费。

## 重试失败的 Linear 工单

补丁只含可识别的空白问题时，验证器会在完成范围、文件类型和操作检查后报告 `QUALITY / whitespace`。修复从同一份补丁开始，受原有预算和修复次数限制。发布前必须通过 Git 空白检查及全部质量门禁。越界、冲突标记或无法识别的补丁错误仍会阻断。

根因修复合并到 main 后，确认工单内容未变，仍符合接单条件，并确认本次模型调用已获授权。打开 GitHub Actions 的 **Retry failed Linear job**，选择 main，填入上次 **AgentShip** 运行标题里的完整 `linear-<UUID>` 任务 ID。也可运行 `gh workflow run retry-linear.yml --ref main -f job_id=linear-<UUID>`，先替换占位符。

工作流核对 Worker 模型策略并提交一次真实重试。Worker 仅接受失败、预算阻断、取消或无改动的 Linear 任务，保留原记录，同一代只允许创建一个后继。成功入队后等待定时调度，在新任务中查看实际执行结果。不要重新运行旧的 Actions 任务。需求已变时按新修订接单，部署失败时单独重试部署。

## 本地 Worker

```sh
npm ci --ignore-scripts
npm run worker:migrate:local
npm run worker:dev
```

访问 `http://127.0.0.1:8787/health`，预期返回 `{"ok":true}`。需要在本地调用内部路由时，将自己的测试值放入被 Git 忽略的 `services/dispatcher/.dev.vars`。使用 `npm run test:integration` 可由 Miniflare 自动配置隔离测试数据库。

## GitHub

1. 在仓库 Actions General 启用 **Allow GitHub Actions to create and approve pull requests**。保留默认读取权限，并用 main 分支规则要求 PR 和 CI。产品 PR 可能需要人工批准 CI，然后由维护者人工合并。 [Actions 权限设置](https://github.com/LoveMiku831/Agentship/settings/actions)
2. 将已授权 API 项目密钥存入所选模型引用的仓库 Secret。本分支只选 `GEMINI_FREE_API_KEY`，对应未绑定结算的专用 Google AI Studio 项目。付费试运行需另外授权。 [仓库 Secrets](https://github.com/LoveMiku831/Agentship/settings/secrets/actions)
3. 创建 `agentship-control` Environment，其 Secret 为 `AGENTSHIP_INTERNAL_TOKEN`。生成随机值后通过 GitHub 和 Wrangler 分别设置同一值。创建 `pages-production` Environment，其 Secret 为具有已选账号 Pages Write 权限的 `CLOUDFLARE_API_TOKEN`。根据主分支保护设置限制两个环境。 [GitHub Environments](https://github.com/LoveMiku831/Agentship/settings/environments)
4. 在仓库 Variables 中填写 `AGENTSHIP_WORKER_URL`、`AGENTSHIP_PAGES_PROJECT`、`AGENTSHIP_PAGES_URL` 和 `CLOUDFLARE_ACCOUNT_ID`。Worker 与 Pages URL 使用直接访问的 HTTPS origin。生产 Pages 项目选择 Direct Upload、生产分支 main。 [仓库 Variables](https://github.com/LoveMiku831/Agentship/settings/variables/actions)

## Cloudflare

先核对 `npx --no-install wrangler whoami` 和账号。用 `npm run setup:cloudflare -- --dry-run` 获取准备命令，复用已有 D1 和 Pages 项目。仓库固定的 Wrangler 版本在创建全新项目时用 `pages project create … --force` 选择原生 Pages 直传。已存在的项目无需再创建。[Pages Direct Upload](https://developers.cloudflare.com/pages/how-to/use-direct-upload-with-continuous-integration/)

将 `CLOUDFLARE_ACCOUNT_ID`、`AGENTSHIP_D1_DATABASE_ID`、`AGENTSHIP_PAGES_URL` 和下节 Linear 配置放到本地环境，可另设 `AGENTSHIP_D1_DATABASE_NAME`、`AGENTSHIP_WORKER_NAME`。`npm run setup:cloudflare -- --prepare` 只写被忽略的 `services/dispatcher/.wrangler/production.json`。核对 D1 绑定、待执行 SQL、Time Travel 恢复点和 git 提交。仅从已审核的 main 运行 `npm run setup:cloudflare -- --apply`，它会重新生成配置、应用迁移并部署。已准备配置且没有待执行迁移时，可直接执行 `npx --no-install wrangler deploy --config services/dispatcher/.wrangler/production.json`。

内部令牌需安全随机生成，并以标准输入同步至 GitHub 的 agentship-control 环境及 Worker。两处已有配对令牌时不要重置。可在已登录 gh 和 Wrangler 的本地私有终端执行 `node scripts/setup-secrets.mjs --apply`，只补缺失的 GitHub dispatch、Linear、Pages 和签名密钥。留空跳过，默认不带参数只预览。工具不接收模型密钥，不复制管理员凭据，不创建 Webhook。令牌可读取资源不代表可以写入，须按真实动作验证写权限。

若单独轮换 Worker 凭据，可使用 Wrangler 的交互输入。

```sh
npx wrangler secret put AGENTSHIP_INTERNAL_TOKEN --config services/dispatcher/.wrangler/production.json
npx wrangler secret put GITHUB_DISPATCH_TOKEN --config services/dispatcher/.wrangler/production.json
npx wrangler secret put LINEAR_API_KEY --config services/dispatcher/.wrangler/production.json
npx wrangler secret put LINEAR_WEBHOOK_SECRET --config services/dispatcher/.wrangler/production.json
```

GitHub dispatch 凭据限定到 AgentShip 仓库，具有 Actions 读写、Contents 与 Pull requests 读权限。Pages 上传用独立的环境 token。确认 Worker 的 `/health` 成功后，从 main 手动运行 `mock`，留空 `job_id`。配置了 Worker URL 时，该流程验证环境令牌及策略一致性，不执行推理。也可在受保护环境中运行 `npm run smoke:live -- --check`。若已有安全注入的 Worker URL 和内部令牌，运行 `npm run report:cost -- --json` 查看账本。月度占用包含未结算部分，`weeklyUsd` 按最近七天建单时间分列已核实实付、费率估算、在途预留、未知费用占额。未知成本保持空值，不能按免费计算。

## Linear

运行 `npm run setup:linear -- --dry-run`。已有 API Key 时命令列出团队、工作流状态、匹配项目和标签 ID。也可从 Linear team 设置的 Workflow / Labels 与项目菜单复制 ID。配置下列 Worker 变量。

| 字段 | 作用 |
| --- | --- |
| `LINEAR_TEAM_ID` / `LINEAR_PROJECT_ID` | 允许接单的团队和项目 |
| `LINEAR_READY_STATE_ID` / `LINEAR_READY_LABEL_ID` | 实际 Ready 状态和 ai-ready 标签 |
| `LINEAR_SIMPLE_LABEL_ID` / `LINEAR_MEDIUM_LABEL_ID` / `LINEAR_COMPLEX_LABEL_ID` | 可选路由标签 |
| `LINEAR_DONE_STATE_ID` | 可选。部署确认且工单仍为 Ready 时的目标状态 |

在 Linear Webhooks 配置向 Worker 的 `/webhooks/linear` 发送 Issue 事件，复制该 webhook 的签名密钥至 Worker。用 `npm run smoke:live -- --case linear-progress` 输出示例，可保存为团队模板。试运行批准前把工单留在未就绪状态。 [Linear Webhooks](https://linear.app/developers/webhooks)

## 配置模型供应商

可信配置集中在 `config/policy.json`。现有 v1 OpenAI 配置可以自动读取并迁移。本次配置使用独立的 `gemini-free` 供应商。只有 main 和 Worker 均同步审核后的策略，才可以执行工单。

### 仅使用 Gemini 免费项目

- 在 [AI Studio 的项目页](https://aistudio.google.com/projects) 核对 AgentShip 仍为免费层级。每次轮换密钥都要确认其所属项目。已有付费项目的 `GEMINI_API_KEY` 与专用的 `GEMINI_FREE_API_KEY` 分开保存，活动路由只读取后者。密钥名不能检测 Google 项目之后的计费变更。若项目绑定结算、免费资格不明或限额耗尽，停止提交任务。
- simple 跳过规划。simple 和 medium 使用 Gemini 3.1 Flash-Lite 编码及第一次修复。medium 和 complex 的规划、复杂任务编码和修复、升级使用 Gemini 3.5 Flash-Lite。编码通过隔离 OpenCode，规划走 Google 官方兼容 Chat。不会自动切到另一个付费凭据。收到 HTTP 429 后本次代理不再访问上游。
- 到 [项目速率限制](https://aistudio.google.com/rate-limit) 查看当前限额。一次编码可能请求多次。免费层提交的内容可能用于改进 Google 产品，仅能处理可公开的产品需求和源码。[数据使用规则](https://ai.google.dev/gemini-api/terms)
- 预算控制仍启用。按 [Google 公布的标准价](https://ai.google.dev/gemini-api/docs/pricing) 计算等值估算，区分账单实付、费率估算、在途预留和未知占额。未核对账单时实付保留为空，不能用估算推断扣款。
- [兼容接口](https://ai.google.dev/gemini-api/docs/openai) 用于推理。配置了受信任本地凭据时可运行 `npm run models:list -- --provider gemini-free` 查询原生模型目录。GitHub 的 Secret 不能直接回读到本机。

### 模型配置命令

```sh
npm run setup:models
npm run setup:models -- --file ./my-policy.json
npm run setup:models -- --file ./my-policy.json --write
npm run models:list
npm run models:list -- --provider deepseek
npm run models:check -- --static
npm run models:check
npm run report:cost -- --json
```

向导只询问 Secret 名称。用户给出 API 返回或官方文档中的模型 ID，以及官方费率和核验日期。先预览再保存。文件模式默认预览，`--write` 保存审核后的政策。模型清单默认读取本地配置。指定 provider 后，在支持时请求 `GET /models`，仅验证目录访问。静态预检检查结构、路由、协议、执行器和费控。本地缺少 Secret 时，默认检查退出 1，可用 `setup:check` 检查 GitHub Secret 名称。

| 供应商 | Plan | Code / Repair | Secret 名称 |
| --- | --- | --- | --- |
| OpenAI | Responses，或显式配置 Chat | Codex 默认走官方 Responses。支持工具的 Chat 可配置 OpenCode | `OPENAI_API_KEY` |
| DeepSeek | 官方兼容 Chat，支持配置 DeepSeek 的 thinking、effort 和缓存用量格式 | 支持工具调用的 Chat 模型走 OpenCode | `DEEPSEEK_API_KEY` |
| Gemini 免费项目 | Google 官方 OpenAI 兼容 Chat | 工具调用由隔离 OpenCode 运行 | `GEMINI_FREE_API_KEY` |
| Gemini | Google 官方 OpenAI 兼容 Chat，按能力选择 JSON 和 reasoning 参数 | 支持工具调用的兼容模型走 OpenCode | `GEMINI_API_KEY` |
| 自定义 | 维护者指定 HTTPS Chat endpoint | 支持工具调用的兼容模型走 OpenCode | `CUSTOM_<NAME>_API_KEY` |
| Anthropic Claude | Chat 兼容层，按模型验证功能 | OpenCode 可配置，真实兼容性待验证 | `ANTHROPIC_API_KEY` |
| OpenRouter | Chat，可配置 OpenRouter reasoning | 具备工具调用能力的路由走 OpenCode | `OPENROUTER_API_KEY` |

支持矩阵描述协议和配置能力。实际账户模型、原生工具、限额、计费方式与兼容层表现需要真实验收。Anthropic 官方将其 OpenAI 兼容层主要定位为评估。 [DeepSeek Chat](https://api-docs.deepseek.com/api/create-chat-completion) · [Gemini OpenAI 兼容](https://ai.google.dev/gemini-api/docs/openai) · [Anthropic 兼容层](https://platform.claude.com/docs/en/cli-sdks-libraries/libraries/openai-sdk)

### 配置组合示例

表中的名称是配置别名。通过向导为新增别名填入账号实际可见的 Model ID 和已核实的价格。相同供应商可分别创建短时规划与长时编码别名。现有 `strong-plan`、`cheap` 与 `strong` 保持可用。

| 组合 | Plan | Code | Repair | Escalation |
| --- | --- | --- | --- | --- |
| 纯 OpenAI | `strong-plan` | `cheap` | `cheap` | `strong` |
| 纯 DeepSeek | `deepseek-plan` | `deepseek-code` | `deepseek-code` | `deepseek-code` |
| OpenAI 规划 + DeepSeek 编码 | `strong-plan` | `deepseek-code` | `deepseek-code` | `strong` |
| Gemini 规划 + OpenAI 编码 | `gemini-plan` | `cheap` | `cheap` | `strong` |
| 自定义 OpenAI-compatible | `compat-plan` | `compat-code` | `compat-code` | `compat-code` |

在 `defaults` 设置计划、编码、修复、升级别名。各 `budget.routes` 阶段的 `model` 可以覆盖默认值。删除对应 `model` 字段可回到默认选择，保留 `reserve`。simple 始终跳过规划。以下示例将 medium 的 Code 改为 DeepSeek，价格与 endpoint 仍由该模型引用的定义提供。

```json
{
  "model": "deepseek-code",
  "reserve": 310000
}
```

替换模型时先修改活动路由，再设置旧模型 `enabled: false`。使用自定义地址时，给它独立的 `CUSTOM_<NAME>_API_KEY`。官方密钥及其地址绑定由政策校验；Linear 工单无法修改它。真实 Key 存放在仓库 Secret 或本地受信任环境。代码 job 仅选择该阶段的 Secret，OpenCode 容器只持有本地转发标识。

审核政策并让 Worker 和 main 使用同一版本。对现有 D1 应用 `0005_model_policy.sql`，再从已审核的工作树运行 `npm run setup:cloudflare -- --apply`。批准小额付费后可执行 `npm run models:check -- --probe --allow-paid`，它从 main 提交现有 medium 试运行，使用 Worker 预留并可能产生待审候选 PR。常规预检和目录发现无需推理。

费用字段以每百万 token 的整型微美元记录费率。允许单列缓存写入费率，并标明推理已包含在输出或单独计价。超出配置计价区间、响应缺少用量或工具提前中止时，账本保留未知占额。每月提醒、停止额度和阶段预留仍由同一策略控制。

## 人工合并后继续验收

1. 合并实施 PR 后运行 `npm run setup:check` 和 `npm run report:cost -- --json`。运行 GitHub Actions 的 `mock` 模式可验证 Runner 的隔离门禁，无需模型调用。
2. 启用并批准小额真实调用后，在 main 手动运行 AgentShip 工作流，使用 `npm run smoke:live -- --case manual-title` 输出的字段。终端已登录 gh 时，可运行同一命令加 `--execute`。验证真实编码 run、候选 PR、CI 和 D1。
3. 使用 `npm run smoke:live -- --case linear-progress` 的内容建立 Linear 工单，加 `ai-ready` 并切换到配置的 Ready 状态。验证 webhook 到 PR 的路径和 Linear 评论。获得额外小额授权后可执行 `manual-plan`，覆盖真实跨文件规划。
4. 人工审核并合并其中一张产品 PR。在部署运行中确认站点和 `/version.json`，其 `sha` 应与这次发布的 main 提交一致。查看 Linear 评论的 PR 与 Pages URL，并在 [验收矩阵](ACCEPTANCE.md) 追加实际链接和运行 ID。

部署失败可在 main 重新运行 **Deploy MicroLearn to Pages**，再核对生产 SHA。需要回退时在 Pages 的 Deployments 中选中先前成功的生产部署并确认 Rollback。核对恢复后的 `version.json`。 [Cloudflare 回滚](https://developers.cloudflare.com/pages/configuration/rollbacks/)

费用对账由维护者在账单与阶段记录可对应时执行。核对 `model_usage` 的 `job_id`、`stage`、`attempt` 和原月份，填写整型微美元 `cost_microusd`、`cost_status='actual'` 和可追溯的 `usage_source`，再运行费用报告。无法对应的费用持续占额。
