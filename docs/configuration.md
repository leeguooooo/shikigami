# Configuration and permissions

[Home](../README.md) · [简体中文](configuration.zh-CN.md) · [Operations](operations.md)

## Shadow mode

Try one task before enabling a worker. If you run from source, replace `shikigami` in the examples with `bun src/cli.ts` from the repository root.

1. Install [lark-cli](https://github.com/larksuite/cli) and sign in with your own account. The default setup requires no new Lark app.
2. Run the commands below. Use `identities.user.openId` for `owner` and the absolute path of the official CLI for `lark`. Avoid wrappers that automatically fall back to an external send.
3. Create a test task assigned to yourself with the title `[Shikigami] Login check`. Include the brackets. The prefix is case-insensitive.
4. Create `~/.shikigami/config.json` using the example below. Set the directory permissions to `0700` and the file permissions to `0600`.

```sh
lark-cli auth status --json
command -v lark-cli
```

Replace the account ID, CLI path, project directory and task GUID with your own values. Leave `worker` and `executor` unset for this exercise.

```json
{
  "owner": "ou_replace",
  "lark": "/opt/homebrew/bin/lark-cli",
  "rules": [
    {
      "match": "Login check",
      "project": "/absolute/test-project"
    }
  ],
  "limit": 3,
  "shadow": true,
  "testTasks": ["replace-with-task-guid"],
  "groups": []
}
```

Run one poll and inspect the result.

```sh
shikigami once
shikigami status
shikigami runs
```

Look for the task in `tasks` with state `pending_auth`. On a fresh setup, `runs` returns an empty array. This exercise neither calls a model nor posts a comment. An empty `testTasks` array skips all tasks in shadow mode. You can complete the test task manually in Lark.

## Choosing a platform

Lark is the default. To take tasks from DingTalk todos instead, set `platform` and, if `dws` is not on `PATH`, its absolute path. `owner` is then your DingTalk `userId` (`dws contact user get-self`).

| Setting | Behavior |
| --- | --- |
| `platform` | `lark` (default) or `dingtalk`. WeChat, Slack, Telegram, mail and X have no tasks, so they are wake-only and never a value here. |
| `dws` | Absolute path of the DingTalk CLI. `OCS_DWS_CLI` overrides it. |

The database remembers its platform. Starting the same `SHIKIGAMI_HOME` with a different `platform` stops with an error, because task ids from one platform mean nothing on another. Use one `SHIKIGAMI_HOME` per platform, as you already do per account and mode. What differs on DingTalk is listed in [Platforms](platforms.md#dingtalk).

## Language

Command output, installation messages, reminders and the on-call tab come in English, Chinese, Japanese and Spanish. The language is the first of these that is set:

1. `SHIKIGAMI_LANG`, for example `SHIKIGAMI_LANG=ja`. `OCS_LANG` works too.
2. `LC_ALL`, `LC_MESSAGES`, then `LANG`. An English `LANG` alone decides nothing, because macOS terminals often set it whatever language the Mac runs in.
3. The system language on macOS.

Any other language gets English. The language chosen on the on-call tab applies to on-call and stays as you set it. The Windows installer speaks English only.

## Tasks and group messages

In live mode, Shikigami follows open tasks assigned to you whose titles start with `[Shikigami]`. It skips subtasks, recurring tasks, tasks with reminders and completed tasks. The first matching rule selects the project from the title and description. Changing the task content invalidates previous approval.

| Setting | Behavior |
| --- | --- |
| `projectRules` | Path to an existing `project-rules.json` with an ordered `rules` array. This overrides inline rules. |
| `agentId` | Optional compatibility setting for existing app assignments. In live mode, only tasks assigned to that app qualify. Tasks created from group requests go to that app with you as a follower. This setting does not select the model. |
| `groups` | Each entry has a chat `id`, an `external` flag and a `since` timestamp in ISO 8601 format. Requests must begin with `[Shikigami]`. |
| `grants` | Maps a sender's open ID to absolute project paths and lists of allowed operations. Only the owner has access by default. |
| `groups[].answerProjects` | Absolute paths of projects whose answers may be shared with that internal group. |

For a direct answer, the sender must have `query` access and the question must match exactly one project approved for that group. Start with `[Shikigami] query` or end a marked question with a question mark. The worker uses a read-only checkout. Shikigami checks permissions again before replying.

Requests for changes, ambiguous matches and missing permissions go through task review. Shikigami does not automatically add external contacts as followers. Automated external messages require approval.

## Task comments

Only comments from the owner can control a task. In live mode, copy the digest from the task comment. Replace the placeholders below with the digest, follow-up text or request ID. The [Chinese aliases](configuration.zh-CN.md) also work.

| Comment | Action |
| --- | --- |
| `/start <digest> query` | Start a read-only query. Other operations are `code`, `pr`, `deploy-test` and `device`. |
| `/continue <digest> query <follow-up>` | Queue a follow-up. Shikigami tries to reuse a verified session for the same operation. |
| `/attend` / `/background` | Attach a Rex console or return to the background. |
| `/stop` | Clear queued work and unused approvals, then request cancellation of the active run. |
| `/approve <request-id>` | Approve a specific request once. Approval expires after ten minutes. |

## Enabling execution

Run `shikigami doctor` to check user identity, task access and worker readiness. Exit code 2 can indicate that the isolation check has not passed or a configured worker is not ready. Start continuous polling with `shikigami serve`.

Shadow mode suppresses automated writes. With a worker configured, it permits only queries on designated test tasks. Live mode requires `shadow: false`. Set a different `SHIKIGAMI_HOME` for each account and mode. Manual commands such as `shikigami lark send` still send messages under your identity.

## Execution boundaries

### Worker and model access

The bundled [worker](../scripts/worker.ts) runs under the same macOS user. It creates a separate local clone and removes the origin remote. OCS invokes the [sandbox runner](../scripts/isolated.ts) to restrict the host and its children. Keep secrets out of repositories.

Create `~/.shikigami-worker.json` with owner-only permissions. Set `ocs`, `git`, `path`, `hosts` (host names mapped to absolute executable paths), `projects` (allowed project paths) and `via` (`auto`, `rex` or `headless`). In the controller configuration, use `probeWorker` to check the worker without enabling dispatch. Set `worker` when ready to dispatch.

Network access is off by default. If you set `proxyPort`, restrict the local proxy to model services. Configure model access separately, then run `shikigami check-model`. It requests a random reply in an empty repository. If the result is `pending`, rerun the command to check the original run. A matching reply, successful exit and empty process group establish readiness for 24 hours with the same settings and binaries. When readiness expires, new work stays queued while polling and cancellation continue.

### Evidence and approvals

- Set `evidence` to [the verifier](../scripts/evidence.ts). It reads project settings from `~/.shikigami-evidence.json` and checks commits, GitHub checks, pull requests, test deployments or device evidence. A Jenkins adapter must return `result`, `environment`, `revision`, `deployed` and `verified`.
- Leave `executor` unset to disable restricted operations. [The executor](../scripts/executor.ts) matches each approved request against a private catalog at `~/.shikigami-executor.json` using `digest` (SHA-256 of the exact request), `project`, `action`, `bin` and `args`. It checks and claims the approval in SQLite before execution. Supported actions are `deploy`, `agent-config`, `bingo`, `game-center` and `external`. External sends are bound to the approved chat and text.
- Reminders and the 18:00 Japan time change summary use ordinary messages. The optional `browser` setting accepts `bin` (absolute path to chrome-use), `profile` and `origin` (the tenant's HTTPS origin). Image recovery matches the owner's task and comment IDs before uploading a PNG to the same task. Check uncertain uploads manually.

Verify real model access, production controls and shared resources separately before going live.

## Chat style

A wake asks the session to check recent messages before drafting and again before sending. For Chinese it requests stop-slop-zh and, if accessible, `~/.config/stop-slop-zh/chat-style.md`. Keep only preferences you want the model to see there. The wake carries the path only. Isolated workers cannot read your personal home directory by default.

To bring replies closer to your own voice, let a session [learn from what you typed](lark.md#learning-how-you-write). Messages sent by agents are left out, and a preference is saved only after you confirm it.

Automatic group answers require a separate worker field, `reply` (text or `null` for silence). `summary` stays internal. Delivery checks the last 30 minutes of messages within the group's configured time window. The original question must still be the latest message with the same author and text. Even unrelated new activity holds the draft for review.

Chinese automatic answers and [Lark party sends](party.md) require stop-slop 1.12.0 or later. The checker receives up to ten of your recent text messages from that group. A failed check or an A/B flag prevents delivery. Ordinary wakes guide drafting and leave manual sends alone.
