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
shikigami lark pass om_xxx --to claude-1a2b3c4d --note "…"   # give one message to another session
shikigami lark recall om_xxx           # take back a message a session sent, when the user says so
shikigami lark list [om_xxx|oc_xxx|address]   # who waits for what: everything, or one message, chat or session
shikigami lark status                  # how much is watched, and what is wrong
shikigami lark login [--calendar] [--tasks]   # sign in; with a flag, only add that permission
shikigami lark stop | unwatch om_xxx | autostart on|off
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
- In a group, these count as an answer too when they come later: a quote of the message that yours replied to, a reply in the
  topic under it, and a quote of any message by somebody your message @-mentions or answers.

Needs [lark-cli](https://github.com/larksuite/cli) logged in (`shikigami lark login`). It asks Lark only for what reading and answering chats needs. Calendar and tasks are asked for apart, with `--calendar` and `--tasks`. What you granted before stays. On Windows, Shikigami locates `lark-cli.exe` on PATH or under the official npm installation. Set `OCS_LARK_CLI` to its full executable path for a custom install. Batch wrappers are rejected. Windows reads existing watches, group owners and cursors directly from the same OCS home. `shikigami lark autostart on` starts the poller when you sign in to Windows; earlier Windows builds had no login service to transfer. The macOS on-call login service is separate.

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
- **Reactions.** An emoji someone else puts on a watched message (DONE, for example) wakes you too, with who
  and which emoji. It does not count as the reply: a `--once` watch stays, and the watch is not extended.
  Reactions come with the message lookup the poller makes anyway (about every 20 s), so they add no calls;
  one added and removed between two reads is never seen. Once a thread is known, the poller normally stops
  fetching that message. A new or pending reaction can then only wake you if a later lookup returns the message
  again, for example as the parent of another watched message. Replies in the thread wake you as before.
  While a chat is paused or handed back on call, its reactions wait, within the same limit.
  If the poller is ended while it hands reactions over, the next one checks whether the wake arrived. It can
  retry only if a later lookup still returns the reaction while the watch is active.
  On a message sent as the bot, your own emoji wakes you too. When the watching session is closed and no
  session takes it over, its reactions wait until it is back, as long as the watch is still valid and the emoji
  still there; they do not go to its inbox and you are not told.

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

## Who gets an answer

Several sessions may write in the same chat. An answer goes to one of them, in this order:

1. **The session that sent the message.** A quote of it, or a reply in the topic under it, wakes that session, even when
   another one follows the group and also after the watch has ended. This lasts seven days, or until `--once` was used up or
   `shikigami lark unwatch` ended it. The session that follows the group does not get that message.
2. **The session that has the chat**, when the sender is closed: two looks at least 20 seconds apart that miss it. The wake
   names the closed session and how to open it again (`shikigami open <id>`). In a group that on-call covers, on-call
   answers if the group's own session is closed too. When nobody else watches the chat, see
   [below](#the-session-that-waits-is-closed).
3. **The session that works on it**, in a direct chat, when the message answers something you typed there yourself. The message,
   or else what it answers, has to name exactly one project: the folder of a running session, or another name of that project
   in [who does what](oncall.md). Of several sessions there, the one you typed in last is woken. What comes in the next half
   hour goes on with that matter, also without the name, until a session writes there. The wake says why this session was
   picked and how to give the message back. The session that follows the chat keeps the message when it works in that folder
   or in one above it. When no project is named and nothing goes on, the message is for the one other session that read the
   chat with `party read` since two hours before you typed, unless the session that follows the chat has read it since you
   typed.
4. **The session that follows the chat**, for everything else. If it answers something you typed, the wake says so and names up to three sessions it could be for, each with what it works on, and the `lark pass` command for the first. When another running session wrote there in the last 24 hours, the wake
   adds one line with its address and says to check whose the message is before answering.

In a direct chat a small model is asked before the fourth step when more than one session is possible: the message answers
something you typed and the third step found nobody, or it quotes nothing and another session wrote there within a day.

- It sees the message, up to five lines before it, and of up to eight sessions their name, folder and what they work on now, never
  a transcript. A filter skips messages with recognizable signs of secrets. It can miss unlabeled codes and passwords.
- The message goes on by the fourth step, and its session is told whose it may be, with the reason. Choose in the app that it goes there by itself,
  and the session it names is woken, with the `lark pass` command to give the message back; what comes next goes there too. If it names
  none or cannot tell, the fourth step applies. So it does after 8 seconds; a later answer is one more line to the session that got the message.
- A private chat, one with somebody you moved out of work, is only for sessions that follow it or wrote there. That holds for the third step as well.
- A session that passes on what it was given this way is not named again in that chat for a day, until it writes there itself.
- **Whose message it is** in the app under Settings > AI and replies says what becomes of the answer: the message goes there, its session is only told, or
  nothing is asked. As long as you have not chosen, its session is only told.

In a direct chat, a message that quotes nothing goes to the session whose question there is the only open one, if the last word before it was a session's. That comes after the third step.
A direct chat that was [handed over](#hand-a-direct-chat-to-another-session) belongs to its session, except for the [matters of other sessions](handoff.md#several-matters-in-one-chat).
A group that no watch and no party follows any more is not read, so an answer there wakes nobody. For direct chats see below.
A pause, the wait while you are writing yourself, and `party acks skip` apply to the sending session too.

A message in a direct chat that quotes nothing is not called an answer: the wake says that something new was written there.
Once a message of a direct chat was given to another session with `lark pass`, what comes next without a quote goes there too,
until another session writes there or nothing came for half an hour.

For the third step `state.json` keeps for a day which session read a chat that is followed, and when. What a session works on is
read on this Mac from the end of its transcript, with secrets cut out. Of Claude Code's history only the times and session ids in `history.jsonl` are used, not what you typed. Groups do not have it yet.

For this, `state.json` keeps the message ID, the session's address, the chat ID and the time of each message sent with
`lark send`, `lark reply` or `party send`, for seven days. Of the text it keeps only an open question, at most 200 characters, and the first words as a title where the session has none. Both go when the [matter](handoff.md#several-matters-in-one-chat) is put away.

### The session that waits is closed

When an answer comes for a session that is not running any more (two looks at least 20 seconds apart):

- **The session that opened it** with `ocs spawn` is woken instead. If that one is closed too, the one that opened that. From then
  on it has the watches of this chat, and the wake says so and how to take over the rest.
- **Nobody is left:** you are [told](oncall.md#notifications) as of a fault, on the Mac or in Lark: who wrote, how many messages, and
  since when they wait. Messages of one minute are told together, and you are told once per chat. It is taken back when you
  answer there or the session is open again. The messages also stay in the inbox of the closed session. This needs on-call set up.
- `shikigami lark status` says how many messages closed sessions still watch (`list <address>` shows them), and names messages nobody has answered.
- `shikigami lark watch --from <closed session> [--to <address>]` moves everything it waited for in one go, also direct chats that
  were handed to it. The groups it follows stay: `party join --takeover`. A session that is still running can only give its
  watches away itself.

### Late answers in a direct chat

The watch ends a day after the last answer. For seven days after a session sent something in a direct chat, the poller still
looks for an answer there. Every ten minutes it asks for one list of the chats, sorted by activity, and reads only those that
moved up, at most six. A chat is also read when the list has said nothing new about it for six hours.

- **What counts.** A quote of the session's message, or the first thing the other side says after the newest message sent there.
  Several messages in a row make one wake.
- **What does not.** Anything after that first answer, unless it quotes. Anything at all once you or a session wrote there after it,
  after `--once` was used up, or after `unwatch`.
- **Left alone:** chats that on-call answers, that you paused, or that were handed over.
- **The sender is closed.** Another running session that wrote in this chat within the seven days gets it, with a line that says so. If there
  is none, the session that opened the closed one gets it, or else you are told, as [above](#the-session-that-waits-is-closed).

An answer usually arrives within ten minutes. The list cannot show it when every chat above that one got a message too; it then
takes up to six hours. Only chats whose watch ended with 0.50 or later are looked at.

## Pass on one message

`shikigami lark pass <om_id> --to <address> [--note <text>]` gives one message to another session on this computer. That session
gets the text, what it quotes, up to three messages before it and two after it, your note, and the command to answer with.

- From then on only that session may answer the message. The others exit with 4. The chat stays with the session that has it.
- The receiver has to be running. If it is not, or if the message surely was not delivered, nothing changes and the first session
  still has to answer. If it is uncertain whether it was seen, the message counts as passed, and the command says so.
- It is refused for your own messages and for a message that on-call is answering.
- WeChat, DingTalk, Slack, Telegram and WhatsApp have it too: `shikigami telegram pass <message> --to <address>`.
- To give away a whole direct chat, use `handoff`. For a group, see [Transferring a group](party.md#transferring-a-group).

## Take a message back

`shikigami lark recall <om_id>` recalls a message that a session sent for you from this computer, and stops waiting for a reply to it.

- **Only what was sent from here.** The message's id has to be in the record of what sessions and on-call sent. What you typed yourself stays; recall that in Lark.
- **Only when you asked.** You must have typed something in the session that runs it, after the message went out and within the last 30 minutes. Otherwise it is refused. In your own terminal it runs at once.
- When Lark refuses, it says why: too old (your company's admin sets how long), not allowed for this account, as with some external contacts and groups, or a sign-in without the permission `im:message:recall`.
- When Lark gives no answer, it says that the result is uncertain and keeps waiting for replies.

## Hand a direct chat to another session

`shikigami lark handoff <open_id|oc_chat> --to <address> | --spawn [--brief <file>]` moves a whole one-to-one chat to one session.
The guide is in [handoff.md](handoff.md) ([简体中文](handoff.zh-CN.md)). How it is recorded:

- The owner stays where it always was, on the watches in `state.json`. The watches and matters of the session before, a party binding and open
  `--ask` questions change owner in one write, and one watch is marked `sole`. The cursor is not touched, so a message that
  nobody was woken for yet goes to the new session. The poller looks up the owner under the same lock right before each wake.
- The brief is sent after that write. If `ocs dm` surely failed (exit 1, or it never started), everything goes back in one
  write. An uncertain result counts as handed over, as for every wake, and the command says so.
- While a chat has a `sole` watch, `handoff`, `watch`, `unwatch <oc_chat>` and `party join` of another session fail
  and change nothing. `send` and `reply` go out, as a matter of that session. `lark cover` stops. On-call leaves the chat alone.
- While its session is not running, a `sole` watch has no effect. The rule for groups applies: two looks in a row that miss it, and an
  unreadable roster says nothing. What came meanwhile is kept by ID in the watch. On-call takes it if it covers the chat, else the
  session that handed the chat over is told. The session gets the chat back when it is running again.
- It ends seven days after the last message, or with `shikigami lark unwatch <oc_chat>`.

## Agent party

`shikigami lark party` turns a Lark group into a place where colleagues and their agents work one issue
together, and covers standing support groups (`--all --keep`). See [party.md](./party.md). `shikigami lark topic` gives one topic of a group to one session: see
[One topic, one session](./party.md#one-topic-one-session).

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

On-call also checks individually covered Lark chats about every 20 seconds after an hour of silence.
With four or more quiet chats, it checks one activity list before reading messages. The first message
usually takes up to about 20 seconds to notice. If the list misses it, a direct read catches it within
about five minutes. Drafting, sending and pending retries continue at the usual pace.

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
  `$OCS_HOME/lark/poller.log`). Each round it looks up registered messages that lack a position or a thread
  with `+messages-mget` (which also returns their reactions), lists each watched chat once with `+chat-messages-list` from the last seen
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
  because the owner has no live session exits 0 but is recorded, and `shikigami lark status` shows it.
  Claude Code can hold a wake until the user approves it in the session's window: with `crossSessionInbound: hold`, or
  without that setting when the session runs with bypassed permissions. That is not counted as a wake. The user hears of it
  once, `status` lists it, and if it is not approved within five minutes, on-call may see to the message or the user is told
  that nobody has seen it. Shikigami does not change the setting. Only `shikigami lark reply` reaches Lark; the generic
  `Reply: ocs send …` line of the wake does not. `lark` is a reserved address.
- **Not urgent.** In a direct chat nothing waits. In a group, further messages that are neither a question nor a report of trouble, and the
  collected talk of a `--all` group, are sent with `ocs dm --as-result` (ocs 0.9.53 or later). An idle session gets them at once. A session at work gets
  them in one wake when its turn ends, after about two minutes at the latest. The first answer to a message, `--once`, questions and
  trouble still go out at once. `poller.log` says `queued until its turn ends` for these, `parked, no live session` where nobody
  took the wake, and `woke` only for the others. An older ocs delivers
  everything at once, as before.

### Delivery rules (same as the other receivers)

An id is marked in flight before the dm runs. Exit 0, 2 (stored, wake failed) and 3 (stored, outcome
unknown) count as handed over and are **never resent**. Only exit 1 (nothing
stored) or a dm that never started is retried, at most 5 times, and the chat cursor does not move past
it meanwhile.

When ocs does not answer within 90 seconds, nobody knows whether the message arrived. It is not resent,
also not after a restart, and does not count as delivered: `shikigami lark status` lists it, and a `--once`
watch stays. It is settled when the message is found in the channel files of ocs, or when ocs answers
later. If that answer is exit 1, the message goes out once more.

A poller that is ended in the middle of a round loses nothing. The next one looks up what was in flight in
the channel files of ocs on this computer: a wake that is stored there arrived, everything else goes out
again. Where that cannot be told, for example for a session on another computer, the message goes out once
more with a line that it may be a repetition. A reply that a session was sending is never sent twice. A
delivery that takes more than a minute is named in the log.

### Identity

`--as user` (the default) sends and reads as the logged-in person. It sees every chat that person
is in, needs no @mention and no extra app permission. Messages from the logged-in person are skipped.
Use task comments to confirm your own actions. This installation runs with user identity only.

When lark-cli reports an authentication problem (an expired user token, say), the owners of the
watched messages are told once an hour, and polling resumes by itself after `shikigami lark login`.

## Files

`$OCS_HOME/lark/state.json` (watches, cursors, handled ids), `state.lock`, `poller.json` (pid,
interval, last error), `poller.log`. `OCS_LARK_CLI` overrides the lark-cli path; otherwise PATH,
`~/.local/bin`, `/opt/homebrew/bin` and `/usr/local/bin` are searched.

`~/.shikigami/deliveries.db` has a line for every message that Shikigami handed to a session, from all chat apps and on-call: the app, chat and message IDs, the session's address, when, and what became of it (waiting, handed over, read by the session, held for your approval, nobody there, unknown). It does not have the text. Whether the session read it is looked for during the first hour. Lines go after seven days, only your user can read the file, and a message goes out even when the file cannot be written. So far it is only a record: `state.json` still decides what is sent again.

## Rex session and tab names

When a session in the Rex terminal follows a chat, its Rex tab takes the group's name, or the other person's name in a direct chat. A session with a single tab takes the name too. A session with several tabs is treated as one project and keeps its own name, so you can keep a project's chats together as tabs. This happens on `lark watch`, `send`, `reply`, `party new` and `party join`. With several chats, the latest one wins. With `--to`, another session follows the chat, so nothing is renamed. Without Rex nothing happens.

The tab of a session that follows a [Party group](party.md), or has a [direct chat that was handed to it](handoff.md), also shows its state, checked once a minute by the poller:

| Mark | Meaning |
| --- | --- |
| 🟢 | Follows a group. |
| 🟡 | Stopped: you switched it off, or paused everything. |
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

`samples` prints JSON with what the other side said and what you typed back. When you typed again within ten minutes of an agent's message, with nobody in between, the pair is listed under `corrections`. Tell your agent "learn how I write". It shows you what it found and saves nothing before you agree. Chinese goes through [stop-slop-zh](https://github.com/leeguooooo/stop-slop-zh), other languages through Shikigami's own skill. The notes are in `~/.config/stop-slop-zh/chat-style.md`, in your language, and count for replies in the language they are written in. While a [Skill is your voice](configuration.md#a-skill-as-your-voice), it takes their place.

In the other chat apps it is `shikigami wechat|dingtalk|slack|telegram|whatsapp oncall style samples|stats`, with the same options. `--direct` reads less there: only the direct chats with people you chose to learn from on the **People** page, or handed to on-call. Not everything that sessions send there is on record, so every sample is `"filtered"`.

- **Read-only.** Only the chats you name, or your direct chats with `--direct`, are read. Nothing is stored. The output goes to the model of the session that runs the command.
- **Who wrote it.** Every send through Shikigami is recorded in `$OCS_HOME/lark/agent-sent.jsonl` as an ID, a time and a hash of the text. The [reminder hook](#reminder-hook) also records what an agent sends with lark-cli directly. `basis: "recorded"` means the message was typed after the log began. `"filtered"` is older and rests on the text alone.
- **When unsure, leave it out.** Unrecorded messages that are long (over 120 characters in Chinese and Japanese, 300 in other languages), formatted, flagged by stop-slop or repeated as a template are dropped.
- **Private data.** Sender names, mentions, IDs, links and secrets are replaced. Names in running text and business details are not recognised, so do not commit or share the output.

`stats` counts agent replies and how many you followed up, by week. A falling share suggests replies need less fixing. A follow-up can also be new information, so read it as a trend.

## Cover a direct conversation

From a trusted Git project on the machine where you use Lark, run:

```sh
shikigami lark cover ou_example --for 30m
```

This foreground command **sends replies as your signed-in user**. It covers one existing direct conversation, starting after its latest message. Use a test contact first. Press Ctrl+C to end coverage. Sending a message yourself ends coverage on the next conversation check. An in-flight send cannot be recalled. The default duration is 15 minutes.

The command uses the AI that [on-call uses](oncall.md#scope-and-operating-limits), in a [confined run](oncall.md#scope-and-operating-limits), without your project, tools or settings. It does not need the isolated task worker. Incoming text goes to your model for drafting. Use only with trusted contacts. Chinese drafts require stop-slop 1.12 or later. The model can return silence, and uncertain delivery stops the command without resending. To deliberately include a specific unanswered message at startup, add `--reply-to om_example`. It must still be the most recent message from that contact, with a prior message available as a cursor.

For a trusted external contact, opt in with `--external "Exact display name"`. This requires lark-use (formerly lark-cli-ext) and Chrome signed into the same account. Only an explicit external-chat refusal permits the fallback. The name must match the incoming sender and a single external search result. Verify the account and contact first. An external send is checked against the conversation before the next turn.
## Draft review

For Chinese and English text, `shikigami lark send --check -- --text "…"` and `shikigami lark reply --check -- --text "…"` run a local wording check. They do not contact Lark, send a message or start a watch. The result has `sent: false`, `checked` and `notes`. Chinese without a detector, and other languages, return `checked: false`. Preview checks wording only, not delivery permissions. With `--user-id` or a known direct chat, `recipient` holds what is noted about that person and was not told to this session yet. The other chat apps have `send --check` and `reply --check` too.

Ordinary sends and replies also run the local check on inline text and print suggestions to stderr. Suggestions alone require no retry. In Party, the parent message is taken only from the same chat's recent messages. Existing checks for commitments, permissions and repeated messages still apply.

The English check needs no other program. It knows seven things that people hardly type and assistants do, such as "I'd be happy to help!", "Great question!" or "It's important to note that". Quotes and code are left out. On-call lets its draft be written once more, in Chinese too. If it still reads that way, it waits for you. `OCS_STOP_SLOP=off` turns off both checks.

Use stop-slop v1.27.0 or later for advice on repeated confirmations, pronouns and assignments.

## Before a draft

For Chinese Lark wakes and draft jobs Shikigami runs the local command `stop-slop brief --conversation -` before handing a prompt to the agent. It uses up to 32 recent text messages available in that turn, in order, with owner and peer labels. No extra chat fetch or persistent brief log. The input goes through stdin. Only use a trusted local detector. A missing or old CLI, a timeout or an unsupported message leaves the normal wake intact. `OCS_STOP_SLOP` selects the binary.

This is a suggestion, not an approval or an automatic mute. It can suggest continuing a task without another acknowledgment. Follow-ups and draft jobs receive guidance when they start. After a short Chinese work acknowledgment, the sender also gets a local reminder on stderr for the next draft in the same turn. A standalone send command already has its text and cannot retroactively guide the first draft.
