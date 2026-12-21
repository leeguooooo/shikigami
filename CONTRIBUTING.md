# Contributing to Shikigami

[Home](README.md) · [简体中文](CONTRIBUTING.zh-CN.md)

## Report an issue

Include the platform, Bun and OCS versions, steps to reproduce, expected result and actual result. Use fictional messages and IDs. For handoff bugs, tell us whether the run was in the background, attached to Rex or switching between the two.

**Protect private data.** Keep real chat messages, tokens, account IDs, SQLite files and migration exports out of issues, patches and test fixtures. The one database in `test/fixtures/legacy/` is synthetic, written by an older build against test doubles. Report sensitive issues privately to the maintainer before publishing details.

## Development

```sh
bun install --frozen-lockfile --ignore-scripts
bun src/cli.ts help
bun test test/engine.test.ts
```

| Area | Code | Tests |
| --- | --- | --- |
| Task lifecycle and authorization | [Engine](src/engine.ts), [policy](src/policy.ts) | [Engine tests](test/engine.test.ts) |
| User identity and polling | [Service](src/service.ts), [platform registry](src/platforms/index.ts) | [User workflow](test/user.test.ts) |
| Platform adapters | [Interfaces](src/platforms/types.ts), [Lark](src/platforms/lark/), [DingTalk](src/platforms/dingtalk/), [WeChat](src/platforms/wechat/), [Slack](src/platforms/slack/), [Telegram](src/platforms/telegram/), [fake](src/platforms/fake/) | [Contract tests](test/contract/), [upgrade](test/legacy.test.ts) |
| Session handoff and shutdown | [CLI](src/cli.ts), [lease](src/lease.ts) | [Crash recovery](test/lease.test.ts) |
| Message routing and groups | [Wake core](src/wake.ts), [commands](src/wake-cli.ts), [party](src/platforms/lark/party/) | [Routing](test/lark.test.ts), [group tests](test/party/) |
| Worker isolation | [Worker](scripts/worker.ts), [sandbox](scripts/isolated.ts) | [Sandbox rehearsal](test/sandbox.sh) |

## Pull requests

- Keep each change focused and describe the user-visible effect.
- Include a regression test for bug fixes. Use disposable state and test doubles for Lark, models and production actions.
- Cover ambiguous outcomes, restarts and duplicate events when changing retry behavior.
- Update both READMEs and the relevant guides when commands or permissions change.
- New platforms go in `src/platforms/<id>/` and must pass the shared contract tests. See [Writing a platform](docs/platforms.md#adding-a-platform).

[CI](.github/workflows/ci.yml) checks types, runs the Bun test suite, builds the macOS binary and exercises the installer. In your pull request, separate simulated tests from real-account or device verification.
