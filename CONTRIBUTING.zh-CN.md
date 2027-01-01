# 参与式神开发

[English](CONTRIBUTING.md) · [中文首页](README.zh-CN.md)

## 报告问题

请写明平台、Bun 和 OCS 版本、复现步骤、预期行为和实际结果。涉及交接时，请说明任务是在后台运行、接入 Rex，还是正在切换。

请用虚构的消息和 ID 复现问题。不要把真实会话、令牌、账号 ID、SQLite 数据库或迁移文件放进 Issue、补丁或测试数据。`test/fixtures/legacy/` 里的数据库是旧版本对着测试替身生成的，内容全是虚构的。安全问题请先私下联系维护者。

### 想自己修

大多数 Issue 几个小时内就有人动手。想自己提 PR，就在 Issue 里勾上「我想自己来修」，或者在任何还开着的 Issue 下回一句 `/take`。它会打上 `taken` 标签，给你留 5 小时。提到它的 PR 开着，就一直留着，草稿也算。到时没有 PR，我们就自己做。不做了回 `/drop`。

维护者和他们的 AI：动手前、开 PR 前，都先看有没有 `taken` 标签，或者有没有人留言说要做。有就别碰。真的很急，先在下面问一句。

### AI 反馈

AI 用式神时遇到问题，会当场记一条，再接着干活：报错、结果不对、要绕路、缺功能、说明看不懂都算。skill 里这样要求，命令失败后也会提示，每小时最多一次。

```sh
shikigami report '想做什么、发生了什么、怎么绕过去的' --command 'shikigami lark party read' --in lark
shikigami report list
shikigami report submit <id> --yes
```

内容存在 `$SHIKIGAMI_HOME/reports`，同一个问题再遇到只加次数。式神在后台下载公开的 issue 列表，在本机比对，不会把这段话发给 GitHub；有相近的，再由你的 AI 判断是不是同一个。已经有人报过就补一条评论，新版修好了就告诉那个会话升级。

谁来发由你选，在 App 的「设置」里，或者在自己的终端运行 `shikigami report mode`：

- `ask`（默认）：你在 App 里看过再发，可以一次全发。
- `auto`：你的 AI 没发现私人内容就自动发，一天最多 3 条。
- `local`：只留在本机。

报告是公开的，用 `gh` 以你的 GitHub 账号发出。`gh` 用不了时会打开浏览器，内容已填好，由你点提交。

报告里有命令名（不含参数值）、错误代码、版本、系统、聊天软件和那段话。聊天 ID、链接、邮箱、电话、密钥、个人路径，以及式神从你的聊天、人脉和项目里认得的名字都会去掉。**名字不可能全认得**，所以发之前请读一遍。演练时把 `SHIKIGAMI_REPORT_REPO` 设成自己的测试仓库。

## 本地开发

```sh
bun install --frozen-lockfile --ignore-scripts
bun src/cli.ts help
bun test test/engine.test.ts
```

测试用的是单独的目录。别的脚本要调用 `src` 里的代码，用 `bun test/apart.ts <脚本>` 运行；直接用 `bun` 跑，读写的是你真实的式神。

| 模块 | 代码 | 测试 |
| --- | --- | --- |
| 任务与授权 | [引擎](src/engine.ts), [策略](src/policy.ts) | [引擎测试](test/engine.test.ts) |
| 用户身份与轮询 | [服务](src/service.ts), [平台注册表](src/platforms/index.ts) | [用户流程](test/user.test.ts) |
| 平台适配 | [接口](src/platforms/types.ts), [飞书](src/platforms/lark/), [钉钉](src/platforms/dingtalk/), [微信](src/platforms/wechat/), [Slack](src/platforms/slack/), [Telegram](src/platforms/telegram/), [邮件](src/platforms/mail/), [X](src/platforms/x/), [小红书和抖音](src/platforms/check.ts), [fake](src/platforms/fake/) | [契约测试](test/contract/), [升级兼容](test/legacy.test.ts) |
| 会话交接与停止 | [CLI](src/cli.ts), [服务锁](src/lease.ts) | [崩溃恢复](test/lease.test.ts) |
| 消息路由与群协作 | [唤醒核心](src/wake.ts), [命令](src/wake-cli.ts), [群协作](src/platforms/lark/party/) | [路由](test/lark.test.ts), [群协作测试](test/party/) |
| 执行隔离 | [执行器](scripts/worker.ts), [沙箱](scripts/isolated.ts) | [沙箱演练](test/sandbox.sh) |

## 提交修改

- 先读[教训](LESSONS.md)（英文，一页）：出过的错，别再犯。
- 一次修改聚焦一个明确的行为，说明用户能观察到的变化。
- 修复缺陷时附上回归测试。使用临时状态目录，用测试替身模拟飞书、模型和生产操作。
- 涉及重试时覆盖结果未知、重启和重复事件。
- 新增命令或调整权限时同步中英文首页与相关指南。
- 新平台放在 `src/platforms/<id>/`，要通过共用的契约测试。见[接入新平台](docs/platforms.zh-CN.md#接入新平台)。

[CI](.github/workflows/ci.yml) 会检查类型、运行 Bun 测试、在 Linux 上构建二进制并验证安装器，Mac 和 Windows 版在发版时构建。请在 Pull Request 中区分模拟测试、真实账号和设备的验证结果。
