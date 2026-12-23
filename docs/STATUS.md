# 交付状态

2026-12-24（悉尼），[维护 PR #3](https://github.com/LoveMiku831/Agentship/pull/3) 已人工合并。已验证的生产版本为 `86986f7286a81b78dcbc8e3680207dceaf1ccdcb`。以下 M0–M8 为原实施阶段的历史记录，本轮以 S1–S4 为准。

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
| S1 初始化 | `PASS_MOCK`。[main CI](https://github.com/LoveMiku831/Agentship/actions/runs/51362583604) 及 [手动 Mock](https://github.com/LoveMiku831/Agentship/actions/runs/51363266113) 成功。main 要求 PR 与三项 CI 检查。 |
| S2 外部服务 | `PASS_LIVE`。真实 Linear 签名和 HTTP 200、D1 接单去重、范围拦截、自动评论、定时任务和 [Pages 自动发布](https://github.com/LoveMiku831/Agentship/actions/runs/51362583677) 已验证。详见 [外部预检](delivery/EXTERNAL_SETUP.md)。 |
| S3 模型配置 | `PASS_LOCAL` 静态路由与费率，`PASS_LIVE` 认证账本和 Worker 与 main 策略一致性。真实模型可用性和工具调用仍为 `BLOCKED_EXTERNAL`。 |
| S4 真实验收 | `BLOCKED_EXTERNAL`。未获付费授权，模型密钥未设置。手动单仅预览，Linear 产品单未加 ai-ready。尚无自动产品 PR、对应发布和 Done 回写样本。 |

恢复时先按 [接入清单](HUMAN_ACTIONS.md) 回查外部状态，再补录 [验收证据](ACCEPTANCE.md)。部署前核对 main 和 Worker 策略，保留人工合并门禁。
