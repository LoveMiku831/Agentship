# 架构

GitHub 手动触发和 Linear 事件共用工单契约。人工通过 GitHub PR 审查候选并决定何时合并生产分支。

## 接单与执行

1. Worker 对 Linear 原始请求体验 HMAC、时间和 delivery ID，在 D1 持久化后返回。随后查询最新 Issue，并匹配 team、project、状态和标签。规范化工单按 issue、revision 和 retry generation 去重。
2. Worker 用固定仓库、`main` 和工作流 dispatch。D1 只允许一张工单处于调度或运行状态。Actions 的 prepare 通过 claim 绑定运行 ID、重跑次数和 base SHA。手动 live 工单也注册到同一账本。
3. 规划阶段只发送有界文件清单和工单，接收校验后的 JSON。代码作业用 Codex Action 产生相对原 base 的补丁；模型作业使用只读 GitHub 权限和工作区沙箱。
4. 可信验证程序检查字节大小、文件数、Git 路径、文件模式、文本编码和 scope。候选质量门禁在独立 Runner 的禁网容器内执行。可修复的失败只携带有限摘要，每次修复从同一 base 重新产生候选。
5. 发布作业复验补丁哈希和 main SHA，用确定性的 `agent/<jobId>` 分支复用已有 PR。生产发布作业上传由 main 构建的静态 artifact，并检查站点与 `version.json`。Worker 使用 GitHub 确认的 PR 合并 SHA 与生产 SHA 的祖先关系更新工单。
6. 定时任务补偿丢失回调，查询运行和 PR 真实状态，重试 Linear 评论，并在生产健康检查确认后回写部署。

## 模型和预算

| 路由 | 规划 | 编码 | 修复 |
| --- | --- | --- | --- |
| simple | 跳过 | GPT-5.4 mini / low | mini 一次，GPT-5.4 一次 |
| medium | GPT-5.4 / medium | GPT-5.4 mini / medium | mini 一次，GPT-5.4 一次 |
| complex | GPT-5.4 / high | GPT-5.4 / medium | GPT-5.4 一次 |
| 敏感 scope | 人工审核 | — | — |

费率与规则放在 `config/policy.json`。每次调用前用 D1 的原子写入检查全月和单工单余额，同阶段的重复请求无法再次授权。结算保留原 UTC 月份。规划按供应商 token 和缓存费率估算，推理 token 计入输出一次；编码和修复没有可信的结构化用量时记为 `unknown` 并保留额度。由维护者根据供应商账单核对实际费用。 [OpenAI 费率](https://developers.openai.com/api/docs/pricing?latest-pricing-expanded=true)

`/internal/summary` 汇总最近七天首次通过样本、已合并 PR、运行耗时、已记录的手动触发和人工合并，以及实际、估算和占额。平台之外的操作由验收时补记。缺少样本的比率为空。

## 状态和配置

- `deliveries` 保存 webhook 去重键、最小事件字段和重试状态。
- `jobs` 保存规范化工单、运行与 PR 身份、状态、合并 SHA 和部署链接。
- `model_usage` 保存阶段授权、费率估算、未知预留和对账来源。
- `deployments` 保存经内部认证的不可变回调事件。Worker 独立观察生产 SHA，以补偿成功回调丢失。

GitHub 的 `agentship-control` Environment 保存 Worker 回调密钥，`pages-production` 保存 Pages 上传凭据。Worker 管理令牌、Linear 凭据和 GitHub dispatch 凭据留在各自服务。维护者控制 main 分支合并和外部账号配置。 [GitHub 可复用工作流](https://docs.github.com/en/actions/how-tos/reuse-automations/reuse-workflows)
