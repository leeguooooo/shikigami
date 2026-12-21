# 参与式神开发

[English](CONTRIBUTING.md) · [中文首页](README.zh-CN.md)

## 报告问题

请写明平台、Bun 和 OCS 版本、复现步骤、预期行为和实际结果。涉及交接时，请说明任务是在后台运行、接入 Rex，还是正在切换。

请用虚构的消息和 ID 复现问题。不要把真实会话、令牌、账号 ID、SQLite 数据库或迁移文件放进 Issue、补丁或测试数据。`test/fixtures/legacy/` 里的数据库是旧版本对着测试替身生成的，内容全是虚构的。安全问题请先私下联系维护者。

## 本地开发

```sh
bun install --frozen-lockfile --ignore-scripts
bun src/cli.ts help
bun test test/engine.test.ts
```

| 模块 | 代码 | 测试 |
| --- | --- | --- |
| 任务与授权 | [引擎](src/engine.ts), [策略](src/policy.ts) | [引擎测试](test/engine.test.ts) |
| 用户身份与轮询 | [服务](src/service.ts), [平台注册表](src/platforms/index.ts) | [用户流程](test/user.test.ts) |
| 平台适配 | [接口](src/platforms/types.ts), [飞书](src/platforms/lark/), [钉钉](src/platforms/dingtalk/), [微信](src/platforms/wechat/), [Slack](src/platforms/slack/), [Telegram](src/platforms/telegram/), [fake](src/platforms/fake/) | [契约测试](test/contract/), [升级兼容](test/legacy.test.ts) |
| 会话交接与停止 | [CLI](src/cli.ts), [服务锁](src/lease.ts) | [崩溃恢复](test/lease.test.ts) |
| 消息路由与群协作 | [唤醒核心](src/wake.ts), [命令](src/wake-cli.ts), [群协作](src/platforms/lark/party/) | [路由](test/lark.test.ts), [群协作测试](test/party/) |
| 执行隔离 | [执行器](scripts/worker.ts), [沙箱](scripts/isolated.ts) | [沙箱演练](test/sandbox.sh) |

## 提交修改

- 一次修改聚焦一个明确的行为，说明用户能观察到的变化。
- 修复缺陷时附上回归测试。使用临时状态目录，用测试替身模拟飞书、模型和生产操作。
- 涉及重试时覆盖结果未知、重启和重复事件。
- 新增命令或调整权限时同步中英文首页与相关指南。
- 新平台放在 `src/platforms/<id>/`，要通过共用的契约测试。见[接入新平台](docs/platforms.zh-CN.md#接入新平台)。

[CI](.github/workflows/ci.yml) 会检查类型、运行 Bun 测试、构建 macOS 二进制并验证安装器。请在 Pull Request 中区分模拟测试、真实账号和设备的验证结果。
