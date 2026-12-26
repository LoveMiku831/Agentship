# 交付状态

2026-12-24（悉尼），本次核验的生产提交为 [`f9bb78a`](https://github.com/LoveMiku831/Agentship/commit/f9bb78ad6043439fbf6adca9afd999e8e297d49c)。当前结果见 S1–S4 和 [验收记录](ACCEPTANCE.md)。M0–M8 保留原实施阶段的历史结果。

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
| S1 初始化 | `PASS_MOCK`。[main CI](https://github.com/LoveMiku831/Agentship/actions/runs/51507341959) 及 [手动 Mock](https://github.com/LoveMiku831/Agentship/actions/runs/51502239510) 成功。main 要求 PR 与三项 CI 检查。 |
| S2 外部服务 | `PASS_LIVE`。真实 Linear 签名和 HTTP 200、D1 接单去重、范围拦截、自动评论、定时任务和 [Pages 自动发布](https://github.com/LoveMiku831/Agentship/actions/runs/51507341866) 已验证。详见 [外部预检](delivery/EXTERNAL_SETUP.md)。 |
| S3 模型配置 | PASS_LIVE · 已核对 Worker 与 main 策略。独立免费项目的 Gemini 3.1 Flash-Lite 完成真实编码，3.5 Flash-Lite 完成规划。无付费回退。 |
| S4 真实验收 | PASS_LIVE · 用户合并 #7 后，Pages 发布并通过生产复验，Worker 自动回写部署链接，将工单转到 Done。 [手动](https://github.com/LoveMiku831/Agentship/pull/6) 与 [Linear](https://github.com/LoveMiku831/Agentship/pull/7) 真实候选和 CI 通过。 |

[日常工单与人工审核](HUMAN_ACTIONS.md) · [实测用量与发布证据](ACCEPTANCE.md)
