# AgentShip v0.1

A minimal, cost-conscious AI coding pipeline: manually dispatch a task, generate a patch, verify it on a fresh runner, and publish a pull request for manual review. No automatic merging.

## 工作栈
Node.js 22、原生 JavaScript/HTML、Node 内置测试、GitHub Actions、OpenAI Codex Action。无第三方项目依赖；先实现闭环，再扩展 React/TypeScript、Linear、D1 和 Cloudflare。

## 安装
1. 将 ZIP 内的所有文件（包括 `.github`）复制到 GitHub 仓库根目录并提交到 `main`。
2. Settings > Secrets and variables > Actions：添加 `OPENAI_API_KEY`（OpenAI API 项目需启用计费）。可选 repository variable `AGENTSHIP_MODEL` 指定你的 API 项目支持的 Codex 模型，默认 `gpt-5.4-mini`。
3. Settings > Actions > General：启用 Allow GitHub Actions to create and approve pull requests。默认 token 权限保持只读。
4. Actions > AgentShip - task to PR > Run workflow，选择 main；输入以下任务。

`Change the headline from Hello AgentShip to Hello AI Pipeline. Update the relevant test. Keep unrelated code unchanged.`

5. 检查 code、verify、publish 三个作业。PR 创建后检查 Files changed 和 CI；如果 CI 等待审批，人工批准运行。只有审核后才合并。
6. 建议设置 main 分支规则，要求 PR 和 CI；个人仓库若无其他审阅者，不要强制必须有其他用户批准自己的 PR。

## 本地测试
`npm run check`（Node 22+）；网页可通过 `npm run dev` 启动（需 Python 3），访问 http://localhost:8080/app/。

## 边界
仅手动触发；模型一次调用流程，不自动重试或升级。15 分钟超时不是硬金额上限。模型 API 计费独立于 ChatGPT 订阅；建议在专用 API 项目中设置预算提醒。只允许修改三个现有文件。测试通过不代表安全或符合产品需求：AI 可以改测试，必须人工审查。Action 使用版本标签，正式环境建议固定经过审计的 commit SHA。当前没有 Linear webhook、成本账本或生产部署。
