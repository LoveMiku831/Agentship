# AgentShip v1.0 — Codex 技术开发任务书

版本：1.0 / 2026-12-13（Australia/Sydney）  
目标仓库：https://github.com/LoveMiku831/Agentship  
基线：`main`，已核实提交 `2a4ddbf0ef5e8eee0ddcf1b4196b0fefb711d410`（初始化 PR #1 已合并）。  
交付性质：实施任务书，不是已完成的系统；由 Codex 在真实仓库内执行。  
发布策略：**模式 A，自动创建 PR，人工审核并合并；不自动合并。**

## 0. 给 Codex 的执行指令

你是 AgentShip 项目的独立全栈工程师和交付负责人。请在现有仓库基础上完成本任务书 M0–M8，并在可用权限范围内完成所有代码、配置模板、测试、文档、脚本、提交、远程 PR 和非破坏性集成验证。不要只输出方案或代码片段；直接编辑、运行和验证真实项目。

优先级：**可用闭环 > 节省 Token 和开发时间 > 可维护性 > 功能扩张**。简单方案能交付就用简单方案。不要重建已工作的模块，不要引入为了架构而架构的抽象。仅在实际错误需要时调试或修复。

执行约定：

1. 先读 `AGENTS.md`、README、现有 workflows 和测试；记录当前 commit、分支、工作区状态。已有用户改动不得覆盖或清除。不要因为基线更新就回退代码。
2. 使用一个开发分支 `feat/agentship-v1`（若存在则复用并检查状态），每个完成里程碑形成一个有意义的 commit；不需要每完成一个小任务就询问用户。除真实缺失的凭据、不可逆/付费操作及人工合并外，连续推进。
3. 现有 AGENTS.md 只准自动产品 Agent 修改三个文件。这是运行时 Agent 的约束，不是本次维护者实施任务的目录授权；本任务授权 Codex 在开发分支修改项目基础设施，更新 AGENTS.md 并将运行时 Agent 限制移至独立配置。不得擅自改变人工合并策略。
4. 每个里程碑先实现最小可用功能，再运行对应测试；成功后记录实际命令、退出码和证据。失败先定位根因，修复并重测。禁止虚报通过或为通过而削弱测试。
5. 外部依赖缺失时，使用真实格式 fixture、mock HTTP、Wrangler local D1 或本地 Git 临时仓库完成开发与集成验证；标记 `BLOCKED_EXTERNAL`，继续不依赖该项的后续代码。不要向用户逐项询问已有信息；最终集中列出人工操作。
6. 可以使用已授权、已登录的 `gh`、`wrangler`、Linear API 等进行无付费或已有批准范围内的配置与检查。不要新开付费服务、创建真实 Stripe 收款、暴露凭据、修改已有外部资源或直接推送 main。准备脚本并默认 dry-run，明确执行参数才执行有副作用的初始化。不得绕过分支保护。
7. 注释语言可中英混合。注释解释重要边界、数据流、幂等性、预算和不明显的逻辑，避免逐行解释常识。README 列出真实工作栈及版本。
8. 不要向用户输出大量完整代码。每阶段只维护 `docs/delivery/STATUS.md` 和简短证据；最终给出 PR 链接、结果、阻塞、人工清单。不要把完整 CI 日志或模型推理内容反复放入上下文。
9. 最终将所有实施 commit 推到开发分支，创建或更新一个实施 PR；不合并。用户合并实施 PR 后，运行真实验收用例；AI 生成的产品 PR 仍由用户人工合并。未授权网络/凭据时保留本地 commit 和推送命令，不宣称已上传。

## 1. 产品定义、范围与完成标准

AgentShip 是给个人开发者使用的可复现 AI 编码流水线，而非通用 AI IDE 或企业级 Agent 平台。用户在 Linear 建立结构化工单并标记可执行，AgentShip 自动完成接单、模型选择、必要的规划、编码、验证、有限修复、创建 GitHub PR、结果回写；用户审核合并，网站自动部署；运行结果可查、费用可估算。

演示产品 MicroLearn AI：一个原创 AI 基础微课网站，3 个单元 × 4 节短课，选择/判断题、结果反馈、学习进度、本地持久化、移动端响应式。它用于展示真正的软件迭代，而不是堆砌 Agent 框架。课程不复制 Psychology.com 内容或品牌。

**v1.0 必做**：
- 现有手动触发流程可用；Linear 自动触发可用；两者共用核心工单契约。
- 低成本编码、较强模型规划、必要升级、最多两次自动修复；确定性工作不用 AI。
- GitHub PR 与 CI 通过后，由人合并；Cloudflare Pages 自动发布及健康检查。
- D1 记录执行、状态、费用、预算预留，具有简单去重和失败恢复。
- 至少一个真实手动任务、一个真实 Linear 任务完成自动创建 PR；其中一个经用户合并后成功部署。离线模拟不得替代真实验收。
- 完整的可复现测试、配置说明、真实案例、最终 GitHub 实施 PR。

**后置、不得阻塞 v1.0**：Stripe 测试模式、账号/跨设备同步、排行榜、付费产品分析；可按附录 M9 实现测试模式。禁止真实收款。多供应商、向量库、RAG、Agent 群聊、K8s、Redis、Celery、n8n、复杂 UI 管理台均不属于本版必需。无需为这些预埋接口或实现空壳。

## 2. 基线审计（已由 ChatGPT 读取，Codex 再核验）

当前 `main` 已合并 PR #1，有 `.github/workflows/agentship.yml`、`ci.yml`、`app/`、`test/`、`scripts/check-patch.mjs`、`package.json`、`AGENTS.md`、README、MIT LICENSE。现有工作流含 code / verify / publish 三 job；默认 `gpt-5.4-mini`、low，15 分钟超时；仅允许修改三个已有文件；没有实际 Linear、D1、费用账本或部署功能。初始本地测试曾通过，但当前远程工作流结果/API key/外部账号配置未确认。

已知需要演进而非盲改：
- 原模型为可选项，必须核对 API-key 账户的实际 Codex 兼容性，不能用 ChatGPT 登录模型列表替代 API 能力；不要把旧价格当现价。
- GitHub `GITHUB_TOKEN` 创建 PR 时，PR CI 可能进入待批准状态；现有 verify 已独立测试候选 patch，但仍要正常展示远端 CI、保留人工确认。不要为解决待批准而改用 `pull_request_target` 执行不可信代码。
- 原 patch 审核只支持已有三文件修改，需要迁移到演示产品受限源码路径并允许正常新建文件；不得允许 AI 修改 CI、部署、锁文件、预算、测试门禁脚本。
- README 中 ZIP 上传步骤已过时，应更新为克隆/配置/运行。

## 3. 固定工作栈与架构

| 层 | 选型 | 原因 |
|---|---|---|
| 产品应用 | React + TypeScript + Vite，CSS | 快速构建真实可用微课，无需 UI 库 |
| 编排控制面 | Cloudflare Worker（TypeScript） | 公开 HTTPS Webhook、HTTP 回调、定时重试 |
| 状态与预算 | Cloudflare D1（SQLite） | 一个数据库处理事件、任务、费用、去重 |
| Agent | 官方 OpenAI Codex GitHub Action；规划可用 Responses API | 保留真实代码工具与隔离，不自制 Agent 框架 |
| 任务执行 | GitHub Actions + Node.js 22 或经核验兼容的 LTS | 复用现有 runner、CI、PR |
| 测试 | Vitest、TypeScript、ESLint、Playwright（少量关键 E2E） | 快速确定性验证；不重复搭建测试框架 |
| CD | Cloudflare Pages Direct Upload + Wrangler | 合并后由受信任 CI 上传构建产物 |
| 工单 | Linear GraphQL + Webhooks | 用户的产品管理入口 |
| 依赖管理 | npm workspaces + lockfile | 现有 npm；无需同时引入 pnpm |

```mermaid
flowchart TD
  H[Human product owner] --> L[Linear Ready + ai-ready]
  L --> W[Worker: verify, enqueue, reserve]
  W <--> D[(D1 jobs and usage)]
  W --> A[GitHub workflow_dispatch main]
  A --> P[Prepare: fetch / claim / classify]
  P --> Q{Need plan?}
  Q -->|yes| PL[Strong model plan]
  Q -->|no| C[Cheap Codex code]
  PL --> C
  C --> V[Fresh runner verify]
  V -->|repairable, within limit| R[Bounded repair]
  R --> V
  V -->|pass| PR[Separate publisher opens PR]
  V -->|fail| F[Record failure]
  PR --> H2[Human review and merge]
  H2 --> CD[main CI / Pages deploy]
  CD --> M[Health check and release report]
  PR --> W
  F --> W
  M --> W
  W --> L
```

推荐最终结构（按需创建，不强制照抄文件数）：

```text
Agentship/
  AGENTS.md                   # 本仓库维护者约定
  README.md
  package.json / package-lock.json
  apps/microlearn/             # 演示产品，src/content/tests/e2e
  services/dispatcher/        # Worker、D1 migrations、wrangler 配置
  scripts/                    # trusted ticket, scope, routing, budget, report, setup
  config/                     # 运行时可改范围、模型费率、预算策略
  prompts/                    # 规划/实现/修复模板；运行时 Agent 不得修改
  .github/workflows/          # agent-run、CI、部署；必要时 reusable workflow
  docs/                       # 本任务书、setup、architecture、demo、delivery
```

现有原型可迁移至 `apps/microlearn`，不要长期维护两套相同演示站。所有 Node 脚本通过根 npm scripts 暴露统一命令。优先使用 `fetch`、`crypto`、`child_process` 等标准库，避免引入大型 SDK 仅调用一两个 API。

## 4. 工单契约与状态机（所有后续阶段共用）

Linear 工单最低要求：标题、描述、验收标准、作用范围；通过已配置 team/project/state ID 与 `ai-ready` 标签 ID 触发。可选 `ai-simple`、`ai-medium`、`ai-complex`，复杂度标签只影响路由，不能提高权限。缺少标签或非 Ready 状态不触发。真实状态名称用实际工作区发现结果映射，不要求用户创建八个自定义状态。

工单模板：

```markdown
## Goal
完成课程后刷新页面仍能看到课程完成状态。
## Scope
仅修改 MicroLearn 产品源码与产品测试。
## Acceptance
- 完成课程后立即更新进度。
- 刷新页面仍保留记录。
- 非法本地数据回退到默认值。
- 所有质量门禁通过。
## Constraints
不引入账号、外部存储或新依赖。
```

规范化 `Ticket`：`jobId`、`source`、`issueId`（手动可空）、`identifier`、`title`、`description`、`acceptance`、`allowedScope`、`revisionHash`、`complexity`、`risk`、`baseSha`。限制字段长度；工单自由文本只能作为数据，不能选择 repository/ref/workflow/secret/model 任意值。allowedScope 是工单请求范围与可信配置的交集。路径/风险规则以可信主分支配置为准。

业务状态：`QUEUED → DISPATCHING → RUNNING → PR_OPEN → MERGED → DEPLOYED`；终止或暂停状态 `FAILED`、`BLOCKED_BUDGET`、`NEEDS_REVIEW`、`CANCELED`、`NO_CHANGE`、`DEPLOY_FAILED`。保留 stage、attempt、error code、GitHub run URL、PR URL、部署 URL、时间戳。失败修复与基础设施重试分别计数。PR 关闭未合并记录 `CANCELED`，不会自动重新提交。只在已确认部署成功时标记 DEPLOYED。

幂等：传输级 `Linear-Delivery` UNIQUE，业务级 `(issue_id, revision_hash, retry_generation)` UNIQUE。revision hash 由标题/描述/验收标准/有效 scope 规范化产生，不含 updatedAt、评论、自动状态回写。相同任务只允许一个活跃运行，显式重试才提高 generation；已有 PR 优先复用，不产生重复 PR。对同一 issue 的新 revision 不并行运行，需等待已有任务结束或显式取消。

## 5. 模型路由与成本政策

模型名字、推理强度、价格必须来自一个可信配置文件；可使用 GitHub Variables 选择允许的模型，不允许工单正文覆盖。建议初始候选：`gpt-6-luna`（低价）、`gpt-6.2-sol`（常规/高阶规划）、`gpt-6.2-astra`（特别困难）；如果 API-key Codex 不支持某个模型，先探测实际可用的低价编码模型（包括当前 `gpt-5.4-mini` 或官方支持的替代）。不要为模型列表探测发起大量付费请求。区分 Responses API 支持与 Codex tool-use/effort 支持。实际选中模型与版本写入证据。

| 复杂度 | Plan | Code | Repair |
|---|---|---|---|
| simple：目标明确、局部变更 | 跳过独立规划 | cheap / low | cheap 一次，必要时 strong 一次 |
| medium：多文件、状态/交互变化 | strong / medium，短结构化计划 | cheap / medium | cheap 一次，必要时 strong 一次 |
| complex：跨模块、有架构不确定性 | strong / high；极昂贵模型需人工批准 | strong / medium | 最多一次 strong 或转人工 |
| sensitive：鉴权、支付、迁移、CI、凭据、生产数据 | 不自动执行 | 维护者专门开发 PR | 不自动修复 |

复杂度和安全风险分开。无需每张工单调用一个分类模型；默认使用明确标签+规则，信息不充分按 medium/NEEDS_REVIEW 处理。Plan 必须产生 `summary, files, steps, tests, risks` JSON，校验结构与 scope；规划模型只读，禁止写仓库。能用简单文件索引/相关内容就不要把整个 repo 塞进 Prompt。只向编码模型提供工单、必要 plan、相关上下文，修复时只传失败摘要（限制行数和字节）。

费控初值（USD，用户可在可信配置修改）：月度提醒 20、停止新收费调用 40；simple 0.20 / medium 0.80 / complex 3.00 的应用层预留上限；每次编码最多 15 分钟，整单最多 3 次编码尝试（首次 + 2 次修复）；初始每次只运行一张工单。高价模型默认关闭，需可信维护者许可。真实运行前应根据官方费率及小额样本验证此预算是否合理，不自动放宽额度以让测试通过。

**预算实现务实要求**：以 D1 为统一授权源，采用整数微美元（1 USD = 1,000,000 单位）。每张工单/阶段调用前预留额度，原子条件 UPDATE 或 D1 batch 保证并发不能重复花同一额度；不在网络调用期间持有事务。月度按 UTC，跨月在原始预留月份结算。已预留但不确定是否产生费用时按预留占用，不默默释放为 0；人工或可靠对账后再修正。配置价格表包含模型 ID、标准费率、适用上下文、缓存价格、来源 URL、核验日期；超长上下文/额外工具费不能假设为普通短上下文费率。

真实 usage：Responses API 规划可读取其 usage；编码优先沿用官方 Codex Action，验证固定版本是否有可信的结构化用量输出或可安全读取的 JSONL/usage 事件；`codex exec --json` 官方支持 usage 事件，但不要假设 Action 的 `final-message` 一定包含这些字段。若 Action 不能可靠获取用量，允许采用官方非交互 CLI 的受控运行方式（保持同等隔离、凭据仅受信任进程访问），或先以 `estimated/unknown` + 保守预留计入预算，保留最简对账命令/流程。不可读取真实 usage 时，不编造具体 Token 或成本；至少能真实获取规划 usage 并演示估算/未知状态，人工账单对账标注来源。模型自报 Token 不作计费依据。缓存读写按供应商定义拆分，推理 Token 已包含在输出中时不重复计费。

重要：Codex 一个 job 内可能发起多次 API 请求。应用预留、超时和尝试次数只能限制后续阶段，不保证单次 Agent 不超额。供应商预算提醒也未必是硬停。v1 不自造计费代理以追求绝对金额上限；若未知用量导致余额耗尽则停止下一阶段，清楚说明。真实付费验收默认仅少量小工单；超出预先同意的试运行预算不执行。

## 6. 安全与自动 PR 的最小边界

保留现有三阶段隔离，必要时加 prepare/plan、repair、report。模型作业只读 GitHub，使用官方安全模式和最小工作区；禁止接触 Linear 管理凭据、Worker 回调 token、部署/Stripe 密钥或 GitHub 写凭据。只通过官方 Action 或等效已验证隔离方式认证模型。不要把 API key 设成全局 job 环境变量。AI 修改候选 patch 在无高权限环境产生；发布作业使用固定可信 checkout，仅校验和提交候选 patch，不运行候选业务代码/测试/npm install/lifecycle。CI 检查脚本来自可信基线。若同一 runner 在模型运行后导出 patch，视所有导出内容不可信，必须在新 runner 重新验证。

AI 可修改 `apps/microlearn/src/**` 和指定产品测试；只准正常文本文件，允许正常添加/修改/删除（删除限配置允许的产品路径，默认拒绝不必要删除）。拒绝 symlink、二进制、模式变化、路径穿越、workflow、脚本、锁文件、配置和秘密文件。设置合理最大 patch 体积/文件数（例如 250KB/12 个，可调整）。验证新文件、删除、rename 两端和 NUL 分隔路径；不能只验证 `git diff` 的新路径。全量 Git patch 必须与同一 `baseSha` 绑定。所有 workflow 输入走环境变量/JSON 文件，不能拼接 shell；限制 Markdown/日志长度，不在公共日志打印 secrets。

GitHub 允许自动创建 PR，但绝不设置 `gh pr merge` 或 auto-merge。发布用 `GITHUB_TOKEN`（最简单）且独立 job 提升权限；如其创建的 PR 触发 CI 需人工批准，文档说明。若后续希望 PR CI 自动启动可用最小权限 GitHub App token，不是 MVP 依赖。发布前比较当前 main/base SHA 或明确记录 stale base 并拒绝冲突；不强推、不重置用户分支。对重复回调/运行使用确定性 branch `agent/<jobId>`，先查已有 PR；如出现竞争，不覆盖人工改动。必要时使用新 generation。

## 7. API、数据和交付约定

Worker 最小路由（可合并实现，不必建立微服务）：
- `POST /webhooks/linear`：验签、时效、类型过滤，持久化 delivery，快速返回。异步交给 cron 或 `waitUntil` 立即尝试，cron 保底；先持久化再确认接收。无需 Cloudflare Queues。
- `POST /internal/jobs/:id/claim`：受信任 GitHub prepare 调用，原子绑定 run ID/attempt/base SHA；重复 dispatch 只有获 claim 的 run 可以调用模型。
- `POST /internal/jobs/:id/stage`：可信作业申请阶段预留、记录阶段 usage/状态；重复事件幂等。
- `POST /internal/jobs/:id/result`：回写 PR、失败或取消，使用受限内部 secret、验证 run ID、事件 ID 与合法状态迁移。
- `POST /internal/deployments`：记录合并提交与部署健康检查结果，匹配真实 PR/issue，不将未合并工单标记上线。
- `GET /health`：只返回服务是否可用，不返回私密配置；`GET /internal/summary`：鉴权后提供周报汇总（也可用 CLI）。

实现应支持 manual 工作流：已配置 Worker 时，manual 也必须注册/claim/预算预留；开发阶段未配置 Worker 只能走明确 smoke 模式，单次便宜模型、无自动重试、明示未纳入月度账本，默认禁用真实收费 smoke，需显式启用。不允许在接入预算后自动回退绕过 Worker。无密钥 mock 模式默认可运行。

D1 migrations 建议仅三至四张核心表：
- `deliveries(delivery_id PK, issue_id, payload/normalized_data, received_at, status, next_attempt_at, attempts)`；存必要字段，避免不必要保留完整 webhook。
- `jobs(job_id PK, issue_id, revision_hash, retry_generation, status, stage, run_id, base_sha, pr_number, pr_url, deployment_url, error_code, created_at, updated_at, ... )`；业务 UNIQUE 与活跃任务约束。
- `model_usage(job_id, stage, attempt, event_id UNIQUE, model, input_tokens, cache_read_tokens, cache_write_tokens, output_tokens, reasoning_tokens, reserved_microusd, cost_microusd, cost_status, created_at, ...)`；每个阶段唯一标识。必要的月预算字段可独立 `monthly_budget` 表。采用单条条件 SQL / D1 batch 做原子扣减及结算，测试重复调用和失败回滚。

Dispatch：仅固定 repo/workflow/main；使用受限 fine-grained PAT 或已配置 GitHub App，调用 API 时传 `job_id` 等不敏感标识，不传 raw Linear 文本到 shell。API 可能成功但回包丢失；D1 claim 是最终去重边界。队列优先串行处理，未结束时不连续 dispatch（GitHub concurrency 不保证无限 FIFO）。cron 处理退避重试、失联 job 和 Linear 状态回写失败；查询 GitHub run 状态后才恢复/终止不明 job，不能仅超时就重开同一付费任务。429/5xx 有有限退避；永久 401/403/无效配置标记阻塞。不要无限循环。

## 8. 开发里程碑（严格按依赖执行）

每项结束更新 STATUS，记录 `PASS_LOCAL`、`PASS_LIVE`、`BLOCKED_EXTERNAL`、`FAILED` 或 `NOT_STARTED`。不能把 mock 的 PASS 当 LIVE。外部阻塞不妨碍独立里程碑，最终集中验证。

### M0 — 接管现有项目与预检

任务：
- 克隆/检查 `LoveMiku831/Agentship`，fetch 最新 main，保存 commit SHA，检查 PR #1、历史 Actions 状态、已有 README 与实际文件；保留用户未提交工作。
- 在开发分支运行 `npm run check`，确认 Node、npm、git、gh、Codex、Wrangler（按需安装项目依赖）。建立 `docs/delivery/STATUS.md`，记录可访问外部服务但不打印秘密。
- 读取现有官方 Action 版本文档，固定实际测试过的 release/commit SHA（不可猜造）；确认 model/effort/sandbox/认证配置。若未配置外部凭据，离线验证后继续。

验收：基线测试有真实退出码；清楚识别真实远程工作流是否已运行；没有覆盖已有代码；有一个工作分支和清晰的基线记录。

### M1 — 完成可复用的最小 task → PR

任务：
- 保留 code/verify/publish 三 job，修正现有工作流不兼容参数；prepare 固定 base SHA、规范化 manual 工单并校验输入；将模型/effort 改为配置驱动。
- 抽出可独立测试的 scope checker；将原三文件白名单变为配置化产品路径；实现 patch 的安全检查与无变更处理。
- publish 仅接受通过 verify 的原始 patch，重新校验；使用分支/PR 查找避免重复 PR；PR body 包含 task、验收项、测试摘要、run URL、模型和费用状态，明确人工审核；禁止 merge。
- 建立一个确定性 mock coder（仅用于测试，生成预期 patch），与真实 Codex 调用共用 verify/publish 路径；本地临时 Git repo 测试提交，不误推真实仓库。

测试：正向 patch、新增文件、越界、symlink、mode change、binary、空 patch、重复 PR、失败测试不发布；YAML/actionlint（如环境可用）。真实 smoke 需要 OPENAI_API_KEY；先以 mock 跑完整链路。

验收：mock E2E 能生成 patch→verify→本地分支/模拟 PR；不合法 patch 失败；远端真实 smoke 有配置后只产生一张 PR，main 不变。无凭据记 BLOCKED_EXTERNAL。

### M2 — 建立 MicroLearn AI 真实演示产品

任务：
- 使用 React/TS/Vite 迁移原页面；3 单元、12 节原创 AI/LLM/Agent 短课，内容与组件分离，题目可测试。每课 2–3 个问题；答题有正确/错误反馈、完成结果、课程路径、进度 localStorage、空/错误状态。
- 适配 375px 手机和桌面；清晰排版，不花时间做动画/复杂设计系统。课程 ID 稳定，旧/非法 localStorage 兼容或安全回退。产品不需要登录、真实支付或数据库。
- 根统一 scripts：`npm run lint`、`npm run typecheck`、`npm test`、`npm run build`、`npm run test:e2e`、`npm run check`（lint/type/unit/build），以及 `npm run dev`；保留简洁 CI。
- 新增 Vitest 单元测试和 Playwright 三条核心流程（进入/答题/刷新保持进度），生成截图仅作展示；避免依赖截图像素完全匹配。

验收：全部命令通过，真实浏览器完成课程并刷新保留进度，无明显移动端横向滚动；课程 3×4 且 ID 唯一；构建输出目录确定，后续 PR 可改产品文件。

### M3 — Linear 接单、Worker、D1

任务：
- 创建 `services/dispatcher` 的 Worker、Wrangler local/remote 配置模板和 D1 migrations；使用 local D1 与真实 webhook fixture。
- 验证原始 body HMAC-SHA256 与 `Linear-Signature`、`webhookTimestamp`（毫秒，默认 ±60 秒）、`Linear-Delivery`；无效请求拒绝，非 Issue create/update 忽略。合理 body limit。用官方 API 拉取最新 Issue 的 project/team/state/labels、验证工单契约；可持久化后再拉取，失败有限重试。
- 按 §4/7 建立去重、状态、串行调度、claim、结果回调、cron 恢复；支持显式 retry（维护者 CLI 或可信 `ai-retry` 操作，消耗一次 generation）；自动回写不触发新执行。
- 提供 `npm run setup:linear -- --dry-run`，能够发现现有团队/项目/标签/状态；若有已授权权限，创建缺失 AgentShip 项目及 ai-ready/复杂度标签、工单模板和测试工单，复用同名资源前先核对。生成实际 IDs 配置建议。未授权时输出精确 UI 操作/API 请求，不创建重复资源。

测试：正确/错误签名、过期、重复 delivery、相同 revision 不同 delivery、错误 team/project、未 Ready、非 ai-ready、重复 claim、评论回写、dispatch 超时/429/5xx、结果重复回调、无权限；使用本地 Worker/D1 和 HTTP mock。

验收：从真实形状 webhook 到 mock GitHub dispatch 只产生一个 job；无效事件不花模型钱；进程重启后 job 仍存在；真实 Linear webhook 在凭据配置后触发工作流并回写 PR/失败信息。

### M4 — 模型路由与预算账本

任务：
- 实现纯函数 `selectRoute(ticket, policy)`、`estimateCost(usage, price)`、配置校验、计划 JSON schema；可用官方 Responses API 做规划，限制输出，默认 no tools，必要上下文取自可信 checkout。
- 低价模型 coding，复杂度标签与规则驱动；simple 跳过 plan；medium 规划输出传给 coding；complex 高价升级需显式授权；敏感 scope 直接 NEEDS_REVIEW。
- D1 预算预留/结算/未知用量处理；人工 manual 与 Linear 共享账本，内部 stage 授权不带入模型 sandbox；在 CI 每次收费阶段前查询授权；没有余额不启动该阶段。
- 实现 `npm run report:cost` 输出 USD、按阶段/模型/工单汇总、usage coverage、预算余额；可导出 JSON/CSV（无需仪表板）。支持最新官方费率配置更新和小额兼容性验证；无价格/未知模型阻止收费启动。

测试：三档路由、simple 无规划、风险拦截、模型不兼容、缓存费率、推理不重复计费、金额舍入、未知 usage、重复结算、并发预留、月度边界、阶段预算不足、阻塞不调用模型。所有模型单测使用 mock；真实兼容性 smoke 可集中最后执行。

验收：mock 证明高级模型仅在需要时被调用；能查询每阶段真实或估算状态；预算不足不启动下一次收费；未知费用不会被当成零。报告不得把估算当发票。实际 API 使用样本留档。

### M5 — 自动测试失败修复与交付状态回写

任务：
- 在独立 verify 运行 lint/type/unit/build；Playwright 核心路径在 CI 或需要时运行。输出精简 `check-result.json`（退出码、失败类型、测试名、有限日志、patch hash），完整日志仅留 Actions。禁止把原始日志直接作为 shell。
- 只对可修复的业务测试/类型/构建错误执行自动修复。签名/权限/依赖配置/预算/越界/环境错误不自动交给编码模型；同一错误摘要 hash 重复则提前停止或升级一次。
- 使用最多两次显式 repair 作业（不要在 YAML 设计无界循环），修复以原始 base + 先前候选为起点，重新生成相对同一 base 的 patch；每次验证都在新的低权限 runner。每次修复重新获得预算授权。仅最终成功 patch 进入 publish。
- 无论成功、失败、跳过、取消，可信 report 尝试回写 D1/Linear；cron 对账补偿失败/取消、无回调、PR closed/merged 状态。GitHub 原生状态和 PR URL 作为证据，不生成伪成功。

测试：首次成功不修复、失败一次恢复、重复错误升级/终止、预算不足、两次失败停止、非修复类错误、重复回调、Linear API 临时失败。断言无成功 verify 不创建 PR。

验收：自动恢复一个故意失败的业务测试 fixture，第二个不可恢复 fixture 终止并回写失败；实际付费执行未超过授权次数；保留模式 A。

### M6 — Cloudflare 自动部署与健康检查

任务：
- 使用已有/新建 Direct Upload Pages 项目（不同时启用 Git 集成重复部署）；Wrangler 构建并上传 `apps/microlearn/dist`。提供 Worker/D1/Pages 一键准备脚本或少量统一命令，默认 dry-run，记录 remote IDs；首次部署必须用户已授权现有账号和资源。
- `deploy.yml` 仅受信任 main 的 push 或显式维护者重试触发，先执行 gates，再将验证过的 build artifact 交独立部署 job。部署 job 只持 Pages token，不能执行来自未合并 PR 的代码；Worker 管理 token 与模型 token 分离。允许在测试/预览环境验证，但生产发布必须在人工合并后。
- 构建产物附 commit SHA（例如 `version.json`），部署后请求真实 URL 检查 HTTP 状态和版本；失败标记 DEPLOY_FAILED，不把健康失败标记上线。提供上一版本回滚指引，不自动覆盖其他部署。
- 根据 GitHub PR merge commit 与实际包含的 commit/PR 关系匹配工单，处理 squash/merge 的差异；同次 push 包含多个已合并工单时只更新确实包含的工单。简化方案可查询 GitHub commit associated PRs 和记录合并 SHA，不能仅靠任意 PR title 猜测。
- 部署结果回写 Linear 和 D1；周报记录 deployed/failed 数、PR 数、耗时、成本。监控用 Cloudflare/GitHub 平台日志和一个 health 检查，无需购买 APM。

测试：构建失败不部署、非 main 不部署、mock deploy 成功/失败、健康 SHA 不符、回调失败补偿、合并工单关联。真实 Pages URL 及实际 SHA 匹配作为外部验收。

验收：人工 merge 以后自动部署；公开网站可访问，版本与 main 对应；Linear 状态/评论附 PR 和部署 URL；部署失败可重试且不产生重复模型调用。

### M7 — 工程验收、配置自动化与证据

任务：
- 整合 `npm run check`、`npm run test:integration`、`npm run test:e2e`、`npm run smoke:mock`，形成无外部凭据即可运行的完整离线测试套件；对真实外部流程提供 `npm run smoke:live -- ...` 或清楚的 gh/wrangler 命令，默认不发起付费调用。
- `npm run setup:check` 检测 CLI 版本、gh auth、仓库、required secret 名称是否存在（只显示有/无，不能读取/打印内容）、Worker URL、D1/Pages ID、Linear 配置；生成 `docs/delivery/EXTERNAL_SETUP.md`。已授权可配置的项由 Codex 自己完成，不让用户重复操作。不可通过 API 的 UI 操作提供链接、字段、预期结果。
- 最低 5 个验收工单：简单标题/文案、课程交互或进度、需要 plan 的跨文件需求、失败后修复、越界拒绝。前 3 个应包含真实候选 PR；至少一个真实 Linear 工单；失败/安全用例可以 mock/隔离分支，不能制造真实生产故障。真实运行预算不足则将额外用例标记待外部批准。禁止把同一 mock 的结果作为真实统计。
- 统计真实 `first_pass_rate`、`accepted_PR_count`、`cost_per_accepted_PR`（包括失败与重试，明确未知成本覆盖）、耗时和人工干预次数。使用样本量注明的真实结果，不宣传固定百分比节省。可选以同一基线、不同模型做 3–5 个配对工单小样本比较；20 张大样本不是 MVP 发布阻塞。

验收：离线从接单→计划/编码模拟→测试→PR 模拟→部署模拟→回写均通；实际外部阶段分别记录证据和阻塞；没有用户无法理解的手工步骤。

### M8 — GitHub 交付与作品集发布

任务：
- README 首页用实际运行方式、架构图、核心命令、真实截图/PR/Actions/部署链接、已知边界和费用说明。中文 README，简洁英文摘要，保留原 MIT LICENSE；不写营销套话、不捏造客户、用户或收入。
- `docs/architecture.md` 说明数据流、模型路由、预算限制；`docs/setup.md` 集中配置；`docs/demo.md` 提供 2–4 分钟录屏脚本；`docs/delivery/STATUS.md`、`ACCEPTANCE.md`、`EXTERNAL_SETUP.md` 保留可审查记录。所有新增证据脱敏，私密工单内容不得放进公开 GitHub。
- 提交开发分支，创建实施 PR。CI 全绿；如果权限/外部密钥阻塞真实运行，在 PR 中分别列出通过项、未执行项与人工操作。绝不自动合并，不制造 tag/release 假装上线。
- 最终指导用户审核并合并实施 PR；配置外部资源后，以最小费用执行一次真实手动工单和一次真实 Linear 工单，生成真实 AI PR，由用户合并，验证部署。最终报告提供所有 URL 和实际状态。若当前 Codex 会话无法等待用户合并，则把剩余 live 验收命令和单一继续入口写入文档。

验收：GitHub 上完整可审阅实施 PR；本地/CI 结果可复现；实际生产验收只有在真实模型、Linear、PR、人工合并和部署通过后才为 `PASS_LIVE`。

## 9. 验收矩阵（Codex 必须逐项填实际结果）

| ID | 场景 | 预期 | 必须真实验证的层级 |
|---|---|---|---|
| A01 | 现有基线 | 可运行、用户文件保留 | 本地 |
| A02 | 正常 patch | 合法 diff、测试通过、可创建 PR | 本地 + 实际 GitHub |
| A03 | 非授权路径/模式/symlink | 拒绝，不发布 | 本地 |
| A04 | 签名错误/过期/错误项目 | 拒绝/忽略，不调模型 | 本地 Worker |
| A05 | 重复 delivery/dispatch/claim | 只允许一次收费执行和 PR | 本地集成 |
| A06 | simple | 不调用 Plan，cheap coding | mock + live 小额 |
| A07 | medium | strong Plan，cheap coding | mock + live 如预算允许 |
| A08 | 敏感请求 | NEEDS_REVIEW，不调模型 | mock |
| A09 | 预算不足/未知 usage | 阻断或保守占用，非零假账 | local D1 |
| A10 | 测试失败可修复 | 有限修复后通过 | mock / live 可选 |
| A11 | 修复耗尽/越界 | 终止、无 PR、回写失败 | mock |
| A12 | 实际手动工单 | 真实 Codex、PR、CI | live |
| A13 | 实际 Linear 工单 | Webhook→PR→Linear 评论 | live |
| A14 | 用户审核合并 | main 仅由用户合并 | live |
| A15 | 自动部署 | Pages URL、版本 SHA 一致 | live |
| A16 | 部署故障/重试 | 不误报成功，不再调用 AI | mock |
| A17 | 公开仓库审查 | 无凭据、无私密数据、说明可复现 | 本地 + PR |
| A18 | 费用报告 | 有样本和来源，区分 estimated/unknown/actual | 本地 + live |

每行在 `ACCEPTANCE.md` 记录：状态、实际命令/URL、时间、退出码/运行 ID、简短备注。若无权限禁止 live，记 BLOCKED_EXTERNAL；不能填虚构 URL 或虚假金额。

## 10. 最终人工操作清单（尽量缩减，按实际状态生成）

Codex 尽可能自动发现配置、创建可授权资源、生成命令、检查状态。以下仅列可能需要人的项目，已完成的不要让用户重复做：

| 操作 | 需要人参与的原因 | 对应配置 |
|---|---|---|
| OpenAI API 账单与项目密钥 | 账户授权、付费许可 | `OPENAI_API_KEY`；独立项目、预算提醒 |
| GitHub 自动 PR 权限/保护 | 仓库管理权限；个人仓库不能要求自己审批自己发的实施 PR | Actions General；main 要求 PR/CI，禁止自动合并 |
| GitHub dispatch 凭据 | Worker 需受限 repo Actions write | `GITHUB_DISPATCH_TOKEN`（Worker secret）或已授权 GitHub App |
| Linear 授权 | 获取/写入指定 team/project 与 webhook 管理 | `LINEAR_API_KEY`、`LINEAR_WEBHOOK_SECRET`、实际 IDs |
| Cloudflare 账号授权 | 创建或选择 D1、Worker、Pages；token | Wrangler 登录/`CLOUDFLARE_API_TOKEN`、account ID；生产部署密钥单独保存 |
| 内部回调 secret | 随机生成并同步两个环境 | `AGENTSHIP_INTERNAL_TOKEN`；Codex 可在授权终端安全生成，不打印值 |
| 实施 PR 合并 | 模式 A 的明确人工验收 | 真实 PR 链接 |
| AI PR 合并及上线确认 | 模式 A 最终产品决定 | 检查 CI、diff、部署 URL |

注意：ChatGPT 的 Linear/GitHub 插件授权不是 Codex CLI 或部署运行时的 API 凭据。不要假设可复用。Codex 在已授权终端可用 `gh secret set`、Wrangler secret 命令、Linear API 操作，但不能读取已存 GitHub Secret 的值。不要让用户在聊天发送 key；使用平台 secret UI 或交互式 stdin。预算提醒不保证扣费硬停。

## 11. 执行规则与避免过度开发

- 开发工作由 Codex 维护者执行；运行时产品 Agent 不能自动修改自身流水线。不要让自动系统一开始就自我开发/自动部署基础设施。
- 同一功能只用一种主路径；不同时实现三种 Worker/queue/runner。保留一个 workspace、一个控制面、一个 D1、一个产品，先跑通。
- `AGENTS.md`、配置、schema、测试和 README 保持最小。只有真实重复代码才抽象；不建立 generic provider registry 或复杂插件架构。
- 模型一次任务用短 prompt，避免重复发送全量仓库/历史；规划结果以短 JSON 交接；失败只送必要错误；不能靠减少必要测试来省 Token。
- 真实付费实验前先运行所有无费用测试。首次成功路径一条即可，再扩展样本。若外部配置缺失，使用 mock 不阻塞代码开发。没有凭据不无限重试。
- 不需要人为审批每个小任务；只有合并、账号授权、超出预算的付费与不可逆操作需要人确认。所有其他工作自动完成。

## 12. 推荐执行入口与最终报告格式

用户在 Codex 中打开仓库并将本文件放到 `docs/implementation-taskbook.md`，或直接作为附件提供。执行指令：

```text
以 docs/implementation-taskbook.md 为本次维护者授权和开发任务书，在现有 LoveMiku831/Agentship 仓库上从 M0 开始，连续执行 M0–M8。不要只写计划。按里程碑提交开发分支、运行真实自动测试、更新验收记录。所有可通过代码和工具完成的事项自行完成；外部凭据/付费权限缺失时记录 BLOCKED_EXTERNAL，继续其他任务。禁止自动合并、直接推 main 或真实收款。完成后推送开发分支并创建一个实施 PR，交付集中人工配置清单及可复现验证命令。M9 不阻塞 M0–M8。优先项目落地，其次节约 Token。
```

Codex 最终回复应控制在可读范围，格式如下：

```text
DELIVERY: READY_FOR_REVIEW / BLOCKED_EXTERNAL / FAILED
Branch / commit / implementation PR:
M0–M8: each status and evidence link
Local/CI: actual commands and results
Live: model, Linear, AI PR, human merge, deployment URL (verified or blocked)
Costs: known / estimated / unknown and sample size
Remaining manual actions: only actual blockers, in order
Known limitations: concise
Next command after user merge: ...
```

## 附录 M9（可选，独立后续 PR）：Stripe 测试模式与基础运营

仅在 M0–M8 通过或外部阻塞已明确且不影响编码时，用户选择扩展。将其视为独立维护者任务，不由日常低风险 Agent 自动修改支付代码。目标是展示招聘案例中的订阅和运营链路，不是真实收款。

- MicroLearn 增加 Free/Plus 定价页与试用/付费 CTA；明确演示为 test mode；不要复制第三方价格或声称真实订阅者。
- 使用 Pages Functions 或独立 Worker（优先复用当前项目但隔离路由/凭据）创建 Stripe Checkout 测试订阅；服务器选择已允许 test price，不能相信客户端价格或支付成功页面。用签名验证、事件 ID 幂等记录 test webhook；最小的测试用户身份/entitlement（无真实账户前仅明确 test session 演示，不声称安全付费权限系统）。没有真实登录则不做可售付费内容。
- Stripe test key 与 dispatcher/Codex 隔离；禁止 live key，禁止真实收费；取消/失败/重复事件测试。
- 添加简单、真实事件计数：visit、lesson_start、lesson_complete、checkout_start、test_subscription；区分 mock 与真实测试事件。隐私说明与不收集敏感个人信息。输出简短周报，无需全套数据仓库。
- 验收：本地 mock webhook、重复事件、失败事件；如已配置 test mode，真实测试 Checkout 与 test webhook 通过。没有 Stripe 配置则 BLOCKED_EXTERNAL，不影响 v1.0。

## 官方技术参考（实施前复核版本与实际权限）

- OpenAI Codex Action: https://github.com/openai/codex-action
- Codex Action security: https://github.com/openai/codex-action/blob/main/docs/security.md
- Codex non-interactive mode: https://learn.chatgpt.com/docs/non-interactive-mode
- OpenAI API model catalog: https://developers.openai.com/api/docs/models
- OpenAI API pricing: https://developers.openai.com/api/docs/pricing
- Structured outputs: https://developers.openai.com/api/docs/guides/structured-outputs
- Linear webhooks: https://linear.app/developers/webhooks
- Linear GraphQL: https://linear.app/developers/graphql
- GitHub workflow dispatch: https://docs.github.com/en/rest/actions/workflows
- GitHub token behavior: https://docs.github.com/en/actions/concepts/security/github_token
- Cloudflare cron: https://developers.cloudflare.com/workers/configuration/cron-triggers/
- D1 database / batch: https://developers.cloudflare.com/d1/worker-api/d1-database/
- Pages CI direct upload: https://developers.cloudflare.com/pages/how-to/use-direct-upload-with-continuous-integration/
- Stripe test mode: https://docs.stripe.com/testing

**最终交付标准：能复现、能自动测试、能创建真实 PR、能由用户控制上线。优先解决会阻碍这条链路的问题，其他一律推迟。**
