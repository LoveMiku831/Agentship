# 日常接单和人工审核

## 在 Linear 发起开发

1. 在 LM 团队的 AgentShip 项目创建工单。标题描述用户能看到的改变。正文按下面四个二级标题填写。项目仓库公开，需求和代码会进入 Gemini 免费项目，只提交可以公开的内容。
2. 只选一个复杂度标签。单处小改动选 `ai-simple`，需要规划的跨文件改动选 `ai-medium`，较大任务选 `ai-complex`。待需求确认后，把状态设为 `Todo` 并添加 `ai-ready`。两者同时满足才会接单。
3. 在评论查看运行和 PR 链接。Worker 定时核对状态，回写可能晚几分钟。出现失败先查看错误码、用量和预算，避免反复添加标签。遇到 429 或未知费用先核实项目额度与账本。不得切到付费项目继续执行。

```markdown
## Goal
Show the current lesson number beside the lesson title.

## Scope
apps/microlearn/src/

## Acceptance
- The first lesson shows 1 of 12, the last shows 12 of 12.
- Opening another lesson updates the number. Quiz progress is unchanged.

## Constraints
Use existing lesson data. Keep storage keys and dependencies unchanged.
```

## 审核与发布

- 核对候选的提交和差异。由 GitHub Actions 创建的 PR 可能需要 [批准运行工作流](https://docs.github.com/en/actions/concepts/security/github_token)。确认只涉及产品源码，且 CI 仍只读，再点 `Approve workflows to run`。这一步只启动 CI。
- `test`、`mock-result`、`opencode-boundary` 全部通过后，复核工单验收条件和页面行为。只由用户决定是否合并。若分支落后，更新后重新核对检查。
- 合并后跟踪 main CI 和 Pages 发布。打开 [生产站](https://agentship-microlearn.pages.dev) 核验功能，比对 [版本](https://agentship-microlearn.pages.dev/version.json) 与实际发布提交。确认 D1 为 `DEPLOYED`、Linear 有部署链接且已转 `Done`。工单若已离开 Todo，系统不会强制覆盖其状态。

[运行配置与诊断](setup.md) · [外部状态](delivery/EXTERNAL_SETUP.md) · [验收记录](ACCEPTANCE.md)
