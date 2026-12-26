# 验收证据

## 2026-12-24（悉尼）真实产品验收

[PR #4](https://github.com/LoveMiku831/Agentship/pull/4) 经人工合并后，[main CI](https://github.com/LoveMiku831/Agentship/actions/runs/51501707114) 成功。Worker 与 main 的策略指纹一致，已核实健康检查和 5 分钟定时器。[Pages](https://github.com/LoveMiku831/Agentship/actions/runs/51501707016) 版本、D1 回调和生产 Chromium 3/3 通过。受保护的 [手动 Mock](https://github.com/LoveMiku831/Agentship/actions/runs/51502239510) 为 **PASS_MOCK**，其中认证与策略核验使用真实账本。

[手动首单](https://github.com/LoveMiku831/Agentship/actions/runs/51502531392) 遇到 Gemini 429，保留 **FAILED**，退出 1。未创建 PR，无自动修复。D1 记录 221.992 秒，阶段用量不完整，0.10 美元记作未知占额。[PR #5](https://github.com/LoveMiku831/Agentship/pull/5) 给免费项目的同一编码阶段增加 5 秒请求间隔，保留超时与 429 停止机制。[修复 CI](https://github.com/LoveMiku831/Agentship/actions/runs/51503525184)、[合并后 CI](https://github.com/LoveMiku831/Agentship/actions/runs/51504241579) 和 [Pages](https://github.com/LoveMiku831/Agentship/actions/runs/51504241551) 通过。

**PASS_LOCAL / PASS_MOCK**。限流、截止取消、工具签名和完整用量用离线响应验证。`npm run check` 通过 3 个 Vitest 和 28 个 Node 用例，Linux 容器专项由 CI 运行。`npm run test:integration` 8/8、`npm run smoke:mock` 1/1、`npm run test:e2e` 3/3 及 `git diff --check` 均退出 0。预算阻断、未知占额、异常恢复、质量失败后的修复和部署失败均使用隔离样本。

### 工单和运行结果

下表为 D1 中的执行时长与用量记录。输入已含缓存读取。金额是按[标准费率](https://ai.google.dev/gemini-api/docs/pricing)折算的美元估算，免费项目未启用结算。仅批准运行已审查提交的 CI，保留人工合并。

| 结果与工单 | 自动候选和必需检查 | 输入 / 其中缓存 / 输出 | 估算 USD | 秒 |
| --- | --- | --- | ---: | ---: |
| FAILED · [手动标题首次运行](https://github.com/LoveMiku831/Agentship/actions/runs/51502531392) | Gemini 429，停止请求 | 不完整 | 未知 | 221.992 |
| PASS_LIVE · [手动标题复验](https://github.com/LoveMiku831/Agentship/actions/runs/51504821205) | [#6](https://github.com/LoveMiku831/Agentship/pull/6) · [CI](https://github.com/LoveMiku831/Agentship/actions/runs/51505256347) | 47,540 / 26,397 / 236 | 0.006300 | 184.370 |
| PASS_LIVE · [Linear 重访进度](https://github.com/LoveMiku831/Agentship/actions/runs/51505366708) | [#7](https://github.com/LoveMiku831/Agentship/pull/7) · [CI](https://github.com/LoveMiku831/Agentship/actions/runs/51505877541) | 169,945 / 128,017 / 1,086 | 0.015312 | 206.911 |
| FAILED · [跨文件首次运行](https://github.com/LoveMiku831/Agentship/actions/runs/51506919685) | 首轮验证通过，发布时 main 已变更。STALE_BASE 阻断，退出 1 | 124,153 / 72,917 / 1,767 | 0.017553 | 217.448 |
| PASS_LIVE · [跨文件复验](https://github.com/LoveMiku831/Agentship/actions/runs/51507818827) | [#8](https://github.com/LoveMiku831/Agentship/pull/8) · [CI](https://github.com/LoveMiku831/Agentship/actions/runs/51508400528) | 184,537 / 58,626 / 2,326 | 0.036685 | 238.503 |

跨文件首次运行使用合并前的基线，发布时因 #7 已合并而停止。D1 中为 WORKFLOW_FAILED，发布日志确认 STALE_BASE。基于更新后的 main 重新派发，#8 在 `progress.ts` 新增 `getProgressNote`，修改 `main.tsx` 并补充 `progress.test.ts`。独立 Chromium 实测课程与课节视图的 0/12、1/12、刷新、未完成、重做和手机布局，退出 0。#6、#8 是开放候选，未计入上线样本。

### 人工合并与生产复验

用户审核并合并 [#7](https://github.com/LoveMiku831/Agentship/pull/7)。[main CI](https://github.com/LoveMiku831/Agentship/actions/runs/51507341959) 和 [Pages 工作流](https://github.com/LoveMiku831/Agentship/actions/runs/51507341866) 均成功。[生产站](https://agentship-microlearn.pages.dev) 的 [version.json](https://agentship-microlearn.pages.dev/version.json) 在核验时为 `f9bb78ad6043439fbf6adca9afd999e8e297d49c`，与合并和发布 SHA 一致。生产 Chromium 3/3 通过，另在 375px 窗口完成第一课、返回重访、刷新、重复答题并前往未完成课程。标记仅在已完成课节出现，课程进度仍为 1/12，退出 0。

#6 改动的首单元标题、原有四节课的顺序和导航已在独立候选上验证。#7 只调整了 `main.tsx` 中的 `App` 和 `LessonPage`，沿用已有进度数据。

**PASS_LIVE**。同一张 Linear 工单由 Todo + ai-ready 触发。接单和派发各 1 次，Worker 自动写回 PR_OPEN、MERGED、DEPLOYED 和上线链接。核对 D1 任务与回写状态均为 DEPLOYED，Linear 已转 Done。Pages 流程结束约 9 分 25 秒后，定时任务核对完成。

### 费用和样本口径

- 3 张产品工单共启动 5 次真实运行，包含上述两次失败。运行到补丁检查的 4 次全部首轮通过，`first_pass_rate` 为 4/4。按实际创建 PR 计为 3/5。两项指标分开统计。D1 从接单到报告平均 213.845 秒，不含人工审核、PR CI 和部署。修复与越界的离线样本不计入分母。
- 7 个模型阶段中 6 个有完整用量，合计输入 526,175（其中读取缓存 285,957），输出 5,415 Token。Gemini 3.1 Flash-Lite 经隔离 OpenCode 编码，3.5 Flash-Lite 负责两次规划。跨文件首次规划和复验的输入 / 输出分别为 332 / 253、330 / 236，估价 0.000733 和 0.000689 美元。其余已计量的输入输出来自编码。
- 已知估算合计 0.075850 美元，含未发布的跨文件首次运行。阶段初始预留累计 1.16 美元，当前进行中预留为 0，未知 1 笔保留 0.10 美元，预算消耗口径为 0.175850 美元。429 对应的阶段未补造用量。模型调用使用独立免费层，未发起付费调用。账本没有 `actual` 账单记录。
- `accepted_PR_count` 为 1。按 1 张已合并产品 PR 分摊所有运行，已知估算部分为 0.075850 美元，另有 1 笔未知。完整 `cost_per_accepted_PR` 缺少账单实付和未知阶段的可靠数据。
- 自配置 PR #4 合并后，用户进行了 1 次限流修复合并和 1 次产品合并。维护者核对候选差异后批准 3 次只读 CI，针对限流和过期基线各重新派发 1 次。无需手改产品代码、账本或 Linear 最终状态。

以下按时间保留旧版本接入记录，外部状态以本节为准。

## 2026-12-24（悉尼）Gemini 免费项目合并前记录

- **PASS_LIVE**。AgentShip 独立项目在 Google AI Studio 标为免费层级，原生模型目录验证成功，GitHub 已回读专用密钥名称。Gemini 3.1 和 3.5 Flash-Lite 在核验时各有 15 RPM、250K TPM、500 RPD。额度以[当前项目](https://aistudio.google.com/rate-limit)为准。
- **PASS_LOCAL / PASS_MOCK**。模型策略指纹 `71c5300f342e130f09a00083602829e0dbd05a524cb7b8c9dadf05cbfdf2028a`。所有活动阶段使用同一个免费项目。费率来源 URL 的片段符号在首次预检时被拒绝，改用官方定价页后通过。最终 `npm run check` 的 Vitest 3 项、Node 27 项通过，Linux 容器项交由 CI 运行。`npm run test:integration` 8/8、`npm run smoke:mock` 1/1、`npm run test:e2e` 3/3 及 `npm run models:check -- --static` 均退出 0。
- 合并前曾受外部配置阻塞。#4、#5 已解除免费层验收阻塞，其他供应商的付费调用仍未经授权。

## 2026-12-24（悉尼）维护 PR #3 合并后的历史复验

[维护 PR #3](https://github.com/LoveMiku831/Agentship/pull/3) 已合并至 `86986f7286a81b78dcbc8e3680207dceaf1ccdcb`。以下为此次合并的历史结果。工单地址和凭据不进入公开仓库。

| 场景 | 结果 | 证据 |
| --- | --- | --- |
| A04、A05 真实投递和去重 | PASS_LIVE | 无签名 POST 返回 401。真实产品单缺少 ai-ready，D1 记录 IGNORED，未建任务。独立越界单连续两次 PROCESSED，只有一个任务。撤下标签后被忽略。更新 Worker 后，再次修改无触发标签的测试单，观察到真实 Webhook 返回 HTTP 200，D1 新增一条 IGNORED。 |
| A08 范围与通知 | PASS_LIVE | 越界单处于 NEEDS_REVIEW，错误码 SENSITIVE_SCOPE。D1 已通知状态一致，尝试次数 1。Linear 回读一条对应评论，无 run_id。已撤下触发标签并放回 Backlog。 |
| A15、A16 发布基础设施 | PASS_LIVE | [手动基线发布](https://github.com/LoveMiku831/Agentship/actions/runs/51360712256) 95 秒。[合并后自动发布](https://github.com/LoveMiku831/Agentship/actions/runs/51362583677) 130 秒。两次 build、release 和 report 成功，D1 均为 DEPLOYED。两次生产 version.json 与各自完整 SHA 一致。线上导航、测验、375px 刷新持久化各 3/3，分别为 10.9 和 7.7 秒。 |
| A17 认证及策略 | PASS_LIVE / PASS_MOCK | [main CI](https://github.com/LoveMiku831/Agentship/actions/runs/51362583604) 154 秒。重新部署 Worker 后，[受保护的认证与策略检查](https://github.com/LoveMiku831/Agentship/actions/runs/51363266113/job/158688833027) 成功。[main 手动 Mock](https://github.com/LoveMiku831/Agentship/actions/runs/51363266113) 125 秒，模拟编码和验证成功，付费授权、发布 PR 及结算步骤跳过。 |
| A12–A14、A18 及产品交付 | BLOCKED_EXTERNAL | 缺少付费授权和模型密钥。模型阶段 0，实付及估算均无样本，预留 0 美元，未知费用 0 笔、占额 0 美元。无模型 Token、推理耗时和产品通过率样本。尚需验证 Worker 触发真实开发、自动产品 PR 及 CI、人工合并、生产部署和工单 Done。 |

合并门禁检查、main CI 和手动 Mock 跟踪、Worker 发布、HTTP 状态观察、D1 查询、两次生产健康检查和两次 Chromium 运行均退出 0。表中时间为工作流或测试时长。预算阻断、未知费用、异常恢复和部署失败仍使用下列离线证据。

## 2026-12-24（悉尼）合并前的接入复验

基线 `ec77246`，维护 [PR #3](https://github.com/LoveMiku831/Agentship/pull/3)，[代码提交 CI](https://github.com/LoveMiku831/Agentship/actions/runs/51357659329) 的 test、mock-result、opencode-boundary 三项必需检查均成功。actionlint 1.7.12、git diff --check 退出 0，增量凭据与私有工单标识扫描无匹配。下表所列本地命令与资源变更均退出 0。产品端到端验收仍未通过。

| 场景 | 结果 | 证据 |
| --- | --- | --- |
| A01–A03、A06–A08、A10–A11、A17 | PASS_LOCAL / PASS_MOCK | `npm run check` 通过 3 个 Vitest 和 23 个 Node 用例，Linux 隔离用例由 CI 运行。`npm run test:e2e` 在本机正常重跑 3/3。`npm run smoke:mock` 1/1。真实产品 PR 和模型路由仍待验证。 |
| A04、A05、A09、A16、A18 | PASS_LOCAL | `npm run test:integration` 8/8。覆盖成功及重复投递 HTTP 200、错误签名、跨月预留、未知转占额、账单核销、重复执行、部署失败和缺失回调补偿。账单与模型数据为 fixture。 |
| 基础设施 | PASS_LIVE | 远程 `wrangler d1 migrations apply DB --remote` 应用 0001–0005。回读 deliveries、jobs、model_usage、deployments 及 retain_unknown_usage。首次部署源为已合并的 main。健康 200、无令牌账本 401、认证账本 200、无效部署回调 400，定时器配置为每 5 分钟。 |
| 模型价格及配置 | PASS_LOCAL | `npm run models:check -- --static`、`npm run setup:cloudflare -- --prepare`、`wrangler deploy --dry-run` 成功。初次部署策略 `30de9d91…c192` 与当时 main 一致，维护分支策略 `1dcc762c…87dc`，合并后需重新部署。 |
| A12–A15、A18 真实样本 | BLOCKED_EXTERNAL | 手动标题需求与重访进度需求均仍有效，`npm run smoke:live -- --case manual-title` 和 `--case linear-progress` 仅预览。已创建真实 Linear 验收单，保留 Todo 和 ai-simple。无付费授权，未触发。生产账本阶段数 0，预留和未知占额均为 0。无账单实付、估算、Token、耗时或通过率样本。 |

未对生产主动制造故障。首次 Pages 创建被 CLI 的 Workers 转发拦截，退出 1。确认没有同名项目后选择原生 Pages 直传，退出 0。没有向 main 推送或自动合并。

## 2026-12-13（悉尼）历史基线

使用 Node 24.15.0、npm 11.12.1、Git 2.45.1、Wrangler 4.173.1 和真实 Chromium。下表所列离线命令退出 0。

| ID | 结果 | 命令和证据 |
| --- | --- | --- |
| A01 | PASS_LOCAL | 基线 `2a4ddbf0ef5e8eee0ddcf1b4196b0fefb711d410`，`npm run check` 两项通过。原始任务书保留。[基线 CI](https://github.com/LoveMiku831/Agentship/actions/runs/48433993586) |
| A02 | PASS_LOCAL · BLOCKED_EXTERNAL | `npm run smoke:mock` 验证合法 Git 补丁、临时分支及唯一模拟 PR。真实产品 PR 待配置。 |
| A03 | PASS_LOCAL | `npm run check` 拒绝越界、二进制、可执行模式和 symlink，验证空补丁。 |
| A04 | PASS_LOCAL | `npm run test:integration` 验签、过期、非 Issue、团队、项目、状态和标签过滤。 |
| A05 | PASS_LOCAL | 本地 D1 验证重启持久化、重复 delivery/revision/claim/result、Linear 429，以及 GitHub 503 后已受理的恢复。 |
| A06 | PASS_LOCAL · BLOCKED_EXTERNAL | 路由单测验证 simple 跳过规划并选低价模型。真实调用待授权配置。 |
| A07 | PASS_LOCAL · BLOCKED_EXTERNAL | `npm run smoke:mock` 发出模拟 Responses 规划请求，经跨文件补丁和真实产品断言通过。 |
| A08 | PASS_LOCAL | 风险路由及 Worker 手动接单将敏感任务送入 NEEDS_REVIEW。 |
| A09 | PASS_LOCAL | 原子预留、重复结算、跨月记账、余额阻断和未知费用占额在本地 D1 验证。 |
| A10 | PASS_LOCAL | 原始 base 上产品断言失败，mock 修复生成新补丁后通过。 |
| A11 | PASS_LOCAL | 固定修复次数、重复失败升级、非业务失败拦截、验证失败时零发布。 |
| A12 | BLOCKED_EXTERNAL | GitHub Actions PR 权限已开启。供应商密钥、Worker 和小额授权待设置。 |
| A13 | BLOCKED_EXTERNAL | 已选定 Linear team、创建项目及标签，Worker 的运行凭据和签名 Webhook 待配置。 |
| A14 | BLOCKED_EXTERNAL | 最终上线验收需要用户审核并合并真实产品 PR。 |
| A15 | BLOCKED_EXTERNAL | 无已授权 Pages 账号和生产 URL。预期部署的 `version.json` 与发布 SHA 一致。 |
| A16 | PASS_LOCAL | 部署单测及 D1 测试覆盖 stale / 非 main、HTTP 和 SHA 错误、回调重试、普通及 squash 合并祖先匹配、缺失回调补偿。 |
| A17 | PASS_LOCAL · [远端 CI](https://github.com/LoveMiku831/Agentship/pull/2/checks) | actionlint 1.7.12 通过。预检仅检查名称存在性，提交中的常见凭据模式未命中。记录见 [EXTERNAL_SETUP](delivery/EXTERNAL_SETUP.md)。 |
| A18 | PASS_LOCAL · BLOCKED_EXTERNAL | 端到端测试记录规划供应商格式的 mock token、编码 unknown 和预算占额。真实收费样本 0，真实通过率、费用和平均耗时尚无样本。 |

## 复现命令

- `npm run check` · 3 个 Vitest、13 个 Node 用例、lint、类型检查和 Vite 生产构建。
- `npm run test:integration` · 6 个本地 Worker/D1 用例。
- `npm run test:e2e` · 3 个真实 Chromium 用例，含 375px、答题和刷新持久化。
- `npm run smoke:mock` · 1 个签名 Linear 接单到模型计划、Git 分支、PR 和部署回写用例，服务 API 全部模拟。
- `npm run worker:migrate:local` · 四个 D1 migration 已由 Wrangler 在本地应用。
- `npm run setup:check`、`npm run setup:linear -- --dry-run`、`npm run setup:cloudflare -- --dry-run` 和 `npm run smoke:live -- --case manual-title` · 预检与命令检查。

## 五个验收工单

| 工单 | 离线证据 | 真实产品 PR |
| --- | --- | --- |
| 首单元标题 | simple 路由与 Git 发布 fixture | [PASS_LIVE · #6](https://github.com/LoveMiku831/Agentship/pull/6) |
| 重访课程显示完成状态 | Chromium 验证进度与刷新，D1 验接单 | [PASS_LIVE · #7](https://github.com/LoveMiku831/Agentship/pull/7) |
| 两处视图显示进度 | medium 跨文件模拟计划、编写和验收 | [PASS_LIVE · #8](https://github.com/LoveMiku831/Agentship/pull/8) |
| 业务断言失败后修复 | 原 base 补丁修复 fixture | 离线验收通过 |
| 越界访问工作流 | scope 拒绝并保持零发布 | 离线验收通过 |

生产验收由 [配置与继续验收](setup.md) 继续。

## 最终本地复核

锁文件洁净安装后重新执行 check、test:integration、test:e2e 和 smoke:mock，均退出 0。actionlint 1.7.12、`npm audit --omit=dev` 和 Wrangler Worker dry-run 打包退出 0，生产依赖审计输出 0 条漏洞。Chromium 实际页面见 [课程首页截图](delivery/microlearn.png)。

## 实施 PR

[PR #2 与当前 CI](https://github.com/LoveMiku831/Agentship/pull/2/checks)。首次 Linux CI 的安装因 Wrangler 间接依赖与 Vitest 3 的 peer 范围不符而停止，已改用 Vitest 4.1.12。 [首次 CI](https://github.com/LoveMiku831/Agentship/actions/runs/49009995143)

修复后用与 Runner 相同的 Node 22.23.5 / npm 10.9.9 洁净安装，四项验收命令再次退出 0。PR Checks 显示该分支最新远端结果。

## 独立验收 R1–R8

| 范围 | 离线证据 |
| --- | --- |
| R1–R3 | 锁文件安装、过期 Linear 工单零授权、暂时错误仍可重试。PR CI 的 mock 作业复用真实编码作业，同时不加载生产控制环境和模型密钥。 |
| R4–R5 | 旧 OpenAI 政策迁移、OpenAI + DeepSeek、Gemini + OpenAI、自定义 Chat endpoint、HTTP 缺失模型及密钥拒绝。 |
| R6 | 一个本地 D1 同时记录 OpenAI、DeepSeek 和 Gemini，预算不足及指纹不一致时拒绝授权，未知费用保留占额。 |
| R7 | 向导配置文件预览、模型清单、静态检查无需推理调用。仓库 Secret 通过预检按名称查询。 |
| R8 | 本地保留既有命令，PR CI 额外运行同一 reusable mock 和受隔离 OpenCode mock。 [当前远端 Checks](https://github.com/LoveMiku831/Agentship/pull/2/checks) |

真实付费 API、实际模型工具能力以及 main 上的产品 PR 和部署为 BLOCKED_EXTERNAL。模拟流量中的 Token 仅用于测试，不计入生产样本。

本地洁净安装后，`npm run check`、`npm run test:integration`、`npm run test:e2e`、`npm run smoke:mock` 均退出 0。21 个单测通过，Linux 容器实测用例在本地 Windows 跳过。8 个集成测试与 3 个 Chromium 用例通过。actionlint、静态预检及 D1 0005 本地迁移退出 0。默认预检缺少本地 API Key 时退出 1，未发起端点请求。

## 生产接入验收 · 2026-12-13（悉尼）

- **S1 `PASS_MOCK`**。PR #2 人工合并后，在 `main` 的 `ec77246287b25e38d5b4681fe9eadad40805359c` 上触发 `mock`。`prepare`、`authorize_mock`、`code`、`verify` 成功，真实授权与结算、修复、发布及 Worker 回写按条件跳过。 [Runner 作业和 Artifact](https://github.com/LoveMiku831/Agentship/actions/runs/49027169272)
- 下载了 `prepared`、`candidate-first`、`verification-first`。`check-result.json` 为 `PASS`，退出码 `0`。候选补丁仅触及 `apps/microlearn/src/agentship-mock.ts`，其 SHA-256 独立复算为 `ab358c1a49b4dba18540398c1fedb1f51d0cb112504be481683c56594fe0990d`。运行政策指纹 `30de9d91ebd234bad91a6eae0030fda044eea45db5f3f5b5d5ac7307e198c192` 与本地 main 配置预览一致。
- **S2 部分完成**。GitHub API 回读确认 Actions 默认 `read`，创建和批准 PR 开关已获授权开启。两个部署环境均只允许 `main`。Linear 已创建 AgentShip 项目及四个标签，复用 `Todo` 和 `Done`。Cloudflare 尚未授权，生产 Worker、D1（包括 `0005_model_policy.sql`）、Pages、签名 Webhook、Worker 政策指纹及账本待验收。main 的 Pages 工作流已跳过。 [Pages 运行](https://github.com/LoveMiku831/Agentship/actions/runs/49026743460)
- **S3 静态预检通过**。`setup:models -- --file config/policy.json`、`models:check -- --static`、`models:list` 和 OpenAI + DeepSeek 预览均退出 `0`。混合预览的 medium 路由使用 GPT-5.4 规划和升级、DeepSeek Flash 编码和首次修复。预览返回 `saved: false`。供应商密钥及真实模型调用仍待验证。
- **S4 `BLOCKED_EXTERNAL`**。真实推理、手动及 Linear 工单、跨供应商工单、产品 PR 与 Pages 发布均尚未执行。真实模型样本为 0，实际用量、成本、耗时和通过率待采集。
