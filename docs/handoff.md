# Hand a direct chat to another session

English · [简体中文](handoff.zh-CN.md)

One session often follows several chats. When a direct chat gets long, each message there interrupts its other work. Give the whole chat to a session of its own:

```sh
shikigami lark handoff ou_example --to claude-1a2b3c4d --brief notes.md   # to a session that is open
shikigami lark handoff oc_example --spawn --brief notes.md                # to a new one
```

You can also tell the session: "give the chat with Kim to a session of its own". A session that follows several chats is told about this once when a direct chat gets long.

## What happens

- Everything that is waited for in the chat moves to the new session, also what was asked in a topic or with `--once`. Whatever the other person writes from then on wakes only the new session.
- The new session gets the chat, the commands to read and answer it, and the text of `--brief`. It is told to report to the session that handed over only when the matter is done or stuck, or when it needs a decision.
- A session that had the chat before is told that it no longer does.
- If the message to the new session cannot be delivered, the chat stays where it was.

## One session at a time

Other sessions cannot write in the chat. Their command says who has it and how to take it back:

```sh
shikigami lark handoff oc_example --to <own address>   # take it back
shikigami lark unwatch oc_example                      # the matter is settled, by the session that has the chat
```

A chat where nobody writes for seven days is free again. You can write there yourself at any time.

In a chat that was not handed over, several sessions may still ask something. Only the session that a message woke can answer that message.

## When the session is closed

Shikigami looks about every 20 seconds whether the session is still running. After two misses in a row the chat is nobody's until the session is back. A list of sessions that cannot be read does not count.

| Meanwhile | What happens to new messages |
| --- | --- |
| On-call covers the chat | It answers, and starts with what the session may have missed. |
| No on-call | The session that handed the chat over is told which messages nobody answered. It can answer, take the chat back or give it to a new session. |
| That session is not running either | `shikigami lark status` shows the chat and how many messages nobody has seen. |

Other sessions may write in the chat meanwhile, and the one that does so with `lark send`, `reply` or `watch` has it from then on. Otherwise a session that comes back with the same address, after a restart or with `shikigami open`, has its chat again and hears what came. In Rex the chat also moves along after `/clear` in the same tab, and the session is opened again after a restart of Rex, [as with groups](oncall.md#when-a-groups-agent-is-gone).

A message that arrived up to two and a half minutes before the session closed counts as unread, unless the session wrote through Shikigami after it. So you may be told of one that was read.

## Opening a new session

`--spawn` uses `ocs spawn` in the current directory. In Rex the session opens as a tab beside the current one, named after the other person. The chat moves only once the new session is running. If none comes up within 90 seconds, nothing changes.

## Limits

- Direct chats in Lark on this computer. For a group use `shikigami lark party join <oc_chat> --to <address> --takeover`, or `party fresh` to [go on in a fresh session](party.md#go-on-in-a-fresh-session).
- The chat needs at least one message.
- The block holds for commands of Shikigami. A session that calls lark-cli directly is not stopped.
- A brief over about 1800 bytes is kept in `$OCS_HOME/lark/handoff/`, readable only by you, and the new session is told to read it.
