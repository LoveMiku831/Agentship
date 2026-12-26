# AgentShip v1.0

AgentShip 把手动工单和 Linear 工单送进同一套开发流水线。它选择模型、预留预算、生成并验证补丁，必要时有限修复，然后发布 GitHub PR。主分支由人审核合并，合并后的构建由 Cloudflare Pages 发布。

**MicroLearn AI** 是随仓库提供的演示产品，包含 3 个单元、12 节原创微课、答题反馈和本地学习进度。

![MicroLearn AI 在 Chromium 中的课程首页](docs/delivery/microlearn.png)

## 启动与验证

使用 Node 22.12+ 的 22 LTS 或 Node 24 LTS，以及 npm 和 Git。

```sh
git clone https://github.com/LoveMiku831/Agentship.git
cd Agentship
npm ci --ignore-scripts
npm run dev
```

Vite 默认在 `http://127.0.0.1:5173` 提供产品页面。

```sh
npm run check
npm run test:integration
npx playwright install chromium
npm run test:e2e
npm run smoke:mock
```

以上命令可在无外部账号密钥时运行。

## 真实环境验收

[MicroLearn AI](https://agentship-microlearn.pages.dev) · [发布版本](https://agentship-microlearn.pages.dev/version.json)

Gemini 免费项目已通过真实工具调用。手动工单生成 [PR #6](https://github.com/LoveMiku831/Agentship/pull/6)，Linear 工单经 Worker 和 D1 自动派发，生成 [PR #7](https://github.com/LoveMiku831/Agentship/pull/7)。跨文件工单生成 [PR #8](https://github.com/LoveMiku831/Agentship/pull/8)。三张候选的必需检查均通过。

**Linear 生产闭环已验证**。用户合并 #7 后，Pages 发布并通过生产复验，Worker 自动回写部署链接，将工单转到 Done。

[日常工单模板与审核](docs/HUMAN_ACTIONS.md) · [配置指南](docs/setup.md) · [验收证据](docs/ACCEPTANCE.md)

## 流水线

```mermaid
flowchart LR
  L[Linear Todo + ai-ready] --> W[Worker 与 D1]
  H[GitHub 手动工单] --> W
  W --> A[模型规划与编码]
  A --> V[隔离验证]
  V -->|可修复失败| A
  V -->|通过| P[创建 GitHub PR]
  P --> Q[核对改动并运行 PR CI]
  Q --> R[人工审核合并]
  R --> C[Pages 构建与发布]
  C --> W
  W --> D[验证版本并回写 Linear]
```

- 应用使用 React 19.3、TypeScript 5.9 和 Vite 7.3。Worker 使用 TypeScript、D1 和 Wrangler 4.173。质量门禁使用 ESLint、Vitest、Node Test Runner 和 Playwright。
- GitHub Actions 通过固定的 Codex Action v1.9 或隔离的 OpenCode 1.19.6 执行编码。规划支持 Responses 和兼容 Chat Completions。simple 跳过规划。用 `npm run setup:models` 配置供应商、模型、推理参数与费率，用 `npm run models:check -- --static` 预检。 [模型配置指南](docs/setup.md#配置模型供应商)
- D1 以美元百万分之一为单位预留额度，每月 USD 20 提醒、USD 40 停止新阶段。单工单预留上限为 USD 0.20 / 0.80 / 3.00。用量未知的编码保留预留额度。模型可能在一次阶段内产生多次请求，供应商账单仍需独立核对。 [Gemini 费率](https://ai.google.dev/gemini-api/docs/pricing) · [OpenAI 费率](https://developers.openai.com/api/docs/pricing?latest-pricing-expanded=true)

[流水线架构](docs/architecture.md) · [配置与继续验收](docs/setup.md) · [演示脚本](docs/demo.md) · [里程碑](docs/STATUS.md) · [实施 PR #2](https://github.com/LoveMiku831/Agentship/pull/2) · [GitHub Actions](https://github.com/LoveMiku831/Agentship/actions)

## English summary

AgentShip processes structured manual or Linear tasks through a budgeted workflow with configurable model providers. It verifies text patches on isolated runners, opens GitHub pull requests for human review, and tracks production deployment by commit SHA. MicroLearn AI is the bundled learning app. The offline suite runs without service credentials. See the acceptance matrix for production prerequisites.
