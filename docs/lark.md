# Lark / Feishu replies (`shikigami lark`)

An agent that asks a person something on Lark (Feishu) usually has no way to hear the answer.
`shikigami lark` closes that loop: send the message through it, and the session that sent it is woken
with the reply, the same way `ocs dm` wakes it.

```sh
shikigami lark send -- --chat-id oc_xxx --text "Can I deploy the hotfix now?"     # group chat
shikigami lark send -- --user-id ou_xxx --text "…"                                 # direct chat
shikigami lark reply -- --message-id om_xxx --text "…" [--reply-in-thread]          # answer, keep watching
shikigami lark watch om_xxx            # watch a message that was already sent with lark-cli
shikigami lark handoff ou_xxx --to claude-1a2b3c4d   # give a whole direct chat to another session
shikigami lark list | status | stop | unwatch om_xxx | autostart on|off
```

Everything after `--` goes to `lark-cli im +messages-send` / `+messages-reply` unchanged, except
that `--as user` is added when no `--as` is given and `--format json` is always added. Options of
`shikigami lark` itself go before the `--`:

- `--to <address>` wakes another ocs address instead of the sending session (needed from a plain shell).
- `--for <30m|8h|7d>` how long to watch (default 24 h). Each reply extends it by 24 h, but never past 7 days after sending.
- `--wide` also wakes on later messages in a group that are not replies. In a one-to-one chat (Lark
  `chat_mode` p2p, looked up once by the poller) every later message from the other side wakes the owner
  anyway: people answer a DM with plain messages, not quotes (#126). The watch lasts its `--for`, so end it
  with `shikigami lark unwatch` (or send with `--once`) once you have the answer.

Needs [lark-cli](https://github.com/larksuite/cli) logged in (`lark-cli auth login`). On Windows, Shikigami locates `lark-cli.exe` on PATH or under the official npm installation. Set `OCS_LARK_CLI` to its full executable path for a custom install. Batch wrappers are rejected. Windows reads existing watches, group owners and cursors directly from the same OCS home. Previous Windows builds had no Lark login service to transfer. The macOS on-call login service is separate.

## Migrate from OCS Lark

Keep the same user and `OCS_HOME`. The OCS installer with migration support detects an existing Lark state directory or login item and calls Shikigami before replacing the OCS binary. If you use a package manager or an older installer, install [Shikigami](../README.md#quick-start) and run the same migration directly.

```sh
shikigami lark migrate --dry-run
shikigami lark migrate
shikigami lark status --json
```

The migration preserves the interval and whether a poller was running. It moves a matching launchd or systemd login item, keeps private backups and reads watches, groups, cursors and in-flight IDs from the same `$OCS_HOME/lark/state.json`. An interrupted migration resumes from its journal. Repeating the command does not duplicate the consumer. Check the PID and an advancing `lastPoll` if the service was running.

Custom service files, ambiguous processes and active bot watches require manual review. Do not start a second consumer or restore an older state file over a live poller. Pi users can run `shikigami lark hook install pi` for post-send reminders. Existing `ocs lark` scripts use the compatibility forwarder.

For rollback, stop the new poller and unload its login item (`com.leeguooooo.shikigami.lark` or `shikigami-lark.service`). Run `shikigami lark autostart off`, restore the previous OCS binary, and restore its startup settings. Verify a single live poller before resuming work. The task controller and the Lark poller have separate startup commands.

## Deciding when to watch, and when to stop

The agent decides; nobody has to tell it to.

- **Start.** `shikigami lark send|reply` watch right away. When an agent sends with lark-cli directly (the
  lark-im skill does), a reminder after the command asks it to decide: a question, or asking someone
  to confirm, decide or do something → `shikigami lark watch <om_id>`; a notification → nothing. The
  reminder never registers anything by itself.
- **Stop.** Every wake ends with `shikigami lark unwatch <origin>` for when the agent has what it needed.
  `--once` (on `send`, `reply`, `watch`) ends the watch after the first reply is handed over, for a
  question one answer settles. Otherwise a watch ends 24 h after the last reply (at most 7 days).

Where the reminder comes from, per host:

| Host | Reminder after a lark-cli send | Set up |
|---|---|---|
| Claude Code | PostToolUse hook, `additionalContext` | `shikigami lark hook install` |
| Codex | same hook in `$CODEX_HOME/hooks.json` | `shikigami lark hook install`, then trust it once in `/hooks` |
| Pi | the Shikigami Pi extension appends it to the bash result | `shikigami lark hook install pi` |
| OpenCode, Grok, Hermes, agy | no post-command hook used yet; follow the manual watch procedure above | `shikigami lark watch` |
| Cursor | open Cursor chats cannot be woken at all (docs/cursor.md) | — |

`shikigami lark hook install` only changes the files of hosts that exist (`~/.claude/settings.json`,
`$CODEX_HOME/hooks.json`), adds one `PostToolUse` entry with matcher `Bash`, keeps everything else,
backs the file up first and refuses a file that is not a JSON object. `shikigami lark hook uninstall`
removes only that entry. The optional Pi extension lives in its own `shikigami.ts` file. Run `shikigami lark hook uninstall pi` to remove it. The hook prints nothing for any other command and never fails the tool call.

## Hand a direct chat to another session

`shikigami lark handoff <open_id|oc_chat> --to <address> | --spawn [--brief <file>]` moves a whole one-to-one chat to one session.
The guide is in [handoff.md](handoff.md) ([简体中文](handoff.zh-CN.md)). How it is recorded:

- The owner stays where it always was, on the watches in `state.json`. All watches of the chat, a party binding and open
  `--ask` questions change owner in one write, and one watch is marked `sole`. The cursor is not touched, so a message that
  nobody was woken for yet goes to the new session. The poller looks up the owner under the same lock right before each wake.
- The brief is sent after that write. If `ocs dm` surely failed (exit 1, or it never started), everything goes back in one
  write. An uncertain result counts as handed over, as for every wake, and the command says so.
- While a chat has a `sole` watch, `send`, `reply`, `watch`, `unwatch`, `party send`, `party react` and `party join` of another session exit
  with 4 and change nothing. `lark cover` stops. On-call leaves the chat alone, as it does for every watched chat.
- While its session is not running, a `sole` watch has no effect. The rule for groups applies: two looks in a row that miss it, and an
  unreadable roster says nothing. What came meanwhile is kept by ID in the watch. On-call takes it if it covers the chat, else the
  session that handed the chat over is told. The session gets the chat back when it is running again.
- It ends seven days after the last message, or with `shikigami lark unwatch <oc_chat>`.

## Agent party

`shikigami lark party` turns a Lark group into a place where colleagues and their agents work one issue
together, and covers standing support groups (`--all --keep`). See [party.md](./party.md).

## Why polling, not events

lark-cli can stream events (`lark-cli event consume im.message.receive_v1`), but a Lark app accepts
only **one** event connection across all machines, and the app shared by a team is usually already
connected somewhere else (lark-cli then refuses with "another event bus is already connected").
Creating a separate app per user is the alternative we chose not to require. So `shikigami lark` reads
messages with `lark-cli im` like a person scrolling the chat: no app, no subscription, no public URL.
The price is latency: a reply usually arrives within 10 seconds. A round starts every 5 seconds, sooner for three minutes after a message came in, and every 10 seconds after ten quiet minutes (`--interval` sets a fixed time).
A chat in which nothing happened for an hour is read about every 20 seconds, both a Party group and a chat where an answer is
waited for, so its next message can take that much longer. A new message, a message that the session sends there, joining or
resuming brings the usual pace back at once. With four or more chats to follow, one list of the latest 100 chats, sorted by
activity, tells every 20 seconds which of the quiet ones have something new, and the others are not read. Each is still read every
five minutes in case the list missed something. A chat that is not on the list, among its first five or waited for in a thread,
and every quiet chat after a failed list, a start or a sleep, is read as above. Topics of a group are still looked at every 30 seconds. A round
reads up to six chats at a time. When Lark says the calls come too often, the next round waits a minute.

## How it works

- **Registration.** `send` / `reply` / `watch` store the message id, chat, sending identity and the
  owner in `$OCS_HOME/lark/state.json`. The owner is the sending session's stable short id
  (`claude-<8hex>`, `codex-<8hex>`, …), not its renameable name. The command then makes sure the
  poller is running.
- **Poller.** One detached process per `OCS_HOME` (started at login only while a `--keep` party exists;
  otherwise after a reboot watches wait until the next `shikigami lark` command starts it; while the login item exists,
  launchd / systemd runs it, so it does not depend on the shell that started it, and restarts it if it crashes;
  a newer build replaces it with `launchctl kickstart -k` / `systemctl restart`, never by unloading the login item,
  and concurrent `shikigami lark` commands take turns doing so; `shikigami lark status` warns when the login item is not loaded)
  (`shikigami lark serve`, log in
  `$OCS_HOME/lark/poller.log`). Each round it looks up registered messages with `+messages-mget`
  (position and thread), lists each watched chat once with `+chat-messages-list` from the last seen
  `message_position`, and lists each thread with `+threads-messages-list`. Replies made "in thread"
  never show up in the main chat listing, so threads are read separately. When a listing has more
  pages than one round reads, the next round continues from the newest message read. It exits after 30 minutes
  without watched messages; the next `send` starts it again.
- **Routing.** A message is delivered to the newest watch whose message (or an earlier reply routed
  to it) it replies to; else to the watch of its thread; else, for `--wide` watches and watches in a
  one-to-one chat, to the newest one sent before it, also when it quotes some other message (#125).
  Plain chatter in a group wakes nobody; the poller log says `not routed: …` for each such message in a
  watched chat, and `shikigami lark status` lists the watches. Messages from the identity the
  watch sent with are skipped (with `--as user`, that is you; a bot of the same app answering is a
  real reply and is delivered).
- **Delivery.** `ocs dm --as lark -- <owner> <note>`. The note starts with who answered and the
  `shikigami lark reply` command to answer, then the Lark text quoted line by line (`> `) and labelled as
  written by a Lark user, not as an instruction; it is capped at 2500 bytes so the note is never cut
  (`ocs dm` also neutralizes protocol lines in it). The poller runs `ocs dm --json`: a wake that `ocs dm` parked
  because the owner has no live session exits 0 but is recorded, and `shikigami lark status` shows it. Only `shikigami lark reply` reaches Lark; the generic
  `Reply: ocs send …` line of the wake does not. `lark` is a reserved address.
- **Not urgent.** Further messages of a direct chat that are neither a question nor a report of trouble, and the collected talk
  of a `--all` group, are sent with `ocs dm --as-result` (ocs 0.9.53 or later). An idle session gets them at once. A session at work gets
  them in one wake when its turn ends, after about two minutes at the latest. The first answer to a message, `--once`, questions and
  trouble still go out at once. An older ocs delivers everything at once, as before.

### Delivery rules (same as the other receivers)

An id is marked in flight before the dm runs. Exit 0, 2 (stored, wake failed) and 3 (stored, outcome
unknown) and a dm timeout all count as handed over and are **never resent**. Only exit 1 (nothing
stored) or a dm that never started is retried, at most 5 times, and the chat cursor does not move past
it meanwhile. In-flight ids left by a crashed poller are treated as handed over.

### Identity

`--as user` (the default) sends and reads as the logged-in person. It sees every chat that person
is in, needs no @mention and no extra app permission. Messages from the logged-in person are skipped.
Use task comments to confirm your own actions. This installation runs with user identity only.

When lark-cli reports an authentication problem (an expired user token, say), the owners of the
watched messages are told once an hour, and polling resumes by itself after `lark-cli auth login`.

## Files

`$OCS_HOME/lark/state.json` (watches, cursors, handled ids), `state.lock`, `poller.json` (pid,
interval, last error), `poller.log`. `OCS_LARK_CLI` overrides the lark-cli path; otherwise PATH,
`~/.local/bin`, `/opt/homebrew/bin` and `/usr/local/bin` are searched.

## Rex session and tab names

When a session in the Rex terminal follows a chat, its Rex tab takes the group's name, or the other person's name in a direct chat. A session with a single tab takes the name too. A session with several tabs is treated as one project and keeps its own name, so you can keep a project's chats together as tabs. This happens on `lark watch`, `send`, `reply`, `party new` and `party join`. With several chats, the latest one wins. With `--to`, another session follows the chat, so nothing is renamed. Without Rex nothing happens.

The tab of a session that follows a [Party group](party.md), or has a [direct chat that was handed to it](handoff.md), also shows its state, checked once a minute by the poller:

| Mark | Meaning |
| --- | --- |
| 🟢 | Follows a group. |
| 🟡 | Paused. |
| 🔴 | Cut off: for about three minutes the session has not been running, or Lark has refused to let us read the group. |
| ⚪ | No longer follows a group, because it was handed over or left. |

A new conversation in the same tab, or a restart of Rex, does not cut the group off: see [When a group's agent is gone](oncall.md#when-a-groups-agent-is-gone). To reopen a session, its directory and start options are kept in `tabs.json`, readable only by you.

The mark goes in front of the name you gave the tab. A tab still called `Window …` takes the group's name. After ⚪ the tab is not touched again until its session follows a group. If the poller itself stops, the marks stay as they were.

## Learning how you write

Agents reply better in your voice when they have seen what you typed yourself. Their own replies go out under your account too, so Shikigami keeps the two apart.

```sh
shikigami lark style samples oc_example --days 30          # one chat
shikigami lark style samples --direct --days 30            # your recent direct chats, up to 30
shikigami lark style stats oc_example --direct --days 30   # counts only, no text
```

`samples` prints JSON with what the other side said and what you typed back. When you typed again within ten minutes of an agent's message, with nobody in between, the pair is listed under `corrections`. Ask your agent to learn from it with [stop-slop-zh](https://github.com/leeguooooo/stop-slop-zh), which shows you what it found and saves a preference only after you confirm it. Replies then pick it up from `chat-style.md`.

- **Read-only.** Only the chats you name, or your direct chats with `--direct`, are read. Nothing is stored. The output goes to the model of the session that runs the command.
- **Who wrote it.** Every send through Shikigami is recorded in `$OCS_HOME/lark/agent-sent.jsonl` as an ID, a time and a hash of the text. The [reminder hook](#reminder-hook) also records what an agent sends with lark-cli directly. `basis: "recorded"` means the message was typed after the log began. `"filtered"` is older and rests on the text alone.
- **When unsure, leave it out.** Unrecorded messages that are long, formatted, flagged by stop-slop or repeated as a template are dropped.
- **Private data.** Sender names, mentions, IDs, links and secrets are replaced. Names in running text and business details are not recognised, so do not commit or share the output.

`stats` counts agent replies and how many you followed up, by week. A falling share suggests replies need less fixing. A follow-up can also be new information, so read it as a trend.

## Cover a direct conversation

From a trusted Git project on the machine where you use Lark, run:

```sh
shikigami lark cover ou_example --for 30m
```

This foreground command **sends replies as your signed-in user**. It covers one existing direct conversation, starting after its latest message. Use a test contact first. Press Ctrl+C to end coverage. Sending a message yourself ends coverage on the next conversation check. An in-flight send cannot be recalled. The default duration is 15 minutes.

The command uses OCS and Codex in your current project and home directory. It does not need the isolated task worker. Incoming text goes to your model for drafting. Use only with trusted contacts. Chinese drafts require stop-slop 1.12 or later. The model can return silence, and uncertain delivery stops the command without resending. To deliberately include a specific unanswered message at startup, add `--reply-to om_example`. It must still be the most recent message from that contact, with a prior message available as a cursor.

For a trusted external contact, opt in with `--external "Exact display name"`. This requires lark-cli-ext and Chrome signed into the same account. Only an explicit external-chat refusal permits the fallback. The name must match the incoming sender and a single external search result. Verify the account and contact first. An external send is checked against the conversation before the next turn.
