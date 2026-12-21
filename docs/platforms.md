# Platforms

[Home](../README.md) · [简体中文](platforms.zh-CN.md) · [Configuration](configuration.md)

Shikigami reaches a chat or task service through an adapter in `src/platforms/<id>/`. Each adapter drives the service's own CLI, signed in as you. Core code (engine, service, policy, wake) only sees the interfaces in [`src/platforms/types.ts`](../src/platforms/types.ts) and the registry in [`src/platforms/index.ts`](../src/platforms/index.ts).

| | Lark | DingTalk | WeChat |
| --- | --- | --- | --- |
| CLI | [lark-cli](https://github.com/larksuite/cli) | [dws](https://github.com/DingTalk-Real-AI/dingtalk-workspace-cli) | wechat-use (macOS) |
| Tasks (`serve`, `once`) | yes | yes, from todos | no |
| Group questions (`groups`) | yes | yes | no |
| Message wake | `shikigami lark …` | `shikigami dingtalk …` | `shikigami wechat …` |
| Thread replies | yes | yes | no |
| Hand-off reaction | yes | no | no |
| Agent party | yes | no | no |
| Images to task attachments | yes | no | no |
| Checked on a real account | yes | no | output shape only |

## Message wake

The commands are the same on every chat platform. Send through Shikigami and the poller wakes your session when someone replies:

```sh
shikigami dingtalk send -- --group cidXXXX --text "Can you check the build?" --yes
shikigami wechat send -- --recipient "Alice" --text "Can you check the build?"
shikigami dingtalk list
shikigami dingtalk status
```

Everything after `--` goes to the platform CLI unchanged. Each platform runs its own poller and keeps its cursors in `$OCS_HOME/<id>`, so watches on one platform never touch another. `autostart on` installs a login item per platform.

## DingTalk

Your organization's admin has to allow the DingTalk CLI first; dws is still in its co-creation phase. Sign in with `dws auth login`.

- **Sends ask for `--yes`.** dws refuses a send from a non-interactive shell without it, and the dws rules say to add it only after the user agreed. `shikigami dingtalk send|reply` passes your flags through and never adds `--yes` itself. The task engine uses dws' atomic commands, which need no confirmation.
- **Todos have no description field.** A task created from a group question gets its description as the first comment.
- **Creating a todo takes no idempotency key.** Before creating, Shikigami reuses an open todo with the same title, so a retry after a crash does not create a second one.
- **Todos have no followers.** Adding a follower only logs a line.
- **Messages carry a send time, not a sequence number.** Two messages can share a position, so the poller re-reads the last one and skips what it has already handled.

The adapter follows the dws message contract (`im.message-list.v1`) and the 1.0.73 command schema. Todo output fields are not documented, so [`normalize.ts`](../src/platforms/dingtalk/normalize.ts) accepts the spellings seen so far. The maintainers have not run it against a real DingTalk account; verifying and improving it is left to DingTalk users. If a task is missed, please report what `dws todo +get-my-tasks --format json` prints, with private content removed. Pull requests are welcome: say which steps you ran on a real account (see [Contributing](../CONTRIBUTING.md)).

## WeChat

WeChat has no tasks, so it is wake only. wechat-use reads the local WeChat database, which means WeChat must be running and set up with `wechat-use init`.

- A chat is a wxid or `<n>@chatroom`; a message id is WeChat's `server_id`.
- `wechat-use send` reports no message id. Shikigami looks the message up afterwards with `sent --in` and the chat history, matching on the text. If it cannot find it, the send still happened but nothing is watched.
- A reply counts when it quotes your message. `--wide` takes every message in the chat.
- There is no `reply` and no `watch` by id: history is read per chat.

## Adding a platform

1. Copy [`src/platforms/fake/`](../src/platforms/fake/), the in-memory reference adapter.
2. Implement `ChatPlatform` for message wake, `TaskPlatform` for tasks, or both. Set `capabilities` honestly: core checks them instead of asking which platform it is.
3. Keep everything about the CLI in your directory: argv, JSON envelopes, error codes, id formats. Map the output onto the core shapes (`Task`, `Comment`, `Message`). They use Lark's field names because Lark came first.
4. Register the adapter in `src/platforms/index.ts`. For a wake command, add a `WakeCli` and call `wakeCommand` ([DingTalk's](../src/platforms/dingtalk/cli.ts) is about 80 lines).
5. Add `test/contract/<id>.test.ts` and run `runTaskContract` and/or `runChatContract` against a fake CLI. Label fixtures that come from docs rather than a real account.

Rules the tests enforce:

- Core files import only `platforms/index.ts` and `platforms/types.ts`; platforms never import each other (`test/party/boundary.test.ts`).
- Stored ids are never rewritten. A database stays on the platform it started with, and upgrading must not resend anything (`test/legacy.test.ts`).
- An error a person must fix (login, permission) sets `auth: true`, so the poller tells the waiting sessions once an hour instead of failing silently.
