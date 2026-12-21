# Contributing to Shikigami

[简体中文](README.md) · [English](README.en.md)

## 报告问题 / Report an issue

请写明平台、Bun 和 OCS 版本、复现步骤、预期行为和实际结果。涉及交接时，请说明任务是在后台运行、接入 Rex，还是正在切换。请使用虚构的消息和 ID。

Include the platform, Bun and OCS versions, steps to reproduce, expected result and actual result. For handoff bugs, tell us whether the run was in the background, attached to Rex or switching between the two.

**不要上传私人记录。** Keep real chat messages, tokens, account IDs, SQLite files and migration exports out of issues, patches and test fixtures. Report sensitive issues privately to the maintainer before publishing details.

## 本地开发 / Development

```sh
bun install --frozen-lockfile --ignore-scripts
bun src/cli.ts help
bun test test/engine.test.ts
```

| Area | Code | Tests |
| --- | --- | --- |
| Task lifecycle and authorization | [Engine](src/engine.ts), [policy](src/policy.ts) | [Engine tests](test/engine.test.ts) |
| User identity and polling | [Service](src/service.ts), [Lark adapter](src/lark-user.ts) | [User workflow](test/user.test.ts) |
| Session handoff and shutdown | [CLI](src/cli.ts), [lease](src/lease.ts) | [Crash recovery](test/lease.test.ts) |
| Message routing and groups | [Messages](src/lark.ts), [party](src/party/) | [Routing](test/lark.test.ts), [group tests](test/party/) |
| Worker isolation | [Worker](scripts/worker.ts), [sandbox](scripts/isolated.ts) | [Sandbox rehearsal](test/sandbox.sh) |

## 提交修改 / Pull requests

- 一次修改聚焦一个明确的行为，说明用户能观察到的变化。Keep each change focused and describe the user-visible effect.
- 修复缺陷时附上回归测试。Use disposable state and test doubles for Lark, models and production actions.
- 涉及重试时覆盖结果未知、重启和重复事件。Include ambiguous outcomes, restarts and duplicate events when changing retry behavior.
- 新增命令或调整权限时同步两份首页与相关文档。Update both READMEs and the relevant guide when changing commands or permissions.

[CI](.github/workflows/ci.yml) checks types, runs the Bun test suite, builds the macOS binary and exercises the installer. In your pull request, separate simulated tests from real-account or device verification.
