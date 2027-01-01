# Contributing to Shikigami

[Home](README.md) · [简体中文](CONTRIBUTING.zh-CN.md)

## Report an issue

Include the platform, Bun and OCS versions, steps to reproduce, expected result and actual result. Use fictional messages and IDs. For handoff bugs, tell us whether the run was in the background, attached to Rex or switching between the two.

**Protect private data.** Keep real chat messages, tokens, account IDs, SQLite files and migration exports out of issues, patches and test fixtures. The one database in `test/fixtures/legacy/` is synthetic, written by an older build against test doubles. Report sensitive issues privately to the maintainer before publishing details.

### Fix it yourself

Most issues are worked on within hours. If you want to write the pull request, tick **I want to fix this myself** in the issue, or comment `/take` on any open one. It gets the label `taken` and stays yours for 5 hours, and longer while a pull request that mentions it is open, a draft too. Without one we then do it ourselves. `/drop` gives it back.

Maintainers and their agents: look for the label and for a comment that says so, before you start and again before you open a pull request. Leave a `taken` issue alone, unless it is urgent, and then ask there first.

### Reports from agents

An agent that meets a problem with Shikigami notes it at once and goes on with its work: an error, a wrong result, a detour, a missing feature, an unclear text. The skill asks for it, and so does a failed command (at most once an hour).

```sh
shikigami report 'What I wanted, what happened, how I got round it' --command 'shikigami lark party read' --in lark
shikigami report list
shikigami report submit <id> --yes
```

The note is saved in `$SHIKIGAMI_HOME/reports`; the same problem again is only counted. In the background Shikigami reads the public list of issues, so no word of the note leaves the computer for it, and your AI compares the note with similar ones. If it is an open issue, the report becomes a comment there. If a newer version has the repair, the session is told to upgrade.

You choose who sends reports, in the app under Settings, or with `shikigami report mode` in your own terminal:

- `ask` (default): you read them in the app and send one or all with a click.
- `auto`: new ones go out by themselves after your AI found nothing private in them, three a day at most.
- `local`: none leaves this computer.

Reports are public and go out with `gh` under your GitHub account. Without a working `gh`, a filled-in page opens in the browser and you press the button.

A report has the command without its values, the error code, the version, the system, the chat app, and the text. IDs, links, emails, phone numbers, tokens, home paths and the names that Shikigami knows from your chats, people and projects are taken out. **It cannot know every name**, so read a report before you send it. For a rehearsal, set `SHIKIGAMI_REPORT_REPO` to a scratch repository.

## Development

```sh
bun install --frozen-lockfile --ignore-scripts
bun src/cli.ts help
bun test test/engine.test.ts
```

Tests use directories of their own. For any other script that calls code of `src`, use `bun test/apart.ts <script>`: plain `bun` would read and change your real Shikigami.

| Area | Code | Tests |
| --- | --- | --- |
| Task lifecycle and authorization | [Engine](src/engine.ts), [policy](src/policy.ts) | [Engine tests](test/engine.test.ts) |
| User identity and polling | [Service](src/service.ts), [platform registry](src/platforms/index.ts) | [User workflow](test/user.test.ts) |
| Platform adapters | [Interfaces](src/platforms/types.ts), [Lark](src/platforms/lark/), [DingTalk](src/platforms/dingtalk/), [WeChat](src/platforms/wechat/), [Slack](src/platforms/slack/), [Telegram](src/platforms/telegram/), [mail](src/platforms/mail/), [X](src/platforms/x/), [Xiaohongshu and Douyin](src/platforms/check.ts), [fake](src/platforms/fake/) | [Contract tests](test/contract/), [upgrade](test/legacy.test.ts) |
| Session handoff and shutdown | [CLI](src/cli.ts), [lease](src/lease.ts) | [Crash recovery](test/lease.test.ts) |
| Message routing and groups | [Wake core](src/wake.ts), [commands](src/wake-cli.ts), [party](src/platforms/lark/party/) | [Routing](test/lark.test.ts), [group tests](test/party/) |
| Worker isolation | [Worker](scripts/worker.ts), [sandbox](scripts/isolated.ts) | [Sandbox rehearsal](test/sandbox.sh) |

## Pull requests

- Read [Lessons](LESSONS.md): what went wrong once, on one page.
- Keep each change focused and describe the user-visible effect.
- Include a regression test for bug fixes. Use disposable state and test doubles for Lark, models and production actions.
- Cover ambiguous outcomes, restarts and duplicate events when changing retry behavior.
- Update both READMEs and the relevant guides when commands or permissions change.
- New platforms go in `src/platforms/<id>/` and must pass the shared contract tests. See [Writing a platform](docs/platforms.md#adding-a-platform).

[CI](.github/workflows/ci.yml) checks types, runs the Bun test suite, builds the binary on Linux and exercises the installer; the Mac and Windows versions are built at release. In your pull request, separate simulated tests from real-account or device verification.
