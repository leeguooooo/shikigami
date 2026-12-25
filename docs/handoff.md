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

## Opening a new session

`--spawn` uses `ocs spawn` in the current directory. In Rex the session opens as a tab beside the current one, named after the other person. The chat moves only once the new session is running. If none comes up within 90 seconds, nothing changes.

## Limits

- Direct chats in Lark on this computer. For a group use `shikigami lark party join <oc_chat> --to <address> --takeover`.
- The chat needs at least one message.
- The block holds for commands of Shikigami. A session that calls lark-cli directly is not stopped.
- A brief over about 1800 bytes is kept in `$OCS_HOME/lark/handoff/`, readable only by you, and the new session is told to read it.
