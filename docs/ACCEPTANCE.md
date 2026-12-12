# 验收证据

2026-12-13（Sydney）。本地 Node 24.15.0、npm 11.12.1。

- A01 · PASS_LOCAL · 基线 `npm run check` 退出 0，两个测试通过。原始任务书保留。
- M0 · 远端基线 push [CI #48433993586](https://github.com/LoveMiku831/Agentship/actions/runs/48433993586) 成功；该提交未查到 workflow_dispatch 运行。

- A02/A03 · M1 · `npm run check` 退出 0，4 项通过。临时 Git 仓库验证了合法新增文件、空补丁、越界、二进制、可执行模式和 symlink；模拟发布只创建一张 PR，失败验证保持零发布。

- M2 · `npm run check` 退出 0（lint、类型检查、3 个产品单测、2 个 Git 用例和 Vite 生产构建）。`npm run test:e2e` 退出 0（3 个真实 Chromium 测试，包含 375px 、错误存储、完成后刷新）。构建位于 `apps/microlearn/dist`。

- A04/A05 · M3 · `npm run test:integration` 退出 0（3 个 Miniflare/workerd + 本地 D1 用例）。覆盖签名、过期、跨团队/项目、状态、标签、重启持久化、重复投递/claim/result、Linear 429 和 GitHub 503 后已受理的恢复。Wrangler 本地迁移执行 8 条语句并成功，`npm run typecheck` 通过。

- A06/A07/A08/A09/A18 · M4 · `node --test test/models.test.mjs` 退出 0，4 项通过；`npm run test:integration` 退出 0，4 项通过；Wrangler 应用费用表和触发器成功。D1 并发只授权一次，规划用量按原月结算，编码未知保留全额，余额不足不授权。真实收费样本为 0。

- A10/A11 · M5 · `npm run check` 退出 0（3 个 Vitest、14 个 Node 用例、构建通过）。模拟产品断言失败后从原补丁修复并验证成功；重复错误可升级一次，两次修复后停止；越界和非业务失败不进入修复。actionlint 1.7.12 退出 0。

- A16 · M6 · `node --test test/deploy.test.mjs` 退出 0（3 项），`npm run test:integration` 退出 0（5 项）。覆盖 stale/非 main、站点故障、版本 SHA 不匹配、回调重试、squash/普通合并祖先、未合并工单隔离和健康轮询补偿。本地部署表迁移与 actionlint 通过。
