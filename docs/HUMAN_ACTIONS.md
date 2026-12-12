# 人工操作

真实集成当前为 BLOCKED_EXTERNAL。终端没有可用的 Cloudflare 登录，Linear API 密钥和配置 ID 未发现。GitHub API 已确认仓库缺少 OPENAI_API_KEY、四个部署变量，以及 Actions 创建 PR 的权限。两个 GitHub Environment 的密钥未能核实。

1. GitHub 管理员在 Actions General 启用 Actions 创建 PR，并在仓库 Secrets 添加启用 API 计费的项目密钥。将 Worker 回调密钥放在 `agentship-control` Environment，Pages token 放在 `pages-production` Environment。校验两个环境允许 main。
2. 用已授权 Cloudflare 账号选择 D1、Worker 和 Direct Upload Pages，录入 Worker 与 Pages 配置。为已选仓库创建带 Actions 写权限、Contents 和 Pull requests 读权限的 dispatch 凭据。
3. 选择 Linear team、project、Ready 状态和标签，给 Worker 配置 Linear API 密钥。在 Linear 新建指向 Worker `/webhooks/linear` 的 Issue webhook 并同步签名密钥。
4. 审查并人工合并 [实施 PR #2](https://github.com/LoveMiku831/Agentship/pull/2)。按配置指南确认 Worker 健康和账本，再批准小额试运行。先执行一个真实手动工单和一个真实 Linear 工单，检查各自的产品 PR、CI 和结果回写。
5. 人工合并通过审核的产品 PR。确认 Pages 的 `/version.json` 与这次发布的 main SHA 相同，并检查对应 Linear 工单的部署评论。

完整参数和验证命令见 [配置与继续验收](setup.md)。凭据通过平台界面或受信任终端设置。

使用其他模型时，只配置选定路由对应的 GitHub 仓库 Secret。将同一已审核的 `config/policy.json` 发布到 Worker 和 main，确认指纹匹配。合并后首先手动运行 main 上的 `mock`，再按账户批准的额度执行真实单供应商与混合工单。
