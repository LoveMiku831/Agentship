# 交付状态

开发分支 `feat/agentship-v1`，基线 `2a4ddbf0ef5e8eee0ddcf1b4196b0fefb711d410`。

| 里程碑 | 本地 | 外部 |
| --- | --- | --- |
| M0 基线 | PASS_LOCAL | 基线 push CI 成功 |
| M1 工单到候选 PR | PASS_LOCAL | BLOCKED_EXTERNAL · 真实模型和工作流连跑待配置 |
| M2 MicroLearn | PASS_LOCAL | 待生产部署 |
| M3 Linear 与 D1 | PASS_LOCAL | BLOCKED_EXTERNAL · Linear 与 Cloudflare 凭据 |
| M4 路由与费用 | PASS_LOCAL | BLOCKED_EXTERNAL · API 账号与真实用量未验证 |
| M5 有界修复与回写 | PASS_LOCAL | BLOCKED_EXTERNAL · 真实 Actions 模型任务待配置 |
| M6 Pages 与健康检查 | PASS_LOCAL | BLOCKED_EXTERNAL · Pages 账号、生产 URL 与人工合并 |
| M7 验收与预检 | PASS_LOCAL | BLOCKED_EXTERNAL · 尚无真实收费与生产样本 |
| M8 GitHub 交付 | PASS_LOCAL | [实施 PR #2 与 CI](https://github.com/LoveMiku831/Agentship/pull/2/checks) |

实施 PR #2 已于 2026-12-13（悉尼）人工合并，生产验收基线为 `ec77246287b25e38d5b4681fe9eadad40805359c`。 [实施 PR #2](https://github.com/LoveMiku831/Agentship/pull/2)

## 独立验收 R1–R8

独立开发验收在 `feat/agentship-v1` 的 `af2a84ef3ff15fe5dbb97f2638eb71e8f77196dc` 通过。 [PR #2 的 CI](https://github.com/LoveMiku831/Agentship/actions/runs/49022810273)

| 项目 | 当前证据 |
| --- | --- |
| R1 编码依赖 | 编码与修复共用锁文件安装。 |
| R2 Linear 复查 | 本地 D1 验证发起收费前复查、失效取消与暂时错误。 |
| R3 GitHub Mock | PR CI 调用同一 reusable attempt。生产主入口 mock 已在 main 验证。 |
| R4–R7 模型配置 | 共用政策、协议适配、两类执行器、D1 成本记录和 CLI。实付模型验证 BLOCKED_EXTERNAL。 |
| R8 交付 | 最近的本地和远端证据见 [验收记录](ACCEPTANCE.md)。 |

## 生产接入 S1–S4

| 阶段 | 当前状态 |
| --- | --- |
| S1 初始化 | `PASS_LIVE`。main 的 GitHub 无付费 Mock 已通过。 [Runner 记录](https://github.com/LoveMiku831/Agentship/actions/runs/49027169272) |
| S2 外部服务 | GitHub Actions 权限和环境已配置，Linear 项目和标签已创建。Cloudflare、远程 D1 迁移、Linear Webhook、Worker 健康及账本为 `BLOCKED_EXTERNAL`。 |
| S3 模型配置 | 已通过默认 OpenAI 静态预检和 OpenAI + DeepSeek 的本地混合配置预览。真实账户、凭据和 API 能力验证为 `BLOCKED_EXTERNAL`。 |
| S4 真实验收 | `BLOCKED_EXTERNAL`。等待生产服务接入及小额模型调用授权。 |

Cloudflare 账号可授权后，按 [人工操作](HUMAN_ACTIONS.md) 继续并补录 [验收证据](ACCEPTANCE.md)。
