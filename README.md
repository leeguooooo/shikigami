<p align="center">
  <img src="docs/assets/handoff.png" width="100%" alt="A paper plane passes from a human hand at sunrise to a fox spirit under the stars">
</p>

<h1 align="center">
  <img src="docs/assets/shikigami.png" width="48" alt=""> Shikigami · 式神
</h1>

<p align="center"><strong>Covers for you whenever something comes up.</strong><br>It works from your own accounts and picks up what you were doing. Say a word, and it is yours again.</p>
<p align="center">
  <a href="https://github.com/leeguooooo/shikigami/actions/workflows/ci.yml"><img src="https://github.com/leeguooooo/shikigami/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-20375D" alt="MIT License"></a>
  <a href="https://bun.sh/"><img src="https://img.shields.io/badge/runtime-Bun-F3AE54" alt="Bun"></a>
  <a href="docs/configuration.md"><img src="https://img.shields.io/badge/status-preview-B83A30" alt="Preview"></a>
</p>

<p align="center">
  English · <a href="README.zh-CN.md">简体中文</a> &nbsp; | &nbsp;
  <a href="#you-and-it-interchangeably">Seamless handover</a> · <a href="#on-call-around-the-clock">On call</a> · <a href="#architecture">Architecture</a> · <a href="#quick-start">Quick start</a> · <a href="docs/configuration.md">Configuration</a> · <a href="docs/operations.md">Operations</a> · <a href="CONTRIBUTING.md">Contributing</a>
</p>

A teammate messages you at 2 a.m. “Login is returning 500 again.” If the request ID is missing, a useful reply is “Can you send the request ID?” If they follow up with “Found it, wrong environment,” the best reply is silence.

**Try one conversation first.** After [setup](#quick-start), send `Shikigami` to yourself in Lark. Pick a test chat in the menu and confirm the name. Ask a teammate to send a question, then reply in that same chat to take over. Check the [controls](#controls-and-safety) before extending coverage to a group or all of Lark.

## You and it, interchangeably

You go into a meeting, to bed or on to something else, and Shikigami steps in. When you come back, you carry on from where it stopped.

- **Your own accounts.** It answers Lark and WeChat from the account you are signed in to. There is no bot to add to a group, and colleagues keep writing to you where they always do.
- **You keep working the way you do.** Chats stay in Lark, code stays in Claude Code or Codex. When a colleague answers in the group, the coding session that asked wakes up and carries on with its context.
- **Handing over and taking back are quick.** Send yourself `Shikigami cover Alex` in Lark, confirm, and it answers. Say something in that chat, and it is yours again.
- **You can see it work.** With [Rex](docs/oncall.md), a chat you hand over is a tab. Open it to see what is going on, or type into it. On-call also runs without Rex.
- **It learns how you write and who does what.** Drafts follow [your chat style](docs/configuration.md#chat-style). It learns [duties](docs/oncall.md#who-does-what) from chats only if you turn that on, and uses only what you confirmed.
- **Light to run.** One program on your own computer. It brings no model: replies and code are written by the AI tools you already have.

> [!NOTE]
> **Developer preview.** Start in shadow mode with one test task. Task dispatch requires a configured worker. On-call chat coverage is separate and sends real messages when activated. Try a [two-account drill](docs/oncall.md#rehearse-with-a-second-account) first.

## On call around the clock

Let Shikigami answer Lark from your account while you are asleep, in a meeting or off work. It runs on one Mac that stays awake, with no Lark app to register and no second account.

Send yourself `Shikigami` in Lark and tap a reaction below the menu: ☕ for a person, 🎉 for a group, 🔥 for all chats, then ✅ to confirm. Or send one line:

| Send to yourself | Result |
| --- | --- |
| `Shikigami cover Alex` | Answers your direct chat with Alex |
| `Shikigami cover group Login QA` | Answers in that group |
| `Shikigami cover all` | Answers across Lark, including new chats |
| `Shikigami status` | Shows who is covered and what is waiting for you |
| `Shikigami take back` | Stops everywhere and sends a handoff report |

- **It looks at what was waiting.** Handing over one person or group opens a session in Rex. It checks the messages you had not answered and drafts replies for you to approve.
- **Step in at any time.** Speak in a chat and it is yours again. A draft that has not been sent is cancelled.
- **It stops when unsure.** It can leave a message unanswered. If it cannot handle a message or confirm delivery, it pauses that chat until you look.
- **Groups keep their agent.** A group followed by a coding session is still answered by that session. With all chats covered, on-call steps in if the session goes offline. Once it has been closed for about half an hour, Shikigami asks whether to choose another.
- **The state is visible.** In Rex, the tab of a session that follows a group shows 🟢 following, 🔴 cut off or ⚪ no longer following. The on-call tab shows the service state and recent replies.

On-call needs macOS and Lark. It can also answer [WeChat chats](docs/oncall.md#wechat) that you choose. It stops while the Mac sleeps, is offline or has an expired login. See the [on-call guide](docs/oncall.md) for setup and limits.

If the client and backend teams need to debug together, [join an existing Lark group](docs/party.md) or create one. Running this command creates a private group and invites the people listed.

```sh
shikigami lark party new "Login API returns 500" --with client@example.com,backend@example.com
```

## A handoff in practice

You start investigating a login failure before leaving for the evening. Later, you want to see what the agent has found.

| When | What you do | What stays in place |
| --- | --- | --- |
| Before leaving | Confirm a query in a task comment | The task, project and scope of your approval |
| During a run | Find its ID with `runs` and open Rex with `attend` | The same process, run ID and working directory |
| When stepping away | Detach with `background` | The worker continues running |
| When returning | Review the result and any pending decisions | Evidence and prior results for a follow-up turn |

```sh
shikigami runs
shikigami attend "$RUN_ID"
shikigami background "$RUN_ID"
```

Set `RUN_ID` to the ID of an active run. The Rex console supports pause, continue, detach and cancel. Host permission prompts still require your attention.

## Architecture

[![Shikigami architecture. Tasks from Lark or DingTalk pass through a platform adapter, authorization and scheduling to OCS. Rex controls the same run. Verified results return through an outbox, while one reply poller per chat platform wakes the original session.](docs/assets/architecture.svg)](docs/assets/architecture.svg)

**Two paths share one signed-in identity.** The task controller schedules new work and checks the result. The reply poller wakes an existing session with `ocs dm`. It keeps its own cursors under `$OCS_HOME/<platform>`, separate from the task database.

- **Platforms handle conversation.** Each one is an adapter over the platform's own CLI, signed in as you: [lark-cli](https://github.com/larksuite/cli) for Lark, [dws](https://github.com/DingTalk-Real-AI/dingtalk-workspace-cli) for DingTalk, wechat-use for WeChat, Slack's Web API with your own user token, Telegram's MTProto as your account, mail-use for mail, chrome-use for public replies on X, and the [X API for incoming private messages](docs/platforms.md#x-direct-messages). The default Lark setup requires no new app.
- **Shikigami tracks the handoff.** Local SQLite records events, approvals, runs, outgoing messages and audit history. After a restart, the controller checks each run by ID and holds uncertain work for review.
- **[Open Cross Session](https://github.com/leeguooooo/open-cross-session) (OCS) manages execution.** Check `ocs capabilities` for managed runs and available hosts such as Codex, Claude Code and Pi. The bundled isolated worker targets macOS.

## Quick start

Install on macOS or Linux. The installer downloads a matching binary from [GitHub Releases](https://github.com/leeguooooo/shikigami/releases), verifies SHA-256 and creates the `shiki` alias if the name is available.

```sh
curl -fsSL https://raw.githubusercontent.com/leeguooooo/shikigami/main/install.sh | sh
shikigami --version
shikigami help
```

The installer also puts a [skill](skills/shikigami/SKILL.md) into Claude Code, Codex and Pi if they are on this computer, and `shikigami upgrade` keeps it current. Open a new session and say what you need, for example “follow this Lark group” or “who is covered right now?”. You do not have to learn the commands. `shikigami skill uninstall` removes it, and `SHIKIGAMI_INSTALL_SKILL=0` leaves it out.

Windows x64 (PowerShell). Reopen the terminal after installation.

```powershell
irm https://raw.githubusercontent.com/leeguooooo/shikigami/main/install.ps1 | iex
```

To find a closed Claude Code or Codex session and carry on with it, see [Go back to a session](docs/sessions.md).

For [on-call coverage](docs/oncall.md) on macOS, use v0.4.0 or later for automatic group fallback. With OCS, Codex and Lark CLI ready, run `shikigami lark oncall install` from a trusted Git checkout. Send yourself `Shikigami` to open the menu. Coverage starts only when you select a scope.

To upgrade, run `shikigami upgrade` (`--check` only looks). A running `shikigami serve` switches to the new binary once no task is running. Versions before 0.2.0 have no `upgrade`: rerun the install line once. For daily upgrades of shikigami and the other tools you installed, use the [use manager](https://github.com/leeguooooo/plugins/blob/main/docs/use-manager.md) (`use auto enable`, off by default).

Already using `ocs lark`? [Move the poller](docs/lark.md#migrate-from-ocs-lark) while keeping your existing watches and group memberships.

| Goal | Guide |
| --- | --- |
| Poll one task without sending replies | [Shadow mode](docs/configuration.md#shadow-mode) |
| Have Lark answered while you are away | [On call](docs/oncall.md) |
| Let a colleague decide for a group or a project | [Let somebody else decide](docs/delegates.md) |
| Have somebody asked later, and hear the answer | [Follow-ups](docs/oncall.md#follow-ups-ask-somebody-later) |
| Wake a session when a colleague replies | [Lark messages](docs/lark.md) · [DingTalk, WeChat, Slack, Telegram, mail and X](docs/platforms.md#message-wake) |
| Look at Xiaohongshu or Douyin comments once, by hand | [Xiaohongshu and Douyin](docs/platforms.md#xiaohongshu-and-douyin) |
| Give a direct chat to a session of its own | [Hand a chat over](docs/handoff.md) |
| Run tasks from DingTalk todos | [Platforms](docs/platforms.md#dingtalk) |
| Add another chat or task platform | [Writing a platform](docs/platforms.md#adding-a-platform) |
| Follow mentions and replies in a support group | [Group collaboration](docs/party.md) |
| Configure a worker and review permissions | [Execution boundaries](docs/configuration.md#execution-boundaries) |
| Recover after an interruption or verify a shutdown | [Operations](docs/operations.md#recovery-and-shutdown) |

<details>
<summary>Run from source with Bun</summary>

```sh
git clone https://github.com/leeguooooo/shikigami.git
cd shikigami
bun install --frozen-lockfile --ignore-scripts
bun src/cli.ts help
```

</details>

## Controls and safety

| Command | Purpose |
| --- | --- |
| `shikigami doctor` | Check account, task access and worker readiness |
| `shikigami status` | Inspect service health, queue, active runs and circuit breakers |
| `shikigami pause` / `resume` | Suspend or resume new dispatches |
| `shikigami cancel <run-id>` | Cancel one run |
| `shikigami stop-all` | Pause dispatch and check each active process group |
| `shikigami report` | Let the agent [report friction](CONTRIBUTING.md#reports-from-agents) in Shikigami itself |

> [!IMPORTANT]
> Messages go out under your identity. Manual send commands still send real messages when the task service is in shadow mode. Automated external sends and production operations require separate approval. After an emergency stop, check any IDs listed in `unverified`.

## Contribute

Read the [contributing guide](CONTRIBUTING.md) before opening an [issue](https://github.com/leeguooooo/shikigami/issues) or a pull request. Remove conversation content, account identifiers and credentials from reports.

The messaging and group collaboration modules originated in [Open Cross Session](https://github.com/leeguooooo/open-cross-session). Released under the [MIT license](LICENSE).
