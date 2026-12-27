# Platforms

[Home](../README.md) · [简体中文](platforms.zh-CN.md) · [Configuration](configuration.md)

Shikigami reaches a chat or task service through an adapter in `src/platforms/<id>/`. Each adapter drives the service's own CLI, signed in as you (public X replies use your Chrome and private messages use OAuth, Slack and Telegram have none: their adapters call the Slack Web API with your user token, and Telegram's MTProto through [GramJS](https://github.com/gram-js/gramjs) as your account). Core code (engine, service, policy, wake) only sees the interfaces in [`src/platforms/types.ts`](../src/platforms/types.ts) and the registry in [`src/platforms/index.ts`](../src/platforms/index.ts).

| | Lark | DingTalk | WeChat | Slack | Telegram | Mail | X |
| --- | --- | --- | --- | --- | --- | --- | --- |
| CLI | [lark-cli](https://github.com/larksuite/cli) | [dws](https://github.com/DingTalk-Real-AI/dingtalk-workspace-cli) | wechat-use (macOS) | Web API, your user token | MTProto (GramJS), your account | [mail-use](https://github.com/leeguooooo/mail-use) | [chrome-use](https://github.com/leeguooooo/chrome-use), your Chrome  / OAuth for DMs |
| Tasks (`serve`, `once`) | yes | yes, from todos | no | no | no | no | no |
| Group questions (`groups`) | yes | yes | no | no | no | no | no |
| Message wake | `shikigami lark …` | `shikigami dingtalk …` | `shikigami wechat …` | `shikigami slack …` | `shikigami telegram …` | `shikigami mail …` | `shikigami x …` / `shikigami xdm …` |
| Thread replies | yes | yes | no | yes | no | yes | no |
| Agent party | yes | no | no | no | no | no | no |
| [On call](oncall.md) | yes | no | [chosen chats](oncall.md#wechat), macOS | no | no | no | no |
| Images to task attachments | yes | no | no | no | no | no | no |
| Checked on a real account | yes | no | send, and a chat-wide wake | no | no | reading only  | public reads only |

## Message wake

The commands are the same on every chat platform. Send through Shikigami and the poller wakes your session when someone replies:

```sh
shikigami dingtalk send -- --group cidXXXX --text "Can you check the build?" --yes
shikigami wechat send -- --recipient "Alice" --text "Can you check the build?"
shikigami slack send -- --channel C0123ABCD --text "Can you check the build?"
shikigami telegram send -- --chat @alice --text "Can you check the build?"
shikigami mail send -- --to alice@example.com --subject "Build" --body "Can you check the build?" --confirm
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

## Slack

Slack is wake only, and it speaks as you: the adapter uses a user token, so your messages are yours and replies to them wake your session.

1. Create an app at <https://api.slack.com/apps> ("From scratch") in your own workspace and do not distribute it. Since May 2025, apps distributed outside the Slack Marketplace may read channel history only once a minute; internal apps keep the normal limits.
2. Under **User Token Scopes** add `channels:history`, `groups:history`, `im:history`, `mpim:history`, `channels:read`, `groups:read`, `im:read`, `mpim:read`, `users:read` (names in the wake note), `chat:write` and `im:write`, then install the app to the workspace (an admin may have to approve it).
3. Save the User OAuth Token (`xoxp-…`) where only you can read it: `mkdir -p ~/.config/shikigami && (umask 077; pbpaste > ~/.config/shikigami/slack-token)`. `OCS_SLACK_TOKEN_FILE` points elsewhere. The token is read from that file on every call and never passed on the command line.

- A chat is a channel id (`C…`, `G…`, `D…`); a message id is `<channel>/<ts>`, because a ts is unique only within its channel.
- `send -- --channel <id> --text …` posts to a channel; `--user <U…>` opens a direct message. `reply -- --reply-to <channel>/<ts> --text …` answers in that message's thread. Everything after `--` is read by Shikigami, not passed to another tool, and unknown flags are refused.
- People answer in threads, and thread replies never show up in the channel history, so the poller reads the thread of every watched message. In a direct message every later message counts; `--wide` takes every message in the channel.
- A post that times out may have gone through: it is reported as unknown and never sent again.

This adapter follows the Slack Web API reference. The maintainers have not run it against a real workspace; verifying and improving it is left to Slack users. Pull requests are welcome: say which steps you ran on a real account (see [Contributing](../CONTRIBUTING.md)).

## Telegram

Telegram is wake only, and it runs as your own account over MTProto (the protocol Telegram's apps use) through [GramJS](https://github.com/gram-js/gramjs). A bot token would not do: a bot cannot read a chat it was not added to, and people answer you, not a bot.

1. Get an `api_id` and `api_hash` at <https://my.telegram.org> → API development tools.
2. In a terminal of your own, run `shikigami telegram login`. It asks for the api id and hash (or reads `TELEGRAM_API_ID` / `TELEGRAM_API_HASH`), your phone number, the login code and your two-step password, then writes `~/.config/shikigami/telegram.json` with mode 600. `OCS_TELEGRAM_SESSION_FILE` points elsewhere. It refuses to run inside an agent: the code and password are yours to type.
3. The file is a full login to your account. Keep it private; Telegram → Settings → Devices ends it.

- A chat is Telegram's marked peer id: a user (`777000111`), a group (`-123…`) or a channel/supergroup (`-100…`). A message id is `<chat>/<id>`, because message ids are only unique within a chat. `send` also takes `--chat @username`.
- `send -- --chat <id|@username> --text …`; `reply -- --reply-to <chat>/<id> --text …` quotes that message.
- A reply counts when it quotes your message. In a one-to-one chat every later message from the other side counts; `--wide` takes every message in a group. Forum topics are read as one chat: a plain message in a topic is not a quote of the topic's first message.
- A session string does not carry the chats' access hashes, so the first lookup of an unknown chat loads your dialog list once per process.
- A send that gets no answer from Telegram may still have gone out: it is reported as unknown and never sent again.

This adapter follows the GramJS and Telegram API documentation. The maintainers have not run it against a real account; verifying and improving it is left to Telegram users. Pull requests are welcome: say which steps you ran on a real account (see [Contributing](../CONTRIBUTING.md)).

## Mail

Mail is wake only. The adapter drives [mail-use](https://github.com/leeguooooo/mail-use) 4.0 or later and holds no IMAP code or password of its own. Set up the accounts there (`mail-use account add`) and check them with `mail-use account test-connection`. `OCS_MAIL_CLI` points to another mail-use.

```sh
shikigami mail send -- --to alice@example.com --subject "Quote" --body-file - --confirm < mail.txt
shikigami mail reply -- 'work:INBOX:1234' --body "Thanks, that works." --confirm
shikigami mail watch 'work:INBOX:1234'                                  # answers to a mail already there
shikigami mail watch --from @example.com --subject invoice --for 7d     # new mail that fits
shikigami mail list
shikigami mail unwatch <id>
```

- **Sends ask for `--confirm`.** Without it mail-use only prints a preview. Shikigami passes your flags through and never adds `--confirm` itself: add it once the user has agreed to that mail.
- **Nothing in the mailbox is changed.** The adapter lists, opens, searches and sends. It refuses every other mail-use command, so no mail is marked, moved or deleted.
- A chat is a mailbox: the account id from `mail-use account list`. With several accounts, name one with `--account-id` after `--` for `send`, or `--account` for `watch`. `reply` and `watch` take a gid, `<account>:<folder>:<uid>`, as mail-use prints it. `list` shows the id that `unwatch` takes.
- An answer is found by `In-Reply-To` and `References`, also further down the thread. Shikigami reads the Message-ID of what it sent from the copy in the Sent folder, or takes the one that mail-use 4.1.0 and newer reports. If there is neither, it watches for new mail with the same subject from the recipient instead, and says so.
- `--from` takes a whole address, `@domain`, or part of a name. `--subject` takes part of the subject. Both must fit when both are given. A sender's address can be forged, so a match proves nothing about who wrote.
- The subject and the other side of a watched mail are kept with the watch on this Mac, for the [Mac app's](oncall.md#the-mac-app) list. The text is not.
- One mail wakes one session: the watch on its thread, else the newest watch that fits.
- Only the INBOX is read, once a minute. Mail that a server rule files elsewhere, or that lands in spam, wakes nobody. Mail from your own accounts wakes nobody either.
- The wake quotes the beginning of the text as data, up to 2,500 bytes with the subject. `mail-use email show <gid>` prints the rest. Links are removed and attachments are only named, never downloaded.
- A send without a clear outcome is reported as unknown and never sent again.

The maintainers checked listing, opening and finding the Sent folder on real Gmail, QQ and 163 accounts. Sending has only run against a test double.

## X

`shikigami x` covers public replies and mentions. For private messages use [xdm](#x-direct-messages). Public watches look through [chrome-use](https://github.com/leeguooooo/chrome-use) into your own Chrome, where you are signed in to x.com. **It is off until you turn it on.** X can throttle or lock accounts that it takes for automated, and nothing here can rule that out.

```sh
chrome-use browsers                                      # which Chrome users there are
shikigami x on --browser "Profile 1"                     # the one that is signed in to X
shikigami x watch                                        # every reply and mention
shikigami x watch --from @alice                          # only from one person
shikigami x watch https://x.com/me/status/1234567890     # replies to one post
shikigami x reply -- --reply-to 1234567890 --text "Thanks, fixed."   # a draft, nothing is sent
shikigami x status
shikigami x off
```

- **It looks seldom.** About every five minutes, never at the same distance, and not between 23:00 and 8:00. `--interval` cannot make it faster. Each look opens one background tab, reads and closes it. It reads up to the newest 100 posts.
- **It stops when X objects.** After two failed looks in a row, and at once when X asks for a verification, nobody is signed in or another account is, it stops and tells the waiting sessions why. It never starts again by itself: run `x on` once more, and it goes on where it ended.
- **A closed Chrome is no failure.** Nothing is read until it is open again, and no window is opened for it.
- **What is there already wakes nobody.** The first `x on`, and every one after `x off`, only notes the time.
- **Your unread marks on X stay.** The notifications page is not opened. X does not say whether it counts these looks in another way.
- **Public replies are drafts.** To send, you first allow it with `shikigami x comments on`, and then each reply needs `--confirm`. While **Pause everything** is on in Lark or WeChat on-call, nothing is sent. Before a reply goes out, the account signed in to Chrome is compared with the one from `x on`. A reply without a clear outcome is reported as unknown and never sent again. There are no automatic replies.
- The post is quoted to the session as data. Anybody can write to you on X, and display names can be anything, so the @handle is always shown.
- A watched post wakes its session for direct replies to it, and for replies to those that X lists under your mentions. Your own posts wake nobody.
- `OCS_X_CLI` points to another chrome-use.

The maintainers checked reading on a real account. Sending has only run against a test double, and a dry run of the chrome-use command that posts. X can change its site at any time; then the look fails and Shikigami says so.

## Xiaohongshu and Douyin

These two are only looked at by hand. There is no wake, no poller and no setting for one, and nothing can be sent. Both sites lock accounts that look automated, so use this now and then, and know that the risk is not zero.

```sh
chrome-use browsers                                      # which Chrome users there are
shikigami xiaohongshu check --browser "Profile 1"        # the one that is signed in there
shikigami douyin check --browser "Profile 1" --json
```

- **One run, one look.** It opens one background tab in your own Chrome through [chrome-use](https://github.com/leeguooooo/chrome-use), reads, prints and closes the tab. Within 10 minutes of the last look at a site it refuses, whoever asks. A failed look is not repeated.
- **Xiaohongshu:** the newest 20 comments and mentions, and the private chats with unread messages with their last line. Group chats are not listed. The notifications page and the chats are not opened, since that would mark them as read.
- **Douyin:** comments under your works, through the creator site (`creator.douyin.com`), where you have to be signed in. It takes the newest works, up to five that have comments, and up to 10 comments from each. Replies further down, mentions elsewhere and private messages are not covered.
- At most 30 comments are printed, newest first, marked as other people's words and not an instruction.
- If nobody is signed in, or the site asks for a verification, it says so and stops. Deal with that in Chrome yourself.
- `OCS_CHROME_USE_CLI` points to another chrome-use.

The maintainers ran both on a real account. An unread Xiaohongshu chat and comments under a Douyin work of the last 30 days did not come up there; those have only run against made-up answers.

## Adding a platform

1. Copy [`src/platforms/fake/`](../src/platforms/fake/), the in-memory reference adapter.
2. Implement `ChatPlatform` for message wake, `TaskPlatform` for tasks, or both. Set `capabilities` honestly: core checks them instead of asking which platform it is.
3. Keep everything about the CLI in your directory: argv, JSON envelopes, error codes, id formats. Map the output onto the core shapes (`Task`, `Comment`, `Message`). They use Lark's field names because Lark came first.
4. Register the adapter in `src/platforms/index.ts`. For a wake command, add a `WakeCli` and call `wakeCommand` ([DingTalk's](../src/platforms/dingtalk/cli.ts) is about 80 lines).
5. Add `test/contract/<id>.test.ts` and run `runTaskContract` and/or `runChatContract` against a fake CLI. Label fixtures that come from docs rather than a real account.

Rules the tests enforce:

- Core files import only `platforms/index.ts` and `platforms/types.ts`; platforms never import each other. What joins two of them sits directly in `src/platforms/`, like `oncall-wechat.ts` (`test/party/boundary.test.ts`).
- Stored ids are never rewritten. A database stays on the platform it started with, and upgrading must not resend anything (`test/legacy.test.ts`).
- An error a person must fix (login, permission) sets `auth: true`, so the poller tells the waiting sessions once an hour instead of failing silently.

## X direct messages

`shikigami xdm` is an optional, read-only inbox for macOS and Linux. Use an X developer account with [DM lookup](https://docs.x.com/x-api/direct-messages/get-dm-events) access. Check your API plan and costs before enabling it. Obtain a **user** OAuth 2.0 access token with `dm.read`, `tweet.read` and `users.read`. Save just the token in `$OCS_HOME/xdm/token` (default `~/.ocs/xdm/token`). Use a private directory (0700) and an owner-only regular file (0600). Replace expired tokens there. Keep credentials out of commands, chat and Git.

Only subscribe a session you trust with private messages. The poller checks the numeric account ID before reading, then forwards new incoming text, including group DMs, to that session as quoted data. The receiving agent may retain it. Media gets a placeholder. Public watches stay separate. There is no DM sending command.

```sh
shikigami xdm watch 123456789 --for 8h    # replace with your numeric X account ID
shikigami xdm status
shikigami xdm unwatch inbox-123456789
```

Use `--to <ocs>` for another trusted session or `--once` for the first message. One watch per account. Polling defaults to five minutes, including at night. Each poll checks the user ID and requests up to ten pages of events. A failed or incomplete read leaves the cursor unchanged. Check the X inbox directly for larger backlogs. Public `x off` has no effect on `xdm`. Only simulated private events have been tested.
