# Go back to a session

English · [简体中文](sessions.zh-CN.md)

Close the Claude Code and Codex sessions you are done with. You can find any of them again and carry on with the same conversation.

```sh
shikigami sessions              # the sessions of the last week, by project
shikigami sessions login 500    # those with all of these words, also in what was said
shikigami open 5d9ec432         # go back to one
```

You can also ask any agent session: "open the one from yesterday where we changed the login". The [Mac app](../app/README.md) has the same list with buttons.

Sessions that stand at a permission prompt or a question of the agent come first, under "waits for you". One whose turn is over while a command of it still runs says so. Claude Code reports both; Codex does not.

## What `open` does

| The session | What happens |
| --- | --- |
| Is open in Rex | Rex switches to its tab. |
| Is open in tmux or another terminal | You are told where, and the program comes to the front. It is never opened a second time. |
| Is closed | It opens again as the same conversation, in the directory it was started in. The new tab goes into the Rex window that has a tab in the same directory, else in the same project, else into a new one with the project's name. |
| Is closed, and there is no Rex | It opens in a window of a tmux you are attached to, else in Terminal. |
| Was started in a directory that is gone, such as a deleted worktree | Nothing opens, and you are told which directory it was. |

A session starts with the options it had before, if Shikigami saw it running. If it did not, the session gets the usual options and you are told so. If one of its options is not known to this version, nothing opens until you add `--plain` for the usual options.

If it cannot be told whether a session is open already, it is not opened.

## What the list shows

By default: sessions that are open, that you pinned in the app, that follow a chat, or that you typed in more than once. A single question with a short answer and what scripts ran are left out. A search looks through all of them, and `--all` lists them. This is decided by what the transcript says about who wrote each message, not by the title.

A session is called what its Rex tab was called when it was last seen, else by its title, else by the first thing you typed.

## What is read and kept

- The transcripts of Claude Code (`~/.claude/projects`) and Codex (`~/.codex/sessions`) are read and never changed or deleted.
- To search quickly, what you and the agent wrote is copied to `~/.shikigami/sessions.sqlite`, which only your user can read. The output of tools is not copied. When a transcript is deleted, its copy goes at the next look.
- Nothing is sent anywhere, and nothing of it is logged.
- The first look reads all transcripts in the background: about a minute for 15 GB. After that only what was added is read. Delete the database at any time to start again. Pins and the options of sessions that are closed are lost with it.

## Limits

- macOS and Linux. Opening in a new tab needs Rex, tmux or the Mac's Terminal.
- Codex does not tell whether a session is working, so the app always asks before it closes one. The options a Codex session was started with are not kept.
- Sessions open in the Claude or Codex desktop app are listed. Close them there.
- Sessions on other computers are not listed.
