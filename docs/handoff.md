# Hand a direct chat to another session

English · [简体中文](handoff.zh-CN.md)

One session often follows several chats. When a direct chat gets long, each message there interrupts its other work. Give the whole chat to a session of its own:

```sh
shikigami lark handoff ou_example --to claude-1a2b3c4d --brief notes.md   # to a session that is open
shikigami lark handoff oc_example --spawn --brief notes.md                # to a new one
```

You can also tell the session: "give the chat with Kim to a session of its own". A session that follows several chats is told about this once when a direct chat gets long.

## What happens

- Everything the session before waited for in the chat moves to the new session, also what was asked in a topic or with `--once`. Whatever the other person writes from then on wakes the new session, except answers to [another session's question](#several-matters-in-one-chat).
- The new session gets the chat, the commands to read and answer it, and the text of `--brief`. It is told to report to the session that handed over only when the matter is done or stuck, or when it needs a decision.
- A session that had the chat before is told that it no longer does.
- If the message to the new session cannot be delivered, the chat stays where it was.

## In the app

The **Chats** page of the Mac app has your open sessions on the left and the chats on the right, each with the last message and with who answers there. To give a chat to another session, drag it onto that session, or press the name beside it and choose. A phone has the second way.

- **Undo** is offered for a few seconds and brings back who had it. What the session was told until then cannot be taken back, and that is said there.
- If the session before is just at work, the chat moves when its turn ends, so that an answer it is writing still goes out. Press **Now** not to wait, or **Cancel**.
- **New session** opens one for the chat. The chat moves once it runs, within 90 seconds, or stays where it was.
- **On-call** takes it back from sessions. If on-call does not cover the chat yet, you are asked first.
- A chat with somebody from private life is not given to a session of work without a question.
- [Matters of other sessions](#several-matters-in-one-chat) stand below their chat and move one by one.
- A closed session keeps its chats and opens again when a message comes. **Reopen** beside it does so now. Only what no session can take and on-call does not cover is under **Nobody**.
- Channels in Slack stay where they are.

The last messages are read when the page shows them and are not kept. A phone and another Mac get neither them nor the titles of matters.

### What became of a message

Where on-call answers, the line below the name says how the last message ended:

- **Answered**, with what went out.
- **Not answered**, with the reason. Grey means that no answer was needed. Amber means that something kept it from answering, such as a picture it cannot read or an AI allowance that is used up.
- **Needs you**, with what they want.

Press the row for the steps: what was said, when a reply was begun and how it ended. **Should be answered** writes a draft for you and puts it under Waiting; nothing is sent. Press twice, or use the icon that shows under the pointer, to open the chat itself. Rows without steps open it with one press.

Kept for 7 days on this Mac are the ids of the messages, the times, what was done and the reason, which the AI puts in its own words. What people wrote is read from the chat when you open the row. If that fails, it says so. A phone shows how it ended, without the AI's reason and without the steps. Chats that a session answers show their last message, since a session does not note why it stays silent.

## Several matters in one chat

One person often deals with two projects of yours, each with its own session. The session that has the chat is its host. Another session that has a question there just sends it, in every chat app:

```sh
shikigami lark send -- --chat-id oc_example --text "Which week does the timetable start?"
```

- That question becomes a matter of the session that sent it. Nobody has to register anything, and the chat stays with its host.
- An answer that quotes a message goes to the session that sent it. Without a quote it goes to the session whose question is the only open one. When several are open, when you wrote there last, or when it is something new, the host gets it. The host is told what the others wait for, with the command to [pass it on](lark.md#pass-on-one-message).
- **On-call can be the host**, where it covers the chat and no session has it as a whole. It answers what is new, even while sessions wait for something there. It is shown their matters first: what is about one of them goes to that session, and on-call says nothing. So do pictures and files, which it cannot look at. If it has not begun after two minutes, is paused or taken off the chat, the session that wrote there last gets the message, as without on-call.
- **A session is closed with something open:** the host has it from then on, with what it is about and what was asked. A session is woken for that. On-call answers what was still unanswered. Without a host it goes to the session that opened the closed one, else you are told when somebody writes.
- Only the session that a message woke, or that it was passed to, can answer that message.
- **One matter at a time.** While another session's matter is half said in a direct chat, a new message waits its turn. The command says so. It goes out by itself once that matter is settled, or once nobody has written there for ten minutes. It passes every check once more then. If something was said meanwhile that may have to do with it, or a check stops it, it goes back to its session, which is woken. An answer to the other person never waits. What you told on-call to ask later waits in the same way.
- `--urgent '<why>'` before the `--` sends it at once, and the session that was interrupted is told why. It gets by nothing else: a pause, "show me first", a trial and the hourly limits hold.
- While the host is running, no other session can take the chat. The host can give it away, and so can you. Only what the host itself has there goes along; the matters of other sessions stay theirs.
- `shikigami lark list <oc_chat>` shows the host, and each matter with its session and what it waits for.
- A matter is put away after a quiet day, when its session ends it with `unwatch <message>`, or when nobody waits in the chat any more. "I'll check" keeps it open. The question, at most 200 characters, is kept in `state.json` on this computer until then, and a message that waits its turn until it leaves. It is in no log, no backup and no statistics.

In a Lark group, a matter can have a topic and a session of its own: see [One topic, one session](party.md#one-topic-one-session).

In groups, quotes, `pass` and `list` work the same way. Several people talk there at once, so a message without a quote is never taken for the answer to the only open question, and nothing waits its turn.

The host ends it with `shikigami lark unwatch oc_example`. A chat where nobody writes for seven days is free again. You can write there yourself at any time.

## When the session is closed

Shikigami looks about every 20 seconds whether the session is still running. After two misses in a row the chat is nobody's until the session is back. A list of sessions that cannot be read does not count.

| Meanwhile | What happens to new messages |
| --- | --- |
| On-call covers the chat | It answers, and starts with what the session may have missed. |
| No on-call | The session that handed the chat over is told which messages nobody answered. It can answer, take the chat back or give it to a new session. |
| That session is not running either | `shikigami lark status` shows the chat and how many messages nobody has seen. |

Other sessions may write in the chat meanwhile, and the one that does so with `lark send`, `reply` or `watch` has it from then on. Otherwise a session that comes back with the same address, after a restart or with `shikigami open`, has its chat again and hears what came. In Rex the chat also moves along after `/clear` in the same tab, and the session is opened again after a restart of Rex, [as with groups](oncall.md#when-a-groups-agent-is-gone).

A message that arrived up to two and a half minutes before the session closed counts as unread, unless the session wrote through Shikigami after it. So you may be told of one that was read.

## In WeChat, DingTalk, Slack, Telegram and WhatsApp (beta)

Tell a session "take over the chat with Kim in WeChat", and it runs:

```sh
shikigami wechat take <chat|name>                                  # this session has the chat; also a group
shikigami wechat handoff <chat|name> --to <address> --brief <file> # another session has it
shikigami wechat pass <message> --to <address> --note "…"          # one message is for another session
shikigami wechat give-back <chat|name>                             # settled: yours and on-call's again
```

`dingtalk`, `slack`, `telegram` and `whatsapp` work alike. A session may do this only when you said so to it. Words passed on by another session do not count. Nothing changes until one of these commands runs. It has been tested with made-up data only, not with real accounts.

- On-call stops in that chat. The session is told which messages still wait. A message that on-call has already begun to answer stays with on-call, and the session is told how that ended.
- A chat you switched off, "pause everything", leave, a trial you chose and "show me first" hold for every session that writes there. It cannot promise things you have not agreed to.
- "Take back everything" also takes back the chats that sessions have, and tells them.
- When the session is closed, the table above applies. If nobody is left to tell, you are notified.
- After seven quiet days the chat goes back by itself. The session is told a day before.

In a group, only messages that mention you or answer you wake the session. With `--all` it reads everything that anybody writes there, so it has to ask you first.

To give a group a session of its own, use `take <group> --all`; no script has to watch it. A message usually wakes the session within 40 seconds. While it is at work, what comes in waits for the end of its turn, two minutes at most, and arrives as one wake. You are told when the session is closed. `shikigami wechat status` lists which session looks after each chat, and whether it is being watched now.

| App | What to know |
| --- | --- |
| WeChat | Direct chats and groups. Of two accounts, each has its own chats. |
| DingTalk | Direct chats and groups. An @ to everybody does not count as a mention. |
| Slack | Direct chats. Channels cannot be taken over yet. |
| Telegram | Direct chats and groups. |
| WhatsApp | Direct chats and groups. The tool does not say who is mentioned, so without `--all` only answers to your messages count. The limits on how fast messages go out stay. |

## Opening a new session

`--spawn` uses `ocs spawn` in the current directory. In Rex the session opens as a tab beside the current one, named after the other person. The chat moves only once the new session is running. If none comes up within 90 seconds, nothing changes.

## Limits

- Direct chats in Lark on this computer. For a group use `shikigami lark party join <oc_chat> --to <address> --takeover`, or `party fresh` to [go on in a fresh session](party.md#go-on-in-a-fresh-session).
- The chat needs at least one message.
- Matters are noted for commands of Shikigami. What a session sends with lark-cli directly is not.
- WeChat messages cannot quote through Shikigami, so there only the only open question counts.
- A brief over about 1800 bytes is kept in `$OCS_HOME/lark/handoff/`, readable only by you, and the new session is told to read it.
