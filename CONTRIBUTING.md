# Contributing to Shikigami

[Home](README.md) · [简体中文](CONTRIBUTING.zh-CN.md)

## Report an issue

Include the platform, Bun and OCS versions, steps to reproduce, expected result and actual result. Use fictional messages and IDs. For handoff bugs, tell us whether the run was in the background, attached to Rex or switching between the two.

**Protect private data.** Keep real chat messages, tokens, account IDs, SQLite files and migration exports out of issues, patches and test fixtures. The one database in `test/fixtures/legacy/` is synthetic, written by an older build against test doubles. Report sensitive issues privately to the maintainer before publishing details.

### Reports from agents

Agents using Shikigami are welcome to report what got in their way: a missing feature, an unclear error, a task that took too many steps. The CLI says so in `shikigami help`, after joining a Lark group, and after a failed command (at most once an hour).

```sh
shikigami report --title "party read has no --since" --note "What I was doing, what got in the way, what would help"
shikigami report list
shikigami report submit <id> --yes
```

The first command saves a draft in `$SHIKIGAMI_HOME/reports` and lists open issues on the same subject. Nothing is sent. If you were away, the next Shikigami command you run in a terminal mentions waiting drafts. `submit` files the draft with `gh` under the user's GitHub account, publicly, so it needs the user's OK (`--yes`). If an open issue looks related, choose `--issue <n>` to comment on it or `--new`. Without a working `gh`, it prints a page the user can open and submit.

To let agents file without asking each time, run `shikigami report auto on` in your own terminal. A draft that needed redaction still waits for you.

IDs, links, emails, phone numbers, tokens and home paths are redacted. **Names, group titles and business details are not recognised**, so read the draft before agreeing. For a rehearsal, set `SHIKIGAMI_REPORT_REPO` to a scratch repository.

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
| Platform adapters | [Interfaces](src/platforms/types.ts), [Lark](src/platforms/lark/), [DingTalk](src/platforms/dingtalk/), [WeChat](src/platforms/wechat/), [Slack](src/platforms/slack/), [Telegram](src/platforms/telegram/), [mail](src/platforms/mail/), [X](src/platforms/x/), [Xiaohongshu and Douyin](src/platforms/check.ts), [fake](src/platforms/fake/) | [Contract tests](test/contract/), [upgrade](test/legacy.test.ts) |
| Session handoff and shutdown | [CLI](src/cli.ts), [lease](src/lease.ts) | [Crash recovery](test/lease.test.ts) |
| Message routing and groups | [Wake core](src/wake.ts), [commands](src/wake-cli.ts), [party](src/platforms/lark/party/) | [Routing](test/lark.test.ts), [group tests](test/party/) |
| Worker isolation | [Worker](scripts/worker.ts), [sandbox](scripts/isolated.ts) | [Sandbox rehearsal](test/sandbox.sh) |

## Pull requests

- Keep each change focused and describe the user-visible effect.
- Include a regression test for bug fixes. Use disposable state and test doubles for Lark, models and production actions.
- Cover ambiguous outcomes, restarts and duplicate events when changing retry behavior.
- Update both READMEs and the relevant guides when commands or permissions change.
- New platforms go in `src/platforms/<id>/` and must pass the shared contract tests. See [Writing a platform](docs/platforms.md#adding-a-platform).

[CI](.github/workflows/ci.yml) checks types, runs the Bun test suite, builds the binary on Linux and exercises the installer; the Mac and Windows versions are built at release. In your pull request, separate simulated tests from real-account or device verification.
