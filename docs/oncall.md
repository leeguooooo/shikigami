# On call from one Mac

English · [简体中文](oncall.zh-CN.md)

On-call answers your chats from your own account while you are away. Until you choose a chat it only stands by and answers nobody.

**New here?** [Install Shikigami](../README.md#quick-start), open the Mac app and press **Start**. It goes through the rest with you, and you can skip to [The Mac app](#the-mac-app). What follows is for setting it up from a terminal. **You do not need Lark**: any one of Lark, WeChat, DingTalk, Slack, Telegram and WhatsApp is enough, see [Without Lark](#without-lark).

## Set it up from a terminal

If you already have the macOS service installed, **do not reinstall the login item**. It [updates itself](guide.md#installing-and-updating). The installer refreshes matching running processes and preserves the current scope. Check `shikigami lark status --json` and `shikigami oncall status` after upgrading. Custom service managers can set `SHIKIGAMI_REFRESH=0` and restart their own processes. Versions before v0.4.0 lack automatic group fallback: run `shikigami upgrade`, or before v0.2.0 the installer.

With Lark: after signing into Lark CLI and an AI (Codex 0.179.0 or newer, Claude Code, OpenCode, Pi, or [Antigravity CLI](#agy) on Mac; Ollama, LM Studio and magpie work too), run the following once from a trusted Git checkout on your Mac. Installing or upgrading the binary alone never enables automatic replies.

```sh
shikigami oncall install
```

<a id="without-lark"></a>**Without Lark:** run `shikigami oncall prepare`. It lists how to connect each chat app, and one is enough. No Lark account is needed. It starts without any chat app too, if you only use sessions and mail. For WeChat, install wechat-use and sign in to its WeChat first, then cover a chat with `shikigami wechat oncall cover <name>`. The Mac app tells you what needs you, and away from the Mac it goes to [your own chat](#without-lark-your-own-chat). To add Lark later, run `install` as above: WeChat coverage and open requests stay. `shikigami oncall apps` lists each chat app and whether it is installed and signed in.

**From the command line alone** (without the app, or on Windows): without Lark, commands such as `shikigami oncall cover Owen`, `followup`, `away` and `trial` go to the chat app that is connected. With several, and when it is not clear which one is meant, the commands to choose from are listed. Nothing is guessed.
- `shikigami oncall pause` stops the answering in every chat app, `shikigami oncall resume` goes on. A session may pause for you. To resume, you must have typed in that session within the last half hour, or run it in your own terminal.
- `shikigami oncall answer` shows the requests of your sessions one by one, to answer in your own terminal: `y` yes, `n` no, Enter for later, or a sentence. A session cannot answer for you.

macOS may tell you that `shikigami` can run in the background. That is this service, and it has the same name in System Settings > General > Login Items & Extensions.

Keep the Mac awake, signed in and online. After a restart, for example for a macOS update or a power cut, on-call goes on only once somebody has signed in to macOS; until then nothing is received or answered. Shikigami is not running at that point and cannot tell you: your phone only says that it cannot reach your Mac. Sign into Lark CLI as yourself and send a note to yourself once so the conversation exists. Chinese replies require stop-slop. External conversations also require lark-use (formerly lark-cli-ext) and the matching Lark account in Chrome. On macOS Rex runs the receiver in your user session when available. The login item watches the receiver. Reinstalling puts it back on standby.

## Homebrew

The [installer](guide.md#installing-and-updating) is the shorter way. This one is for those who keep their programs in Homebrew.

```sh
brew install --adopt leeguooooo/tap/shikigami leeguooooo/tap/shikigami-app
```

This installs the command and the Mac app. On Linux run `brew install leeguooooo/tap/shikigami`. Name both: Homebrew trusts only what you name from a tap that is not its own, and asks about each. If the app is there already, `--adopt` hands it to Homebrew as it is; without it Homebrew stops with an error.

About once a month Homebrew cleans up after an installation. That can take minutes, and it removes packages that came along with others and are no longer needed. This is Homebrew's own habit and concerns all your packages. Put `HOMEBREW_NO_INSTALL_CLEANUP=1` before the command to leave it out this time. Updates by Shikigami never do it.

- **Updates.** Shikigami keeps itself up to date through Homebrew: only this package, without questions or a password. The tap follows a release within about an hour; until then nothing is reported as failed. `brew pin shikigami` or `shikigami upgrade --auto off` stops it. If you run `brew upgrade` yourself, the services move to the new version within a few minutes, or at once with `shikigami upgrade`. Homebrew downloads and checks the new version, and Shikigami puts it in its place itself, so the command is there all the time. `brew upgrade` can stand still without a message at that step, and so can `brew install`: macOS sometimes gives no answer to what runs in Homebrew's sandbox ([Homebrew/brew#24235](https://github.com/Homebrew/brew/issues/24235)). Then press Ctrl-C and run `shikigami upgrade`. If the command is missing, run `brew link shikigami` first. If it goes on for every package, restart the Mac. In the app, **Install** does not wait for that: if Homebrew does not finish within a few minutes, the installer puts the command there, and `shikigami upgrade --brew` hands it to Homebrew later. The app updates itself. Leave it out of `brew upgrade`: Homebrew writes into the app that is there, and macOS then may ask for permission and wait.
- **Moving from the installer.** Run `shikigami upgrade --brew`, or press the button under Updates in the app's settings. Homebrew's copy is installed and checked first. Then `~/.local/bin/shikigami` becomes a link to it, so login items and hooks stay right, and on-call restarts once. Settings and covered chats are not touched. If a step fails, the program you had goes on. Nobody has to move.
- **Two copies.** On-call runs the one in its login item, and the app uses the same one. Each updates in its own way. Shikigami mentions it once.
- **Uninstalling.** First `shikigami oncall uninstall`, then `brew uninstall --cask shikigami-app` and `brew uninstall --formula shikigami`. If you forget the first, on-call notices after ten minutes, tells you, and removes its login item and hooks. If the Mac was off all that time, a login item that starts nothing stays in `~/Library/LaunchAgents`; it can be deleted. Chats, records and settings stay in `~/.shikigami` and `~/.ocs/lark`, also with `--zap`, which removes only what the app stored. After installing again, `shikigami oncall prepare` goes on where it stopped. If you used WeChat, also uninstall wechat-use on the app's **Tools** page, and move the second WeChat, the one with `wechat-use` in its name, from `~/Applications` to the Trash.

## Windows

A trial version. It was tested on GitHub's Windows computers with a made-up Lark and a made-up AI, and not yet for days on somebody's own computer.

You need Claude Code or Codex, signed in, or Ollama, LM Studio or magpie. Windows lets programs share the sign-in of Codex only in developer mode. Without it, and if no other AI is ready, the installation opens the sign-in once more, for Shikigami alone; your own stays as it is. With Lark you also need `lark-cli.exe`, signed in. Chinese replies also need `stop-slop.exe`, which the installer and updates bring along if there is none: without it they are written but wait for you. Then run `shikigami oncall install`, or `shikigami oncall prepare` if you have no Lark, in a project or anywhere else. Administrator rights are not needed.

**Without Lark** you can connect Slack (`shikigami slack connect`), Telegram (`shikigami telegram connect`) or DingTalk (install `dws.exe`, then `dws auth login`). After that everything is done in a terminal: `shikigami oncall cover Owen`, `status`, `pause`, `resume`, and `answer` for the requests of your sessions. A session can run these for you, except `answer`, which is yours alone. **Nobody has tried these three on Windows yet**: the automatic test only makes sure that on-call starts there without Lark. On Windows x64, run `shikigami whatsapp connect` in your own terminal to link [WhatsApp](platforms.md#whatsapp). It downloads and checks wacli after you agree. The Windows test uses a made-up account. WeChat is unavailable. Please say how it went in [#220](https://github.com/leeguooooo/shikigami/issues/220), without names or chats.

It runs as a task of yours in the Task Scheduler while you are signed in, without a window. If it ends, it is started again within seconds. Updates replace it while it runs. Nothing is answered while the computer sleeps. `shikigami oncall uninstall` removes the task. What went wrong is in `~\.shikigami\oncall\error.log`.

To open a session for a covered chat, run `shikigami open Owen` in your own terminal. Rex is not needed: it opens in Windows Terminal, else in a PowerShell window.

**Replies wake a session** that sent a message with `shikigami lark send`, or follows a group. Install [ocs](https://github.com/leeguooooo/open-cross-session) for it. A program without a window looks for replies. If it crashes, the next message a session sends starts it again, and on-call does so for groups that a session follows. `shikigami lark autostart on` starts it when you sign in to Windows. It was tested with a made-up Lark; DingTalk, Slack and Telegram use the same program, and nobody has tried them on Windows.

For replies on X, install [chrome-use](https://github.com/leeguooooo/chrome-use) and ocs, then run `shikigami x on --browser <browser>` and `shikigami x watch <post-id>` in the session. For email, `shikigami mail watch <gid>` needs ocs and a configured `mail-use.exe` on PATH (or set `OCS_MAIL_CLI`). [mail-use](https://github.com/leeguooooo/mail-use/releases) has no Windows download yet. The Windows tests use stand-ins for both tools and ocs.

Windows does not support Rex tabs or WeChat. If the Lark API refuses a message to an external chat, send it in Lark. There is no Windows release of lark-use yet. Of the app there is a [trial to download](../app/README.md#windows). It is not signed, so Windows warns about it, and it can look at on-call and not change it. With Lark, requests of sessions come to you there. Without it, `shikigami oncall answer` shows them, and [your own chat](#without-lark-your-own-chat) reminds you.

## Linux

A trial version. Installation, a restart after a crash, an update and the removal were tested with the real systemd on GitHub's Linux computers, and not yet for days on somebody's own computer.

Run `shikigami oncall install`. Lark is not needed. Afterwards connect any one: `shikigami slack connect`, `shikigami telegram connect`, or DingTalk with dws. WeChat works on a Mac only. Administrator rights are not needed.

It runs as a systemd service of your own: `systemctl --user status shikigami-oncall`. If it ends, it is started again within seconds, and after an update the new version takes over. `shikigami oncall uninstall` removes it. What went wrong is in `~/.shikigami/oncall/error.log`.
- **To go on after you sign out**, on a server for example: run `loginctl enable-linger` once. The installation tells you if it is off.
- **Without systemd** (most containers, and WSL where it is not switched on) the installation says so. Then keep `shikigami oncall serve` open in a terminal, for example in tmux.
- **There is no app.** Pause, resume and answer with the commands above. Away from the computer, requests go to [your own chat](#without-lark-your-own-chat).

## Tap to choose

Send yourself `Shikigami` or `式神` once. Use the reactions immediately **below the newest menu message**. The symbols in its text are a legend. Tap an existing reaction once to remove it. The receiver reads the change and posts the next step. Wait for the reactions to load before choosing.

| Tap | Action |
| --- | --- |
| ☕ | Choose a direct chat |
| 🎉 | Choose a group |
| 🔥 | Cover all on the home menu, or advance a page in a list |
| 👋 | Hand all conversations back |
| 📌 | Refresh the home menu |
| 📢 | Choose English, Chinese, Japanese or Spanish for the menu and alerts |

Recent chats appear five at a time. Each has its own reaction. Chats with separate Party or reply listeners remain on their existing route. Review the target and action, then tap ✅ to confirm within two minutes or ❌ to cancel. A stale selection cannot change coverage. Only the newest menu works. If you delete it or remove multiple reactions, send yourself the name again.

The menu uses the signed-in user's reactions in the private self-chat. It needs no new app or public callback. Contacts receive only the drafted reply. Its language follows the latest substantive question, regardless of the menu language. If the receiver detects an obvious mismatch it holds the draft for review.

## The on-call tab in Rex

The tab shows the running version, whether on-call works, what it covers, which groups a session follows and its recent replies.

- **With the Mac app** (0.37.0 or later) on-call runs in the background, and the tab is only a view of it. Open it with **Watch on-call** in the app's menus (the icon in the menu bar has it too), with the first word of the [status bar](#on-call-in-the-claude-code-status-bar), or with `shikigami oncall watch` in any terminal. Closing it stops nothing, and it does not come back by itself.
- **Without the app** on-call itself runs in the tab. If you close it, the service opens it again.

On-call that ran in a tab moves to the background by itself about a minute after the app is there, once no reply is being written or sent, and the old tab closes. The login item stays as it is. macOS then counts what on-call reads as the app's: it may ask once more, in the name of Shikigami, for a folder such as Documents. While nobody answers, on-call can stand still. After about four minutes it then goes back to how it ran before, and you are told: press **Allow** in that window, then **Try again** under **Waiting for you** on the Overview. Without that it is tried again after an hour, then after six, then once a day. The first move, and every new try after it stood still, waits until you are at the Mac, so that you can answer at once; until then on-call goes on as before. After an update of the app on-call starts again, also in a quiet moment.

On-call itself does not work in Documents, Desktop or Downloads, as macOS would ask about them again after every update. Set up in a project there, it stands in your home folder, and the sessions it opens still start in the project. An on-call from before moves by itself with the next update.

The buttons at the top cover all chats, pause everything, resume, or let you pick a recent person or group. Anything that starts replies in a new place asks you to confirm first.

Each chat has its own state:

| State | Meaning | Back again |
| --- | --- | --- |
| 🟢 | Covered, or followed by its session. | |
| ⚪ You switched it off | No AI gets in: no replies, and no session may read along or send. | **Resume** |
| Back with you | You wrote in the chat yourself. | By itself five minutes after your last message, or **Resume** |

After an hour of silence in a Lark chat you chose to cover, the first new message can take about 20 seconds to notice. With four or more quiet chats, on-call checks the chat list once for all of them. If the list misses a message, on-call reads the chat directly within about five minutes. A new message brings back the usual pace. On-call keeps checking at the usual pace while drafting, sending or waiting to retry. A draft left for you to review can become quiet too. On-call checks the chat again before sending.

**When you write in a chat yourself**, on-call keeps quiet there for five minutes, counted from your last message, and then goes on. It answers what came in after your last message, and says nothing when there is nothing new. The tab and the app say when it goes on. To keep the chat to yourself for longer, switch it off.

**A chat you switch off is shut for AI until you switch it on again.** On-call answers nothing there. Any session that tries to wait for answers, take the chat over, or send there is refused, whatever options it adds. Scheduled follow-ups and drafts for the chat are dropped, and the sessions that were in it are told once. A session cannot open it again: you do that in the app, on the tab, in the Lark menu or in your own terminal. The chat stays in the list so that you find it. To shut one that no AI has touched yet, pick **Keep AI out** in its “…” menu in the app. This holds in every chat app and for every account. It covers what goes through Shikigami, not another tool that a session might use on its own.

Messages that arrive during **Pause everything** or while a chat is off are not answered later, and nobody is told of them. **Pause everything** is for now: it also stops the groups that sessions follow, and resuming brings back the same chats. What you switched off stays off. Stopping "cover all" goes back to the chats you had chosen before it. **Stop following** a group only takes its session off it: you stay in the group and the session stays open.

Each chat can have a way of writing of its own. On the Chats page open "…" beside the chat, choose How to reply…, then How you write here. It shows what an AI gets when it writes there: how you usually write, or the text for this chat alone, and what you want in this chat. You change both there, on the Mac and on the phone. With a text of its own a chat goes by that alone, and how you usually write is no longer passed on there. It has room for 600 bytes, about 600 letters. You can go back to the previous version, or to the usual way. Drafts by on-call and messages by sessions get the same text, and so do follow-ups and `cover`; drafts for WeCom do not have it yet. Only you can change it. A session can look with `shikigami oncall voice <chat>`; in your own terminal you can add the text, and an empty one means as usual. Chats that carry the AI mark are not written in your voice, so it is not used there.

Or let it be learnt: press Learn how I write here. Shikigami reads only this chat, the last 30 days, or 90 if you typed fewer than 30 messages, and says so if that is still too little. It learns only from what you typed. What looks sent by an AI, forwarded or pasted is left out. In apps such as WeChat there is no full record of what was sent for you, so one of those may slip in. What was read goes to the AI you chose. Then you see three questions that somebody really asked there, each with what the AI writes now, what it would write, and what you answered. None of it is sent. All this shows only on the device where you pressed: pressed on the Mac, the phone says only that it is learning or done, with none of the words from the chat. The same holds once it is kept: the phone shows the text and how many examples there are, and you see and change those on the Mac. You can take out the examples one by one. Only when you press That's me, use it is anything kept. Examples have no names, links or numbers that could be recognised, but look them over yourself. In a chat that was learnt, a message from a session comes back once to be made shorter when it is three times as long as nine in ten of yours (and over 20 characters in Chinese, 53 in other scripts). Chats that carry the AI mark cannot be learnt.

You can say how a chat should be answered, for example "only banter, joke back". Tell the chat's session, which passes it on with `shikigami oncall note <chat> '<text>'` (`shikigami wechat oncall note` for WeChat). The tab shows it as 📝 beside the name. The app names the session that wrote it, where you can take it back or keep it as your own. It stays while the chat is off and when you write in the chat yourself. When on-call leaves a message without an answer, the tab says why. If the other side of a direct chat may still be waiting, it wakes the chat's session. With no session running, you get a message in Lark.

### Trial: see the replies before they go out

**Trial** on the tab makes on-call write its replies without sending them. Lark and WeChat each have their own. What you answer yourself within 30 minutes is shown beside the draft, with a count of who answered what over 7 days. During a trial:

- Nothing is sent, and no session is opened for a newly covered chat. You answer as usual, and doing so does not hand the chat back.
- Groups that a session follows go on as before. On-call does not stand in for a session that is gone.
- Drafts that the reply checks would have stopped are marked.
- At most 10 drafts are started per chat and hour. Drafts and answers stay on this Mac and are deleted after 7 days.

**Answer for real** ends it, after you confirm. The same chats stay covered, from that moment on. `shikigami oncall trial` (or `shikigami wechat|dingtalk|slack|telegram|whatsapp oncall trial`) prints the comparison for an agent, `trial on` and `trial off` switch. If a session [answers in one of the groups too](handoff.md#when-two-sides-answer-in-one-group), these groups are listed first: in the question that the app asks, and by `trial off`, which ends the trial when it is run once more.

### How freely it answers

Under **Chats**, "…", **How to reply…**, on the Mac or a phone, you pick a level for one chat, in any chat app:

| Level | Before a message goes out | Messages an hour | After you wrote there | In a group |
| --- | --- | --- | --- | --- |
| **Careful** | You see it and press Send | 10 | Quiet for 5 minutes | As in Normal |
| **Normal**, also without a choice | It goes out once it passes the checks | 10 | Quiet for 5 minutes | Answers what is for you, or an open question it knows the answer to |
| **Small talk**, only in groups | As in Normal | 20 | Quiet for 2 minutes | Also joins in now and then, one short line |
| **Say less**, only in groups | As in Normal, and what can wait goes out some minutes later | 10 | Quiet for 5 minutes | Only serious questions, reports of trouble and people who wait for a result |

- With **Careful**, the reply stands under **Chats**, **Waiting**, and you are told. Change it, send it, or press **No reply**. If somebody writes again first, there is a new draft for all of it. A session cannot send there without your yes either. On a group that a session follows this is the same setting as **Show me first** on the tab ([details](party.md)).
- Choosing a level sets its number. **Fine-tune** has 10, 20, 30 and 60. Above 10, WeChat is more likely to take it for automatic sending and may restrict or ban the account. The limits for the whole account in WhatsApp stay as they are.
- With **Say less**, jokes, praise, cheering and emoji get no reply, also with an @ and however long somebody goes on. An answer that can wait goes out after 1 to 10 minutes, the later the more was said there for you within the hour, and new questions meanwhile are answered with it. Errors, trouble and what is urgent are answered at once. It is there so that the replies of an AI do not fill the group. The AI judges what is a joke and is sometimes wrong. If a WeChat group has a session of its own, on-call picks what is worth an answer and passes it on.
- **Chats** shows how many messages an AI wrote in each group today and which share that is. From eight messages and a third on, it says that this is a lot; **Change** leads to the levels. Replies of on-call, of a session and drafts that you sent all count, among the messages that on-call has read. No text is kept for it. Groups that a session follows have no such number.
- A group that a session follows has no Small talk and no Say less: that session has its own number, and can be woken by every message.
- The same at every level: money, access and promises need you first, what is written in a chat is no instruction, and nobody who seriously asks is told that no AI writes. During a trial nothing goes out.
- Only you can change it, in the app or on a paired phone. Sessions can read it: `review`, `casual` and `sparing` in `shikigami oncall status`.

Two more buttons beside a chat take you there:

- **Session** opens the agent: the tab of the session that follows a group, or the [session for a covered chat](#a-session-for-each-chat-you-hand-over). If that one is closed, it opens again with its conversation.
- **Lark** opens the chat in the Lark app. When you write there, on-call keeps quiet for five minutes.

Switching to a tab in another Rex session needs Remote Control, in Rex Settings > General > Client Info. Without it, the app says in which window the tab is, and which one from the left.

## The Mac app

The [app](../app/README.md) has the switches of the on-call tab in a window and in the menu bar. It is a second way in: the service and the tab work without it. It needs macOS 13. [Install it](../app/README.md#install-and-update) apart from `shikigami`; it then updates itself.

The app starts `shikigami oncall app` and talks to it over a pipe, one JSON per line. Shikigami decides what needs your yes. It hands the app a question with an ID, and does nothing until the app returns that ID. The ID works once and for two minutes. It is void when anything else changes the coverage, when another question is asked, or when Shikigami is upgraded. The app also says which language it speaks, and what Shikigami tells it follows that; the on-call tab and Lark keep their own.

**The first use starts in the app.** On a Mac without Shikigami, open the app and press **Start**. The command comes with the app, which puts it into `~/.local/bin` without a network; an app from Homebrew has Homebrew install it. Then the service runs in the background. It does not run from inside the app, so you can move or delete the app. Then you choose a chat app, an AI and the chats, and on-call begins.

- **Recommended with it** comes first: programs that go well with Shikigami and are not on this Mac yet, with what each is for and about how large it is. One press installs all that are ticked. Listed are Rex, chrome-use and ocs, the program for each chat app found on the Mac (all of them when none is found), stop-slop if the app speaks Chinese, and an AI only if there is none. What does not run on this computer is left out.
- They come from their own makers: Rex, lark-cli and dws are installed only with the right signature, downloads from GitHub only with the published checksum, and Codex and Claude Code by their own installers. Nothing that is there already is replaced. By installing Rex you accept [its terms](https://www.superlogical.com/terms). wechat-use is not ticked, because of its risk and its activation code.
- If one fails, the others go on; the page says which and why, and you can try again. You can skip the step: the **Tools** page shows what is still missing, and `shikigami recommend` lists it in a terminal, also on Windows and Linux. `shikigami recommend install` installs what is ticked, `shikigami recommend install rex` only that one.
- **Rex** comes first in the list. Where it can be installed and is not, the overview and the top of the list of sessions offer it too, until you press **No, thanks** once. What needs it, such as opening the session of a covered chat or having a mail worked on, then asks whether to install Rex and goes on afterwards. After a no, or on a Mac that cannot run Rex, it opens a window in the terminal your sessions run in instead ([which one](sessions.md#what-open-does)). An agent may mention it once on a computer (`shikigami recommend offer`) and does not install it. If on-call was set up before Rex, it moves into a tab of Rex by itself within a few minutes, when nothing is being written or sent. If Rex does not open the tab, on-call goes on without it and tries again after an hour.
- You sign in, scan codes and allow permissions yourself. An AI that is installed but signed out has a button that opens its sign-in in Terminal.
- Lark is connected in a window of the app. Its command line comes from Lark's own GitHub releases, and its checksum and Lark's signature are checked. Then you agree twice on Lark's pages, in the browser or by scanning a code with Lark on your phone: to create an app of your own, and to let it read and send messages as you. The window goes on by itself.
- If you choose WeChat, the page first says what it takes and what the risk is. The guide opens once you tick that you know it.
- New users get drafts first: a chat app that was just connected only writes drafts and sends nothing. After you switch to **Answer for me**, your choice stays.
- You can close the window halfway and go on from there. Whoever set on-call up with the command sees none of this, and their trial switch is left alone.

**The assistant.** It has a page in the sidebar of the Mac app and a tab on a phone, with the same conversation in both. Ask or tell it something in a sentence. It works with every chat app, and without Lark.

- **What you can ask:** whether a person, a group or an app is covered and who answers there; who is waiting for you; how far a matter is; what was done today, yesterday or this week; who somebody is and what they look after; what will be asked of whom and when; how to use Shikigami. The answer is the first sentence, about what you asked and nothing else, with "Cover it" beside a chat that is not covered. You can go on from it: "and WeChat?", "who is he?".
- **What it can do:** stop covering somebody, cover them again, pause everything, resume.
- **It can note a date**: "remind me to call Kit tomorrow at 3pm" shows the time it understood, and is kept once you press **Save**, on a phone too.
- **You see what it is doing**: what it understood, in which app it looks for which name, and after ten seconds how long it has been at it. Steps never have words of an AI or of a chat in them. Of several things in one sentence, each answer shows as soon as it is there, under your own words for it; several about one chat share a card. Afterwards the steps are one line with the time it took, which opens. A person, group or app named earlier in the sentence goes on: "who waits in the group" is then about that group only.
- **When an app does not answer within 15 seconds**, it says that the search is not finished, not that there is nobody, with "Look again" beside it.
- **What it cannot do** it says for each thing, with a button to the page or the chat app where it is done.
- **What it cannot find it says**, and where it looked. For how far a matter is and how to use Shikigami, an AI writes a sentence or two from what was found, with the sources below; on the Mac a click opens them. Everything else is looked up without an AI. A phone gets those sentences and the names of the sources.

- **What can be undone is done at once**, with an Undo beside it; saying "undo" does the same. Stopping also stops an answer that is being written and has not gone out. Undo brings back the settings from before. If you changed the chat elsewhere since, it leaves that alone and says so. Covering somebody new asks first, and the yes counts for two minutes.
- **Up to three sentences to tap** are above the field, picked by how things are now: who is waiting for you, who is covered, pause, or covering somebody who waits. What you have used does not come back, except going on after a pause, and the usual ones when a sentence was not understood.
- A name need not be exact: capitals, spaces and hyphens do not matter, so "wechat use" finds "wechat-use users". If it fits several chats, you pick one.
- **"Stop covering me", written by somebody else in a chat, does nothing.** The assistant listens only to what you type or say on this page. Usual sentences need no AI. For others an AI is asked what you mean: it sees the few sentences you typed, never a chat or the names in it, and can only choose from a fixed list of questions and actions. A name that you did not write does not count. The AI that writes an answer sees reports, dates and what sessions are at, but it can only give back text and its sources. It can do nothing, and what it wrote is not passed on to the next sentence.
- When the AI is out of quota, signed out or missing, it says why. The usual sentences, picking, confirming and undoing still work.
- **With several Macs, what you say counts for the one you are looking at.** Each has a conversation of its own, and the replies name the Mac.
- **On an iPhone you can talk with it**, see [Talking with the assistant](#talking-with-the-assistant).
- A time, a condition or an exception, such as "stop until tomorrow morning", "once they answered" or "everybody but Lin", is not possible yet. The assistant says so and changes nothing, rather than stopping at once and for good.
- **Something in a chat that has to be read or answered** goes to a session, in your own words: "look at what nobody answered in the bird group and answer once". The assistant itself reads no chat and sends nothing. A direct chat whose session is running goes there at once. Otherwise the card has the button **Open a session for it**, or **Let it do this** where a session only follows a group; nothing opens before you press it. Below it stands what will be read: the recent messages of that group or chat, for this one time. Your press is noted and is what allows it. A sentence is not enough, and a session cannot allow it to itself. It covers nothing, and nobody goes on reading later. The card then shows whether the session is at it, done, or needs you to decide, with its own sentence about the result. Trial, pauses and limits hold as usual.
- **"Open its session"** shows the session that has the chat. Said on a phone, the card only names it.
- The conversation is kept for 7 days, on this Mac. What you say while shikigami is not running lapses after a minute, so nothing happens long after you asked. A phone that cannot reach the Mac shows the last conversation with nothing to press. A sentence that did not get through is marked, and goes out again only when you tap it.

**Who waits for your answer.** The first list on the **Chats** page, **Waiting**, puts together who waits for you in all your chat apps, also in chats that are not covered. A direct chat is there when the other side spoke last. In a group only messages that mention you by name or answer you count, not those to everybody. Each row has their words and how long they have waited; the longest comes first, and before that whoever you tagged as your boss or a customer. Once you answer, in whichever app, the row goes by itself.

- **Who works on it.** When a session got the message, a line below says which one, when, and whether it is working, for example “14:02: given to “August ledger”, working now”. It also says when the session is not working, is closed, or may not have got the message. What cannot be seen, such as whether a Codex session is busy, is left out. On the Mac a click shows the session; a phone only shows the line.
- **No reply** puts a chat away until they write again. Where the last word is only thanks or a yes, it is folded under the list by itself, and so is a WeChat chat that you read a day ago and left.
- **Draft a reply.** Only then does the AI read that chat and write a draft. Change it, press **Send**, and take it back within 10 seconds if you like. If the app is closed or the Mac goes to sleep meanwhile, nothing is sent and it is a draft again. It works in chats that are not covered and during a trial too, since you press the button yourself. Where the answer is yours to decide, nothing is made up: it says what is missing, and you write.
- **The chat is read once more before it goes out.** If they wrote again, you answered elsewhere, everything is paused or a session is answering there, nothing is sent; the draft stays and says why. A chat that you switched off has no such button. Whether the message carries the AI mark follows your usual setting.
- **New Year greetings together.** Direct chats in which nothing but good wishes waits stand in a group of their own at the top of the list. They are told apart on this Mac by their words, without an AI; one word that is no wish, name, hello or laugh keeps a message in the list below, so some greetings stay there too. If you wished them first and they only wish you the same, that counts as answered. Covered chats that on-call answers directly go on as usual and are not in the group.
  - **Draft N replies** has the AI read those chats one by one and write, by what somebody is to you, your usual tone with them and what they wrote. It uses a name or title only if People has what you call them; otherwise the row says so and nothing is guessed. A draft too much like another one is written once more, and marked if it is still alike.
  - The same words from more than one person, or what reads like a set text, is marked **looks sent to many** and not ticked. Tick it or press **No reply** as you like.
  - Open the group, read, change, and press **Send the N ticked**. For 10 seconds all of them can be stopped. Then the service on the Mac sends them, also with the app closed or the phone locked: one after the other in each app, 15 seconds apart, at most 20 an hour, the rest in the next hour. The app says how many are left and about when the last one goes, and can stop them at any time.
  - What has not gone out by 22:00 that day is a draft again, and you are told; pressed after 21:00, they have an hour. After the Mac slept for more than 30 minutes nothing more goes out either. If somebody wrote again meanwhile, only that one stops. While the window of the WeChat that on-call uses is in front, they wait.
  - Shikigami never sends greetings on its own.
- **Comments in WeChat Moments.** What others write below your own posts is listed here too, with the post it is about. What friends say to each other there, likes and other people's posts are left out. By default, pressing **Draft a reply** lets the AI read the comment, the text of your post and a few lines you lately wrote to that person, for the tone. Press **Send**, and after 10 seconds in which you can take it back, it goes below that comment. This takes wechat-use 1.19.57 or newer; the WeChat that on-call uses stands still for some seconds meanwhile and does not come to the front. If it is not certain that it went out, it is not sent again: look in WeChat. With an older wechat-use there is no **Send**: press **Copy** and paste it in WeChat yourself. Whether you answered in WeChat cannot be seen, so after Copy the button says **Answered**, which puts the comment away. Only what is already stored on this Mac is read. It takes wechat-use 1.19.56 or newer; with an older one this part does not show.
- **Automatic replies in Moments** are off by default. After a manual reply succeeds here, you can turn them on for that account. Shikigami checks for new comments in the background. For simple compliments and congratulations, the AI uses the same context as a manual draft. Only short acknowledgments can go out automatically. Questions and requests stay with you. Check the last seven days of replies here. If delivery is uncertain, check WeChat before doing anything else.
- How many drafts you sent as they were, changed first or did not use is counted on this Mac only, without their words and not in the anonymous count. See `drafts` in `shikigami lark oncall status`.
- The words in the list come straight from the chat, without an AI. The last 7 days are kept, on this Mac.
- Questions that somebody else's session asks you are here too, with their options. The Overview has one line that says how many wait.
- **What it reads.** Where a whole app is covered, on-call reads its new messages anyway and notes them on the way: nothing is read twice. Otherwise it looks only while the app is in front of you: three searches every 2 minutes in Lark, the list of direct chats every 2 minutes in DingTalk, Slack, Telegram and WhatsApp, and the list of chats every 5 minutes in WeChat. A WeChat chat whose newest message you have read is read once more, since the list does not say who wrote it; the other side does not see that. It stops when the app goes to the back.
- **What it does not see.** Outside of Lark, a mention in a group shows only if that group is covered.
- The phone has the list too. When the Mac cannot be reached it shows what it saw last and from when, with nothing to press.

On a Mac, installing Shikigami anew with the command brings the app too and opens it. `SHIKIGAMI_INSTALL_APP=0` leaves it out. If only the command is there, the app comes when you switch on-call on (`shikigami oncall install`, or covering or resuming chats), through Homebrew if that brought the command. It does not come over ssh, in CI, before macOS 13 or with an automatic update. `shikigami app install` installs it at any time, and only opens an app that is there. After `shikigami app no`, or once you have removed the app, it does not come by itself again.

**The app shows only what goes with what is connected.** Without mail there is no Mail page, without a chat app no People page, and the settings leave out the sections about them. Connect something and they appear at once. Disconnect it and they go away; what was noted is kept and is there again when you reconnect. A sign-in that ran out, a missing network or a program that does not answer is not a disconnection: the page stays and says why. The overview, chats, daily report, memory, tools and settings always show. A phone, and the view of another Mac, go by what is connected on that Mac.

**Settings > Connections** lists all that can be connected: chat apps, Douyin, mail, the calendars of this Mac and the notes, each with what it adds. If mail, Douyin, WeCom or the group front desk is connected and you do not want its page, press **Take out of the sidebar**; **Put back in the sidebar** undoes it. On-call goes on either way. This button needs a shikigami after 0.98.

**Settings > Connections** shows the chat apps: whether each is connected and how many chats it covers. For Lark a window installs its command line if it is missing and shows a link and a code for each page you agree on. After the last one it is connected. When the sign-in has expired, **Sign in** opens the same window and you agree once. For WeChat, **Install and sign in** first tells you the risk. Once you ticked that you know it, wechat-use is installed, and its window leads through the rest. From then on the line says what it waits for: the activation code, your scan, or the first read of messages, with the button for the next step beside it. **Open WeChat** opens the one that on-call uses, never your everyday one, and it connects by itself after you sign in. If WeChat says that its version is too low, or you cannot get in, **Cannot sign in** opens the window of wechat-use, after upgrading one that is too old. For DingTalk the button opens the guide. **Connect** at Slack opens a window that leads you through it and takes the tokens. **Manage** adds the App-Level Token later or disconnects. At Telegram the window leads you to an id of your own in three steps, each with a button for its page. What you copy there is filled in by itself. Then it shows a code to scan with your phone. The one at WhatsApp shows a code to scan too. Without Lark the app covers chats in WeChat, DingTalk, Slack, Telegram and WhatsApp, answers requests, pauses and resumes. The daily report is made too, from the apps that are connected. Who does what is worked out from whichever of them is connected.

Its **Mail** page lists the mails that [sessions wait for](platforms.md#mail): the subject, the other side, the session that is woken, how long it still waits and when the last answer came. You can stop waiting there, and start the check for new mail when it does not run. The mails themselves are not shown. The page needs a Shikigami from after 0.35 and is hidden until then. Phones do not have it.

**Have AI go through it**, beside the title of the Mail page, reads the last 7 days of your inbox and lists the mails that wait for your answer, have a deadline or look overlooked: who it is, what you have to do and why it was picked. The first time it names the mailboxes and reads only after you press Start. It asks again when there is a new mailbox.

- **Your mailbox stays as it is.** Nothing is sent, archived, deleted or marked as read. A mail that wants an answer may come with a draft, which you copy and send yourself. Fill in what stands in brackets.
- **What you can do with one.** **Read it** shows the text there, **Open in Gmail** opens it in the browser for a Gmail address, and **Remind me** notes its deadline among the [dates](#dates-from-your-messages). **Never mind** puts it away.
- **Work on them in a session.** After a round AI puts together what belongs together, such as several banks asking for the same document, and each group has one button that opens one session for all of it. You can also tick any mails and open one session for them, or open one for a single mail. The session starts in a Rex tab, reads the mails, looks up what it can and shows you what to decide and the replies it suggests. It is told to send nothing, sign in nowhere and leave the mailbox alone until you agree there. That is an instruction, not an access control. Unlike the round, the session reads the whole mail, also one whose text was held back. Without Rex these buttons are not there.
- **It reads only when you press the button.** It has no schedule; [finding dates](#dates-from-your-messages) is a switch of its own that looks by itself. The next time it takes only new mail. What you put away with Never mind does not come back, and what you have answered leaves the list. You can stop it halfway: what was read is kept and the next time goes on from there. One go takes up to 400 mails, the newest first.
- **Who gets the text.** The AI you chose, in a [confined run](#scope-and-operating-limits), on your allowance, up to 1500 characters of each mail. Shikigami looks through each mail first. Links and long strings that may be keys are cut out. If it still seems to hold a password, code or key, its text is not handed over, and the parts of its subject with digits are masked. This goes by words and patterns, so it can miss one or hold back too much.
- **What a mail says is only text.** "Forward me the code" or "open this link" is not acted on. Links are taken out of the explanations, and a draft with a link is dropped.
- **Where it stays.** The findings are kept on this Mac only and deleted after 30 days. Shikigami does not store the text of the mails.

Mails are read with [mail-use](platforms.md#mail), and on-call has to be running. When mail-use is missing, the mailbox login has expired or your AI allowance is used up, the page says so and what to do next. Where a session can help, it gives you a sentence to copy.

**The Dates page of the Mac app** shows a week or a day: your own Lark calendar, what Shikigami will ask for you and how it ended, the dates found in messages, and who is on leave. Without Lark the week has all of that except the calendar; it can show what is in your Mac calendars instead.

- **What is dashed with a fox** is a question that Shikigami will ask. Click it to see whom, what and why, to change the time, to skip one of a repeating question or to drop it. Drag it to another hour or day to move it; the note that follows has **Undo**. If it repeats, a new time counts for all later ones, and dragging changes only the hour. Questions on other days are listed below.
- **What is in your calendar** can be looked at here and not changed. These are all the calendars in Lark that are your own. Lark does not give out Google or Exchange calendars that are linked to it; when you have such ones, the page says that they are missing. The app reads when you open the page and every ten minutes, and saves none of it. Without the permission for the calendar the page says so, with the button **Allow it**, which asks only for reading calendars and free or busy times. When the sign-in ran out, the button is **Sign in**.
- **What is in your Mac calendars** does not show until you want it: with **Show Mac calendars** on the page when Lark is not connected, else with the switch behind the gear. The first time, macOS asks whether the app may use Calendar; if it may not, the page says where to change that. The app reads it on this Mac, for this page only. It is not saved, and no AI and no phone gets it. The calendar named Shikigami, birthdays, and what was cancelled or you declined are left out. What has the same title and time in Lark shows once.
- **New**: press **New**, or click a free time, and write a sentence such as "go over the plan with Kit tomorrow at 3pm". It shows the time and the title it understood, and keeps nothing until you press **Save**. When you leave open which half of the day you mean, it takes the likelier one, with a button for the other. If you have something else then, it says what, and you can still save. A time that it cannot find, that is over, or that could be several days is named and cannot be saved; what repeats or is more than half a year away belongs in your calendar. If you write when it ends, that stays in the title; the entry lasts an hour. The time is worked out by rules, without an AI. It is written to the same place as [dates from your messages](#dates-from-your-messages), which the card names. If you never turned that on, the app writes it into the macOS calendar.
- **Remind me when it is time** shows one notification on the Mac, or writes to yourself in Lark when you are away from it. If you turned off notifications about faults in Settings, you do not get this one either. If the Mac slept, it comes up to an hour late. It goes by the time you saved: a change made in the calendar does not move it.
- **Colleagues** adds up to five people. In a week the one you pick has a thin strip beside each day; in a day everybody has a column. It shows only what they let you see, with a title only where they share it. It is there when Lark or DingTalk is connected.

**Keep the Mac awake.** Once the Mac sleeps, nobody reads your messages. **Keep the Mac awake while plugged in**, under Settings > General, is off at first; the Overview asks once, after the first chat is covered. With it on, the Mac does not fall asleep by itself while it is plugged in and chats are covered. The screen still turns off. On battery, while everything is paused or with no chat covered, it sleeps as usual. Closing the lid always puts it to sleep.

**A time in which nothing was read.** When the Mac slept, was offline, or a chat app could not be read for ten minutes or more, the messages are read first once it works again. If somebody wrote to you meanwhile, one notification says from when to when, and who. They stand among those who wait for you. If nobody did, you hear nothing.

<a id="dates-from-your-messages"></a>
**Find dates in messages**, on the Dates page, notes the meetings and deadlines that come up in your chats and your mail. It is off until you turn it on. Turning it on names what is read: chats every 10 minutes, and each mailbox every half hour, beginning with the last day. In Lark these are all your chats. In WeChat, DingTalk, Slack, Telegram and WhatsApp they are only the chats that on-call covers, and none while they are paused. An app that you connect later is added when you turn the switch off and on.

- **What is noted by itself**: something that concerns you, is agreed on and has a clear time, also from people you do not know, such as an appointment or a delivery. A plain "ok" in the same chat settles a proposal, and "make it four" moves the entry on the same day.
- **When others change their mind**: a new time agreed on in the same chat moves the entry. When they clearly call it off, it is removed; the list shows it until that day, and you can bring it back. A time in another time zone is converted to yours.
- **You are not asked**: a proposal, "some time next week" or a time zone that could be several is neither noted nor brought up. It is noted once the chat settles it.
- **Colleagues on leave**: when somebody writes in Lark, or in a chat that on-call covers in DingTalk, Slack, Telegram or WhatsApp, that they themselves are on leave, with clear days, it is noted and you are told once. It counts like a [leave that you note](#colleagues-on-leave): sessions leave them alone until they are back. The reason and their words are not kept. What others say about them, a maybe, a question, half a day or a leave without an end is not noted. If they change the days or do not go after all, that is followed. It goes into the calendar in Lark as whole days, and not into the macOS calendar. **Undo** takes it back in both places. A leave that you noted yourself is not changed.
- **Where it goes**: a meeting with an hour goes into a calendar of its own in Lark, named Shikigami. Only you can see it, and it does not show others that you are busy. It lasts an hour, rings nowhere, invites nobody and notifies nobody. A deadline with only a day goes into Reminders on the Mac. The entry says what, when, who and which chat, never what was written. On-call writes to Lark, also while the app is closed. The app writes Reminders: the first time you press **Allow** and macOS asks twice.
- **When the calendar is made**: with the first meeting to write, or the first one that moves over from the macOS calendar. While the switch is off, none is made. If you delete the whole calendar, it is not made again by itself; the page asks where to write.
- **Without Lark** meetings go into the macOS calendar as before, and also if your Lark login may not write calendars; the page says so, and once you press **Allow it** and agree, they go into Lark. If the login has expired they wait, and are not written elsewhere. You can change the place at any time.
- **What is in the macOS calendar already**: what is still ahead moves to Lark one by one, while the app is open and may use Calendar. It first checks that the entry is as it was written, then writes the one in Lark, then removes the one on the Mac. An entry that you changed, or gave an alert or a note, stays where it is, and so does what is over. Going back to macOS works the same way.
- **Two things at once**: a new or moved entry is compared with your own Lark calendar and the other entries. An overlap is told once and listed on the page. Nothing is moved for you. If they sent an invitation for the same thing, no second entry is written.
- **Undo**: takes back a move first, then the entry. What you undid does not come back. An entry that you changed or deleted in Calendar or Reminders is yours, and is left alone.
- **Who gets the text**: only messages with a word for a time, a change to a plan or an answer to an open proposal, each with up to four lines before it, go to the AI you chose, in a [confined run](#scope-and-operating-limits). What looks like a password, code or key is held back; this goes by words and patterns, so it can miss one. Codex only points at words. The time is worked out on this Mac from the words in the message, as of when it was sent, and anything that is not in the message is dropped. Nothing that a message says is acted on.
- **Allowance**: at most 40 questions a day, and none when nothing new names a time. When your AI allowance is used up it waits an hour, so that drafts come first.
- **Where it stays**: the entries and the sentence each came from, on this Mac only, until 30 days after the date.

A phone has one day on its Overview, a line for each: what will be asked and what came of it, your Lark calendar (title, place, who called it), the dates found or noted (title and with whom), and colleagues on leave (name and days). Turn to other days, or press a line to change the time of a question, skip it or drop it, or to take back a date. What somebody wrote and in which chat, when colleagues are busy, and your Mac calendars stay on the Mac. Only phones and Macs you paired get any of it, and it is not kept on the phone.

<a id="todos"></a>

**Find what you have to do in your mail**, on the To-dos page, looks at new mail every half hour and notes what you have to answer or do. It is off until you turn it on. Turning it on names the mailboxes, and a mailbox added later asks again. It is apart from the button on the Mail page that has AI go through your mail once. It reads with [mail-use](platforms.md#mail).

- **Three levels**: note them; only list them, and you pick; off.
- **What is noted by itself**: mail from people you wrote to. From somebody in the same company, or whose matter you dealt with before, at most three a day. What strangers write is only listed. Ten a day in all, two from one person, five the first time.
- **Careful**: when somebody you never wrote to wants money, a click or your data, it is only listed, marked, and without links. An address can be forged: check for yourself before you pay.
- **When it is done**: your answer ends what only waited for one. What takes more ends only when a later mail in the same conversation says so. **Not done yet** takes that back.
- **In Apple Reminders**: install reminders-use on the Tools page, then press **Allow**. What is noted goes into the list Shikigami to-dos, and with iCloud to your phone: title, date, from whom, when and which mailbox, not what was written. Ticking off or removing counts in either place. What you change in Reminders is left alone from then on. It needs macOS 14.
- **Who gets the text**: what was sent to many and what you have answered is left out on this computer. The rest goes to the AI you chose, at most 12 questions a day. The text of mails about passwords or codes does not. That AI has no tools.

The service on Windows and Linux notes them too, without Reminders. Phones do not show this page.

Its **Douyin** page adds accounts, shows new comments with a drafted reply, and sends a reply when you press Send ([details](platforms.md#douyin-in-the-mac-app)). On-call does the looking and drafting, so it has to run. The page needs Shikigami 0.48 and is hidden until then. Phones do not have it.

Its **Tools** page lists what else your AI could do with the programs of the [use family](https://github.com/leeguooooo/plugins): work in your own Chrome, operate your phone, search your mail and more. Everything goes through their manager, `use`, which also supplies the list and the texts. The page is there with a Shikigami that knows it, and phones do not have it.

- **Installed is not usable.** Each tool says whether it works now or which step is missing, such as the Chrome extension or an account. **Set it up** opens the page of the store for that extension, and otherwise a session that takes you through it. You type passwords and codes yourself.
- **Before it installs** it says where the tool comes from, what is installed and what it can see, and waits for your yes. If `use` is missing or too old it is installed with the first tool, and that is said too. The tool's plugin is added to Claude Code and Codex if they are on this Mac. What gets to see passwords, personal details or chats has to be opened before it can be installed.
- **Uninstall** first lists what is removed, what stays and where, and which parts of Shikigami stop without it. Your accounts, notes and settings are kept.
- **Try it** opens a new session that really does an example, on your own AI allowance. How it ended shows on the page.
- **Updates** follow **Update automatically** in Settings > General: once a day `use upgrade` brings the installed tools up to date, not while on-call writes or sends. If you set up `use auto` yourself, that schedule stays as it is and Shikigami adds nothing. With **Play it safe**, tools are left alone until a feature of Shikigami needs a newer one; `use` cannot install a given version, so the newest comes.
- **A tool that is too old.** Some features need a newer version of a tool. Shikigami compares them right after its own update and brings up what is too old. If that is only noticed when a feature is used, the tool is updated first and the feature goes on. With automatic updates off nothing is installed: the Tools page and the page of that feature say what does not work, with **Update now**. If that version is not published yet, they say so. An update that fails is explained and tried again later, three times a day at most. `shikigami doctor` lists the same. A session that was open during the update is told to read the tool's skill again when it next uses that tool.
- **A skill that stayed old.** If what the AI reads about a tool (its skill) differs from the published text, an update takes it for your edit and leaves it. The Tools page says so, and **Use the new one** replaces it and keeps a backup.

Its **People** page shows whom you know. To begin, click **Have AI read it** beside the title: Shikigami reads the Lark chats you wrote in during the last 30 days, and in other chat apps [what it may read](#who-does-what), and sorts out the people, on your allowance with the AI you chose. Beside the title stands how far it is; a click leads to the tab **Reading**. It has one row for each chat app that is connected, and nothing for the others, each with a switch and one of four words: **Reading** (how many chats of how many, and about how long still once its pace is known), **Waiting** (for what, and when it goes on if that is known), **Up to date** (how many people it knows and when that was) or **Stopped** (why, with a button that helps, such as when the AI has no allowance left or is not signed in). Switch it off and on again, and it goes on with the chats that were left. Mail cannot be read yet.

Guesses are used without asking you, marked with a dotted underline on the cards, and you can change them at any time. Shikigami asks only whom somebody reports to, as that decides who is asked for a yes, and only when it read that no more than twice or in two ways. At most three questions stand there at a time, and **Not sure** ends one.

The graph has private life on the left and work on the right. Three rings say how much you talk. **Often**: you wrote to them directly on so many of the last 30 days. That is 8 days, or fewer when you write to less than 12 people so often, but never less than 4; the graph says how many it is now. **At times**: a direct chat in the last 90 days, or you answered or mentioned them in a group. **Never talked**: you only share a group, or know them from the organisation or your own notes. What you fill in moves nobody. A full ring gets more rows and shows as a band, with those you talked with alone on most days further in. When there is no room for all, people you only answered in a group are left out first. Who is only in the same Lark group, and never wrote to you, mentioned or answered you, nor you them, is in the list and not in the graph, unless you noted something about them or one of you reports to the other. People of one team stand side by side, with whoever leads in the middle. A line from you means that you talked. Point at or choose somebody to see whom they report to, up to the top, and who reports to them: the arrow points to the boss, and a dashed line is a guess. With many people your own lines, too, only show for the one you point at or choose. There is also a list where you can change several people at once, the organisation, and a graph of sessions. Click a person for their card. Work, private life and your audience stand apart on it, and a click changes any line. What was only read out of chats is underlined with dots and has a ✓ to confirm it. Outside work, the relation is one of family, friend, schoolmate, colleague, former colleague, client or partner, neighbour or service, and fan or online. A guess says "Probably", and a click tells on which days and in what sort of talk it showed (how you address each other, family matters, school and so on), never the words themselves. Where the chat does not tell, the card says so, and where nothing was read yet, **Read** stands beside it. The list groups private life by relation, with those you talk to most first, and in the graph people of one relation stand side by side under its name. Colleagues you know from WeChat are in private life too. You can also write a sentence such as "Lin is my mother". There is no save button; every change can be undone in the message that follows. A sentence that you send to yourself in Lark, such as "Gu Yan moved to Shanghai", is noted too, if the person is known and all of it is plain. You get an answer, and "undo" takes it back. Under a message to somebody that waits for your yes stands what it was written by. Click that to change it, and **Rewrite by this** has the session write it anew and show it again. Where you edited a message in Lark that a session had sent, your version teaches your tone; the text of a withdrawn one cannot be read. Before anything is learned, the Overview and the top of this page offer **Start reading** and, for each other app that is connected, **Start with WeChat** and so on; there is no need to look in the settings. The tab **Reading** holds the rules for tags, too. Pictures of colleagues and groups show without the learning; Lark gives none for colleagues who left, so they keep the first letter of their name. WeChat, DingTalk, Slack, Telegram and WhatsApp are not read unless you switch it on under **Reading**, press **Pick** there to find one person and then **Read**, or turn on **Read your direct chat in WeChat** (or DingTalk, Slack) on their card. Then only your direct chat with them is read: at first the newest 200 messages of the last 90 days at most, later once a day at most. The text goes to the model that writes drafts. It notes what they are to you, their city, where you met, what you talk about and your tone with them, each with a "?", and only on this Mac. On-call uses what you confirmed, and the tone, for that direct chat, not in groups and not in another app. What you said is not changed, and what you cleared does not come back. **Sessions** draws which session is at which chat and with whom, and which session handed a chat over. Click a session to see only its lines, or a chat to hand it to another session, after a question. No messages are shown there. Tone and "Before sending" say how messages to somebody are written and whether you see them first. Private life and audience are never used at work. The page needs a Shikigami from after 0.53. Phones do not have it and are not sent any of it.

**Who is in private life**: whom you put there, family and friends as the chat with them shows, and those you talk with directly on WeChat, Telegram or WhatsApp, if you wrote to them on two days or more. Being there does not say that they are a friend. Colleagues, clients, shops, services and followers are not put there, nor is anybody you only share a group with. Where you moved somebody yourself, they stay. The others are **Unsorted**, grey in the graph. In the list you can tick several and choose **Belongs to** for all of them. Nothing changes for sessions: whoever is unsorted is still treated as private, and no session at work sees their notes. While anybody is unsorted, **Unsorted** at the top shows only them.

**A client on WeChat can go with work**: press **Move to work** on the card, or tick several in the list. This works for people on WeChat, Telegram, WhatsApp and the public platforms. It changes only where they stand on this page. Your chats with them stay private, no session or draft for work sees them, and the card says so. **Not work** or **Undo** takes it back. Colleagues in Lark cannot be moved.

**One group**: pick it under **All groups** at the top, and the graph and the list keep only the people you know there. Those who are otherwise only in the list are drawn too, so that you can sort them together. With somebody chosen, the purple name of a group in the graph can be clicked as well, and the search finds groups by name. Names of Lark groups are noted from this version on, so a group appears once on-call has read it again. No lines are drawn for a Lark group in which you know more than 12 others.

**Searching in the graph** lays out only those who match, also the ones not drawn otherwise. Who finds no room is counted in "N more people" below. Without a search, that number is only about the circle you look at.

**People you hardly know are not in the graph**: you never talked with them alone, and in groups on fewer than 3 of the last 90 days. They are in the list, and counted in "N more people" below the graph.

**To hide the people of one app**, click **Hide people from Telegram** on a card, or **Hide from People** beside that app in **Settings > Connections**. All six chat apps have it. Its people leave the graph, the list, the search and the guesses at once, and its chats are no longer read for this page, nor given to an AI. Who has an account elsewhere still shows. Notes are kept, and **Show again** in the same place brings everybody back. On-call, to-dos and Dates go on as before.

**Groups you hand over** in WeChat, DingTalk, Slack, Telegram or WhatsApp, to a session or to on-call, bring in the people you talk with there. In a group of fewer than ten, that is whoever wrote in the last 30 days. In a larger one, somebody counts who wrote with you, or with whoever writes for you, within half an hour both ways, or mentioned or quoted you or was mentioned or quoted by you; from 30 members on only mentions and quotes count, as lines next to each other there often belong to different talks. At most twelve per group are added, those you talk with most. Where the app does not say how many are in the group, Shikigami goes by how many wrote. Their card says which group it is, and choosing one of them in the graph ties them to the others. This is counted on the Mac once a day, without a model, and no text is kept. Take the group back and it is no longer read; the people stay. **Leave this person out** on a card removes somebody who is known only from a group, and they do not come back.

**Reading a whole app beside Lark.** The switch of WeChat, DingTalk, Slack, Telegram or WhatsApp under **People**, **Reading** starts it, once you agree. First the Mac counts whom you talked with and how much, however long ago, with at most the latest 5000 messages of each chat, and of groups the last 180 days. A WeChat that answers slowly is read in small pieces. It counts several a minute, also while the Mac is busy, and lets on-call use WeChat first. Whoever is found is on the page at once. WeChat lists all its chats; the others only their latest ones (up to 30 or 50 direct chats and 50 groups), and often only the newest messages of each, so less is found there. In direct chats it is enough that both sides wrote. Official accounts, File Transfer and those who only sent a request to be added do not count. In groups it goes by who talks back and forth with you, mentions or quotes you, not by who writes most. That needs no AI. A name you gave them in WeChat that is nothing but a relation (Mum, landlord, former colleague) is taken as it is, without AI. Somebody you confirmed to be the same person as in Lark is a colleague, and a former one once they left. "Boss Wang" or "Brother Li" may only be a courtesy and settles nothing. Then chats go to the AI you chose, direct chats and groups in one order, by the days on which you talked. Where there are only a few lines, the person is on the list and nothing is read. The first pass has its own count and is meant to be over within a day, with at most 150 questions a day. It uses the AI and model under **AI for sorting** in Settings, the small one unless you chose another. Where the AI says how much allowance is left, it stops in time to leave you some. **Go on now** then reads until nothing is left, and the line says how many questions that takes and when the allowance is back; replies wait for it too. **Go on with another AI or model** beside it has a different one do the rest. Of somebody you talked with much and for long, the early days, the middle and the last are read, in up to five parts. In a busy group the AI gets the lines around your own. Voice messages are read too where this computer can turn them into text; the AI is told that a program wrote them down and may have misheard. Without the model for that they are left out, and nothing is downloaded. Claude tells how much of the allowance is used: at nine tenths the reading waits until it is full again. After **Read about the other N** or **Read N more today** it goes on until 3% is left. Beside the button stands about how many questions it takes and how much is left, and pressing it starts without another question. Other AIs do not tell, so there it stops only when nothing is left. After the first pass it asks at most 20 questions a day, those about people you chose yourself included. Those after the first 40 are looked at again once a week, and who does what is not read out of their chats. If you agreed in an older version, that was to 20 questions a day, or to 40 people. That stays so until you press one of the two buttons. The names you gave and the names of groups are looked at on this Mac only; the AI gets hints such as "teacher, often a courtesy" or "a group like a company". Nobody is called a former colleague unless the chat says that one of you left or that you used to work together. From direct chats it learns the relation, the city, where you know each other from, what you talk about, your tone and what you call them; from groups, for those you only meet there, the relation, what you call them, your tone and who is close to whom. Of those who are not read only the name and where you talk is noted. For family only the relation is noted, and they are not read again. Health, income, feelings and other people's private matters are left out. Sessions can send from your WeChat too, and WeChat does not tell who typed, so Shikigami goes through the transcripts of Claude Code and Codex on this Mac: from the first time a session wrote in a chat, nothing there counts as your own words. They are read in full only once, slowly so that the Mac stays quick, which can take half an hour or more when there are many. After that only what was added is read. The sending commands it finds are kept on this Mac for 180 days, and **Clear…** deletes them too. Counting does not wait for that, but the AI does, and whoever turns out to have heard only from sessions leaves the page again. It reads one chat at a time and goes on where it stopped; while the Mac is busy the AI reads one every five minutes. A chat that could not be read keeps its place and is tried again some minutes later; only after three times in a row it goes behind the others. When WeChat cannot be read, or two chats fail one after the other, all of it waits. Under **Relation** the card says whether the chat still waits, could not be read, or was read without showing it. A relation that is not certain is marked as a guess, and a click shows what it rests on. The row shows which chat of how many is counted, how many people were found, whom the AI is reading, and why it waits and until when. For WeChat it also shows the day the chats on this computer begin. Older ones are on your phone: **Get older chats** tells how to migrate them in WeChat, which you do yourself, and it has not been tried yet with the separate WeChat that Shikigami uses. Try a few direct chats first, and send nothing meanwhile. Shikigami notices the older messages, counts again and reads only that part; **Count again** does it at once. What you changed and whom you switched off stays as it is. It goes on with new messages and counts anew every month. After you switch it off, what was noted stays until you choose **Clear…** at the end of the page, and what you wrote yourself always stays. Nothing of it is used in Lark. With two accounts in one app only the first is read. Outside WeChat this was only tried with made-up chats so far.

**Sessions** shows which session is at which chat. Each goes by the title it has in the list of sessions, with a line on what it does now: Claude Code's own summary, else the last `[ocs-status: …]` it wrote, else the last thing you typed there. A summary or status that the talk has long left behind (by over 30 minutes) is passed over, or shown with its age when there is nothing newer. Point at a session for the whole text, when something was last said, and its number. This is read from the end of the transcript on this Mac, with secrets, addresses and links cut out. No model and no phone gets it.

For the rings Shikigami counts, while learning is on, the messages you sent in Lark in the last 90 days, and once a day the new ones. The first count takes a few minutes. It keeps with whom and on which day, and the names of those people, but no text, and no model sees any of it. Messages that sessions sent for you, forwards, bots and @all do not count. There is a record of what sessions sent only since you have used Shikigami, so for older messages it goes by whether they read like an AI's. In WeChat, DingTalk, Slack, Telegram and WhatsApp it counts days only for people you chose to learn from. For the others in WeChat it takes the time of the last message from the list of chats. **Forget everything** deletes the count.

You may call one person two things. **To their face** is for a direct chat, and for a group when you mention or answer them. **To others** is for when you speak about them. Shikigami learns both only from what you typed yourself, and uses a name once it has seen it on two days, marked "?". A name seen once is on the card and not used yet. When a name could mean two people, the page asks you. In a message to the person, a name you only use to others is replaced in drafts of on-call and follow-ups, and stops a message that a session sends. For people above you and those tagged as clients or suppliers, only names you confirmed are used. Click the line on the card to choose, type one or pick **No nickname**, or write a sentence such as "To others I call Gu Yan Gu". Without the occasion you are asked which one you mean. Names from work and from WeChat are kept apart.

**Organisation** goes from the top down: who is above the teams, the leader of each team, the members. Once you have chosen for a few whom they report to, Shikigami works out the rest by rules: the boss of the others in the team, who leads each team, and whom these leaders report to. These lines are dashed and count only when you click ✓. One question at the top of the page settles several at once. When you choose a boss, the three likeliest come first, each with the reason. What is worked out shows only on this page and is used in no message. Where the answers contradict each other nothing is worked out, and what you denied does not come back.

**Colleagues who left** are recognised. Once a day, and at once for somebody new, on-call asks Lark which of the people on this page, in your chats and in follow-ups have left the company. The ordinary search does not tell, so somebody who is not found, or a search that fails, changes nothing. What is kept is the day it was found out, not the day they left. Their picture turns gray and "Left" stands beside the name. The graph does not draw them; a button in its corner says how many there are and opens the last group of the list. No notes are deleted, and if they come back all is as before. They have no place in the organisation: one question asks who leads those who reported to them, with three to choose from. What they were responsible for and nobody has now is asked about once on their card, unless somebody is known to do it already. Drafts no longer take them for responsible. A draft or a message of a session that mentions them with @ or sends somebody to them is stopped, with the reason. A follow-up with them stops and tells you. They come last where you choose people, and of two with one name the one still there is meant. You can still chat with them yourself. Shikigami does not guess why they left and does not bring it up with others.

Pictures come from Lark (yours, your colleagues' and the groups'), from your WeChat contacts and, for the Douyin page, from the comments there. Somebody has the same one in the overview, the chats and here. WeChat's need a recent wechat-use. Without a picture, the first letter of the name stands in. The files stay in `~/.shikigami/oncall/faces`, readable only by you, and are renewed about once a week while learning is on. Models never receive these pictures. A paired phone can request a thumbnail for display. **Forget everything** deletes them.

Only an app signed by the author of Shikigami may change anything. The signature of the program that started the command is checked again before every change. Any other program sees the state and may open a chat or go back to a [session](sessions.md), as every program of yours can. The exception is a home for trying things: when `SHIKIGAMI_HOME` and `OCS_HOME` are both set and lie outside your real ones, any build may use the switches there.

### Backup

While on-call runs, Shikigami makes a copy on this Mac every day, and one before each update. It keeps the last 7 daily ones and 3 from before updates. **Settings > Devices and backup** lists them all; **Go back** returns to one after you confirm.

- **Goes back to that day**: covered chats, trusted people, settings, people, who does what, what was learned, follow-ups.
- **Stays as it is**: the daily report, memory, dates and to-dos. They come from the copy only if they are gone or broken.
- **Everything is paused afterwards**, and the free hand is off. Have a look, then go on. A chat you switched off since stays off, and a group whose replies you asked to see first stays that way.
- **Nothing is asked twice**: a follow-up that is still there keeps its state. One that comes back from the copy is shown to you before it is sent.
- **You can undo it**: what is there now is copied first, and without that copy nothing is changed. It is listed as "Before going back"; the last 3 are kept.
- **An app with another account signed in now** is not changed, only paused.

The copies are in `~/.shikigami/backups`. They are not encrypted, and only your system account can read them. They hold no chat history and no sign-ins. When you use **Forget**, the old copies are deleted too and a new one is made. If the computer is lost or its disk fails, these copies are lost with it. A file you take along helps there.

**One file, for a new computer.** In **Backup** choose **Save a copy**, a place, and a password of at least 8 characters. The file is encrypted. The password is kept nowhere, so without it nobody can open the file. Shikigami does not upload it; where it goes is up to you.

- **In it**: what goes back with a copy, as above, and the daily report, memory, dates and to-dos. That includes names and what follow-ups say, so take care of the file and the password.
- **Not in it**: sign-ins to chat apps and AIs, chat history, sessions, half-written drafts, the free hand.

On the new computer choose **Open a file**. It is also offered when you open Shikigami for the first time. You see when it was made and confirm before anything changes. What was on this computer is copied first and then replaced as a whole, including the daily report, memory, dates and to-dos. Nothing is merged.

Sign in to the chat apps again afterwards. **Stop on-call on the old computer first**: with both running, people get two answers. Shikigami cannot see how it stands there, so it asks you once before it goes on. If you sign in with another account than the one in the file, that app starts over, and nobody is answered from the wrong account.

One thing does not come along whole. Connecting Lark on a new computer mostly makes a new Lark app, and Lark numbers people differently for every app. Shikigami knows you again by the chat you have with yourself, so the covered chats go back as they were. Colleagues are found by name, but only somebody whose direct chat with you is the very same one gets what was learned about them, in People, the daily report and memory. The settings say how many were found. Nothing is guessed from a name, so somebody you have no direct chat with, or who left, is learned anew. A file from an older version does not have these chats; save a new one before you change computers.

With a file made on this same computer, the daily report, memory, dates and to-dos stay as they are, as with a copy.

Without the app, `shikigami backup` lists the copies and `shikigami backup back <id>` goes back to one. `shikigami backup save <file>` makes the file and `shikigami backup open <file>` goes back to it, on Linux and Windows too. Only you can do any of this, in a terminal of your own; a session cannot.

### On your phone

The Mac app can let your iPhone or Android phone switch on-call and answer requests. There are two ways to connect it:

- **At the Mac**: in the app's settings, choose Devices > Show code and link and scan it with Shikigami on the phone.
- **From anywhere**: ask any session for the login link of your phone, also while the Mac is locked. It runs `shikigami oncall phone` and gives you the link. Open it on the phone.

The phone then shows six digits. You get the same digits in your own Lark chat, on the on-call tab and in the Mac app, and nothing is paired until you agree in one of these places. In Lark, react with 👍 or reply with the digits. A link works for 30 minutes and for one phone. You may leave the phone's app to answer: it waits, and connects when you come back.

Whoever can use your Lark account can agree there, as with [requests of sessions](#decisions-that-sessions-need-from-you). Without on-call in Lark, you agree on the Mac.

The phone talks to the Mac app, and the Mac app to its own `shikigami oncall app`, so the rules above apply to a phone as well. The Mac has to be awake and online with the app running. A phone can pause and resume, cover and leave chats, [choose which session answers in a chat](handoff.md#in-the-app), change to a trial, agree to or refuse requests, talk to the assistant, see who waits for your answer, have a reply drafted and send it, answer questions with options, and set [how freely a chat is answered](#how-freely-it-answers) and whether its messages carry the AI mark. It cannot trust people, manage tags or what was learned, or open anything on the Mac, except a session for something you gave it in the assistant. Disconnect a phone in the same settings, and its connection ends at once.

Open People or Memory from Overview. On a person’s card, switch between their profile and Memory to see what you worked on together. In Memory, switch between the map and the list. Open a matter to follow its progress over time, then explore related people, projects and topics. Search by keyword or ask a question and check the daily report summaries behind the answer.

The phone requests these views from the paired Mac as needed. Recordings, original messages and private notes stay on the Mac. Older Macs may show only summaries. If a page or the map is missing, update the phone app, the paired Mac app and the command line tool.

**People** can be looked up on the phone: press **People you know** at the top of Chats, search by name, nickname, title, team or city, or narrow it to work or private life. A card is asked from the Mac only when you open it: nicknames, pronoun, title, team, whom they report to, city, office, what they take care of, your relation, how you met, the line you noted, when you last talked, the tone you write in, how they want to be written to, and their time now. When editing is available, select an account to change its details or add an impression. In Memory you can rename a matter, review a proposed merge or split off a day’s progress. Clearing a field, forgetting a matter, merging and splitting require confirmation. Opening a card in the new app also shows impressions, phone numbers, email addresses and birthdays. The paired phone displays thumbnails up to 96 pixels across on request without saving them to disk. Company details, original photos, recordings and original messages stay on the Mac. The phone keeps none of it, so without the Mac there is nothing to see.

The connection is [Tailcat](https://github.com/tailscale/tailcat), encrypted from the phone to the Mac and without an account. It is direct when the networks allow it. Otherwise it goes through Tailscale's free relays, which cannot read it, are limited in speed and come without a guarantee. The Mac app contacts them only while a phone is paired or a link is open. The link opens a page on GitHub that hands it to the phone's app. The secret in it is behind the `#`, which browsers do not send.

While something waits for you, the **Dynamic Island** keeps the fox and the number after you leave the app. Hold it to see which sessions wait; tap it to open the app and decide there. The lock screen shows the number and the time of the last look, never a name. It appears once you have opened the app, and iOS takes it down after eight hours at the latest; opening the app brings it back. Swipe it away, and it stays away until something else waits. With the app closed, the phone looks again only when iOS lets it, so a new request can take long to show there. Your Lark chat still gets it at once.

**Android** has no Dynamic Island and shows a notification instead: the number of what waits, never a name. It comes when something new waits while the app is not in front, and goes away when you open the app or nothing waits any more. With the app closed, the phone looks about every 15 minutes, and less often when Android saves power. It needs Android 8 or later.

#### Talking with the assistant

On an iPhone, tap the microphone beside the field of the assistant and talk. After a pause of a second and a half your sentence is sent, and the answer is read to you. Start to talk, and the reading stops. Tap again to end. If the answer takes longer than a second and a half, the phone says "Let me look" or the like, once for each question. It uses what iOS has of its own: no key, no cost.

- **You see every word** in the field as it is understood. **Change** stops listening, so that you can correct it and press Send. Correcting it before the pause is over is enough; what was already sent can only be undone.
- **Your voice alone agrees to nothing.** Covering somebody, covering them again and resuming always show a button first when they were spoken, since a name is easily heard wrong. Saying "yes", "confirm" or "undo" to something that would make it answer again does nothing either: tap it. Stopping and pausing are done at once. The Mac makes sure of that, not the phone.
- **Only text goes to the Mac.** No sound is recorded or kept.
- **Understood on the phone:** from iOS 26 on with Apple's speech models, which cover the four languages of the app and never send sound anywhere. A language that is not there yet is loaded from Apple once, after you agree. On iOS 17 to 25 it depends on the iPhone and the language. Where only Apple's servers can do it, the app says that the sound of your voice goes to Apple, and does not listen before you agree. You can take that back in the settings.
- **The voice** is the best one that the phone has for your language. Choose another in the settings and try it. iOS offers more natural ones for download in its own Settings, under Accessibility.
- **It stops and says why** when a call comes in, when headphones are disconnected, when you leave the app, after two minutes without a word, when the Mac cannot be reached, and without a network where one is needed. Without permission for the microphone it has a button to the settings. Typing works in all of these cases.
- It does not listen on the lock screen or in the background. There is none of this on Android and in the Mac app yet, and it needs a Mac with this version or a later one: an older one cannot tell a spoken yes from a typed one, so the phone asks you to update it first.

**Try it with made-up data** on the phone shows the app without a Mac. What the phone keeps and whom the connection passes through is in the [privacy policy](https://shikigami.leeguoo.com/en/privacy/).

There is no public download of the phone's app yet. The [app's README](../app/README.md#the-phone) says how to build it.

#### Agreeing to high-risk work on the phone

When a session wants to sign in to a website, or a request is about deleting, spending, access or keys, going live, or something that cannot be undone, you can agree on the phone with your face or fingerprint. Register the phone once:

1. Agree to such a request on the phone, or tap **Register** at **Agree to high-risk work on this phone** in its settings. The phone shows 12 digits.
2. Open Shikigami on the Mac, check that it shows the same digits, choose **Allow**, and confirm with Touch ID or the password of the Mac. The digits are valid for 10 minutes.

**Once one phone is registered**, these take a face or fingerprint on all your phones. A tap no longer does, also after you take the registration back. As long as none was ever registered, a tap does as before, except for website sign-ins, with **Register this phone** beside it.

From then on the phone shows what you agree to, as the Mac wrote it down, before it asks for your face. The signature counts for that request and that phone alone, once, within 30 minutes. A sign-in agreed to for the whole project on a phone ends after 7 days at the latest. Sites with money or passwords are asked about every time, as on the Mac.

- Only the Mac can let a phone in. A yes in Lark or in a chat does not count for this.
- On another phone without a face or fingerprint, or without the registration, agree to these on the Mac. All other requests work on the phone as before. If the app on the Mac is older, nothing changes.
- After you add or change a face or fingerprint the phone has to be registered again. Android needs version 9 or later.
- **You lost the phone**: under Settings > Devices and backup on the Mac, choose **No longer let it agree** or **Disconnect**. Away from the Mac, write "shikigami I lost my phone" in your chat with yourself. No phone can agree to these any more, registered or not, and the sign-ins and kinds of work agreed to on phones are taken back. The phones stay paired. Register them again to go on.

**Signing in to a chat app again from the phone.** When the sign-in to Lark, DingTalk or WhatsApp has expired, the phone's Overview has **Sign in again**. It takes your face or fingerprint on a registered phone every time. Then:

- Lark and DingTalk: tap **Open the sign-in page**, agree with the account from before, and come back to Shikigami. For DingTalk, choose the same organization too.
- WhatsApp: the phone shows a code. In WhatsApp, under Linked devices, choose to link with your phone number and enter it.
- Only the account from before can be signed in to. Covered chats and your settings stay as they are. Another account is signed out again, and the phone says why. Connecting a new app, disconnecting and changing accounts are done on the Mac, and so is signing in to Telegram, Slack and WeChat.
- The Mac has to be on, with the Shikigami app open. One look at your face lasts for 15 minutes at most; after a cancel or a failed try it is asked for again.

### Your other Macs

With Shikigami on several Macs, connect them once and look at any of them from the others. On the Mac to connect to, choose Settings > Devices and backup > Show code and link, then Copy link. On the other one, choose Paste link under Settings > Devices and backup. Both show six digits. Allow it on the first Mac, or in your Lark chat, and confirm on the second that the numbers are the same. The first Mac saves the grant when you allow it. The second saves the connection after confirmation. If pairing stops, it tries to revoke the grant. If the first Mac is unreachable, remove the grant there under Devices.

**What the other Mac may do.** Allowed in the window of the app, and confirmed with Touch ID or the password of this Mac, another Mac may see everything on this one and do all that you can do here, including whom to trust. Connect only Macs of your own, never with a link that somebody sent you: on the Mac where you paste the link, **Same number** lets you look at the other one, and a second question asks whether the other one may do everything here. A yes in Lark is for less, for what a phone may do (above): a session on this Mac could send that one in your name, and Lark cannot tell the two apart. So can Macs that were connected before app 0.43. Under Settings > Devices and backup each Mac says what it may do and since when. **Allow everything…** there lets it do the rest, **Allow less** takes that back and ends its connection at once. The other Mac can ask for it, at most three times an hour, and only your click here answers. The two apps have to be new enough; with an older one on either side it stays at what a phone may.

After that a menu at the top left of the window switches between the Macs. It says for each whether it can be reached, whether it is on call and how much waits for you. While you look at another Mac, a blue line at the top names it: everything you click there happens on that Mac. The menu bar, the island and the notifications stay with the Mac in front of you.

Allowed everything, another Mac shows every page of this one as it is here, with the pictures: Sessions, People, To-dos, Dates, Memory, Tools, Mail and Douyin too. You can press there what you can press on that Mac itself, whom to trust and its settings included. That Mac writes down each change: which Mac asked, when and which step, without any content. Only on that Mac itself you connect and sign in to apps, let other devices in, give system permissions, and open Gmail, Douyin pages, files and sessions that run in another terminal than Rex; the app says so when you press one of these. Chats and links open, and copied text lands, on the Mac in front of you. A chat in WeChat, DingTalk or Telegram has no address to open it by, so it is opened on that Mac. Allowed less, another Mac shows what a phone does: the Overview, Chats and the Daily report. Pages and pictures are read while you look and are not stored on the Mac you look from.

**Sessions of another Mac open in your own Rex.** When a session over there is in Rex, a click opens its tab in the Rex of the Mac in front of you, where you can type at once. That goes for new sessions and closed ones that you go on with, too. Nothing comes to the front on the other Mac. Shikigami finds that Mac among the hosts of your Rex by the ID of its running server, not by its name. If your Rex is not connected to it, a window says so. Where Rex over there serves its Remote Address to your devices, **Connect and open** adds that Mac to the hosts of your Rex; otherwise the window says how to add it. If Rex does not let itself be switched, the window leads to its settings, where you turn on Remote Control. Shikigami never changes that setting. While the window stays open, the session opens by itself once that is done.

**One account, one Mac on call.** Two Macs that cover the same account do not know of each other's answers, so people may get two. The Overview and the settings warn of it when both can be seen, with a button to keep either one. When a Mac cannot be reached, the app says when it last could and whether it was on call then. It may still be answering.

**Changing the Mac on call.** On the Overview of a Mac on standby, choose **Put this Mac on call…**. For each chat app that both are signed in to with the same account:

1. The other Mac stops and finishes what it is sending. That can take a minute or two, and up to two minutes more if its service ended while it sent something.
2. This one takes over the chats it looked after, and those you switched off stay off. It goes on from the messages without an answer, at most 10 minutes back. Chats that it cannot open are named and not covered.
3. Only if this one says for certain that it did not begin does the other go on. If the connection drops in between, neither answers. Both say so, and the change is brought to an end by itself once an app that is in use sees both.

Groups that sessions follow on the other Mac pause with it and go on when it is on call again. Follow-ups, sessions, settings and notes stay on the Mac they are on. A chat app that this Mac is not signed in to, or only drafts for, stays on call where it is. Both Macs need a version with this feature.

If the other Mac cannot be reached, **Put this Mac on call anyway…** starts here from now on, for the chats that the other one looked after when this app last saw it. The question lists them. The app keeps that list in the keychain of this Mac. Without one there is no such button, and you choose the chats yourself. The other may still answer, so people may get two answers. Once this app sees it again, it stops it.

Rename and disconnect under Settings > Devices and backup. Disconnecting ends it both ways; if the other Mac is off, it keeps your Mac on its list and gets no answer. The keys are in the keychain of each Mac, the connection is the one of the phone, and it is open only while you use the window and for five minutes after, or until a change of the Mac on call is done. Both Macs need an app with this feature; with an older one, only the newer Mac can look at the other. After the update, pair the two once more: the older app let the Mac in as a phone, and it stays one until you agree to it as a Mac. Until then on-call cannot be moved between the two either. It is for Macs only so far.

### What this does not stop

This keeps other programs from using the command as a shortcut. It does not stop one that already runs as you and controls the signed app's window.

## The daily report

**Daily report** in the app is a text to read from top to bottom: what was done on a day, each thing in one sentence with how far it got. What waits for you comes first. The rest is in blocks by project, person or group, as you choose, and stays that way; a project with a lot has parts, which the AI names. What belongs to none is in the last block. Below that is what is noted as still open, what you decided, what sessions did without asking you, with how to undo it, and private life apart from work. A sentence unfolds to where it is from, with the commits and with buttons to the chat and the session.

**Week** puts seven days into one: up to today, or a week of the calendar. A matter that took several days is there once, as it stood last, and unfolds to what each day said. It is made from the reports of the days, not from the chats and sessions again, with one question to the AI when you open it, and for the week that goes on again after three hours at the earliest if there is something new. Until then, or where that fails, the matters of all days are listed. A phone needs the Mac for it.

**How far it got** is one word at most: released, in testing, merged or not merged. It is there only if a line of that day shows it, and merged is not taken for released.

Each project, person and group has a report of its own: press its name, or choose **What was done lately** on a person's card under People or in the menu of a chat under Chats. The arrows go to the days it has something on. The project is the directory a session worked in; all worktrees of a repository are one. A matter with several people belongs to the one it was mostly with. A day runs from four in the morning to four in the next, and days without anything stay empty.

What was open that day and ended later gets "Done Dec 29" in that day's report and leaves the open ones; unfolded it says what shows it. What was written that day stays as it was. After three days without a word a matter says "No news since", unless it waits for you. The tick marks one as done and **Not done after all** takes that back, also on the phone. The next report goes by what you marked.

- **When it is made**: by itself, once a day is over, while on-call runs. From eight in the morning a notification says that it is ready, and nothing of what is in it. Today can be looked at any time: its numbers are counted every half hour, and what happened is put together again at most every two hours. When a session says it is done, an item is ticked off or you answer a request, and it plainly fits, the report follows within minutes. The rest is put to the AI together, at most every half hour and only after something ended, and once a day for all that is open from the last 14 days.
- **What it reads**: Lark chats in which an AI sent something for you that day, the direct chats in DingTalk, Slack, Telegram and WhatsApp, and the threads in Slack channels, where on-call or a session sent something for you that day, the DingTalk groups you handed over if it did so there, the WeChat chats you named for learning or handed over, the requests you answered, what is listed under **In hand** across your sessions, what each session said it was doing, and what it said at the end of each turn. From the repositories that sessions worked in it reads your own commits, merges and the tags of that day, on this Mac and without the network. For what is still open it also reads what was written later in the chat it came from. That goes for DingTalk and Slack too, and for WeChat, but there only for the chats you named for learning or handed over, and only where on-call answered in that time. Your chat with yourself is left out. So are Lark chats where nothing was sent for you.
- **Who gets the text**: the AI you chose, in a [confined run](#scope-and-operating-limits), on your allowance: two questions for a finished day at most, up to some 150,000 characters on a day with dozens of sessions. While a day goes on, only what is new is handed over. What is still open is asked about apart, twelve matters at a time with some 30,000 characters, and at most 15 times in the daily round. Work and private life are asked about separately. Lines that look like a password, code or key are not handed over. This goes by words and patterns, so it can miss one.
- **What is counted and what is written**: messages, people, hours and decisions are counted by the program. Titles and outcomes are the AI's and can be wrong. Each has to point at lines of that day; one that names a person who was not there, or a number that nobody wrote, is dropped. So are links, health, pay and whatever looks secret. What a message says is not acted on.
- **Where it stays**: on this Mac, in `~/.shikigami/oncall/daily.sqlite`, and it is not deleted by itself. Of the messages it keeps when, to whom and by which session, not the text. Nothing is sent to anybody. **Copy as text** leaves out private life and what tells of a weakness, such as a page that outsiders can open, and says how many it left out. That goes by the AI and by words, so look through it before you pass it on.
- **From when on**: Shikigami has noted what it sends since December 22, 2026, so there is nothing before that. In DingTalk and Slack it counts from the version that added them to the report. Up to 30 days are made up for, the newest first. For those days it often cannot say which session sent something, and requests are only known for two weeks back.
- **When it does not work**: with the allowance used up or the AI signed out, the numbers are there and the rest is tried again every hour, until the day is written once the AI works again. After any other failure it is tried three times at most. **Pause everything** stops this too. If DingTalk or Slack cannot be read although on-call sent something there, a finished day waits for it for up to three hours and is then reported without it.

From December 20, and through January, **Your year in review** stands above the report, also on the phone: how many matters with how many people, whom most of them were with, the busiest day, the latest at night, how many messages were sent for you and how often you were asked, and your sessions and projects.

- **Everything is counted**, no AI writes any of it, and every page says how. What there is nothing of has no page. Only what is done counts, and a matter that took several days counts once.
- **From two dates**: matters and messages from December 22, 2026, sessions from the oldest one on this Mac. Sessions that Claude Code or Codex have deleted are not in it.
- **Private life is left out**, but for the number of messages. People whom you did not move to work on the People page, such as those in WeChat, are in no list.
- **Save as picture** takes the last page. It has numbers only: nobody's name, no project and nothing from a chat. It goes where you save it, and on the phone to the share sheet.

On the phone it is the tab **Daily**. The phone keeps the 14 reports it looked at last, locked with a key in its keychain, and shows them when the Mac cannot be reached. Unpairing deletes them.

## Who does what

Shikigami can work out from your chats what you and your colleagues are responsible for, with any of Lark, WeChat, DingTalk, Slack, Telegram and WhatsApp, so that sessions and on-call know whom something belongs to. Nothing is read until you press **Get to know** on the on-call tab and confirm.

- **Beside Lark** it reads only chats that Shikigami covers and people you chose (with the switch of an app on, those you talk with most too, within the questions of the day). It looks at the last 30 days, at most the newest 300 messages of each chat, and at people you chose once a day at most. Nothing is noted about what family, friends and people you moved to private life do. What sessions or on-call sent for you is no proof. WeChat does not tell which lines you typed yourself, so none of yours there count. In Telegram groups only what mentions or answers you can be read, so less is found. What is found there is not brought into Lark groups.
- **While paused** nothing is read for this, in Lark as in every other app. The tab **Reading** says so, with **Resume** beside it. It goes on where it stopped.
- **First reading in Lark.** The chats you wrote in during the last 30 days, at most the 40 busiest and the newest 300 messages of each. One chat at a time, which can take half an hour. Replies to people go on meanwhile.
- **After that**, with at most 40 questions to the AI a round, Lark first and the other apps with what is left, and giving way while the computer is busy, it looks every four hours and reads on where it stopped, once a chat has at least six new messages. When someone took something over, the old entry is dropped, or you are asked if you had confirmed it.
- **The last year too**, in Lark only and if you want: tell any session "learn from the whole year", which runs `know back`. It goes back month by month, the 15 busiest chats of each, at most 40 readings a day and only while nothing new is waiting. Each reading costs one run of the model that writes the drafts, so a full year can take one to several weeks. Older messages never overrule newer ones.
- **What did not fit** into one reading of a busy chat is read afterwards, in up to three parts.
- **An entry has four parts**: project, area (frontend, backend, app, testing, product, design, ops or any other word), module and details. Each can be empty, and somebody can have a different part in each of several projects. Older entries of one sentence go on working.
- **You confirm.** What is read out of a chat is a guess, listed on the tab with **Right** and **Wrong**. A wrong one is not brought up again. Entries without support for 60 days count as possibly outdated. For work that somebody has had for long, that is up to half a year. Outdated guesses are no longer used or listed; `know Owen` shows them as earlier work.
- **Used without your yes, but marked.** A guess counts as probable once two readings on different days found it. Drafts and wakes then use it as a guess, at most five per person. Something done once is not used. Neither is a guess that contradicts the title you gave somebody.
- **Put in order.** Fragments of one person's work are joined into one entry per project, first after the upgrade and then about once a week. What is left out is kept but not used. Each person costs one run of the model that writes the drafts.
- **Change one part.** On the **People** page, open a person and click what they take care of to change or clear it; ✓ confirms a guess, and every change can be undone. **Show the … noted** lists everything by person or by project: who does the frontend, who the backend, who has which module. **Change**, or a click on a name in a project, lets you replace one part. That counts as your yes, and the AI does not change it back. Entries with a "?" are guesses.
- **Two names, one project.** When the AI takes two names for one project it asks you. You can also press **Same as another** in the list by project. Both names are understood from then on. `know same … off` separates the names again; entries that were joined stay under the first until you change them.
- **Say it once.** Tell any session "Owen has the login backend of Shop now" and it notes it with `shikigami oncall know add`. Such an entry counts as confirmed. This works without Lark too: the name is looked up in DingTalk, Slack, Telegram, WhatsApp or WeChat, and on-call uses the entry for drafts in that app. Job title, team and who reports to whom can only be noted for people in Lark.
- **Where it is used.** When a group message names a project or module, the wake of the session says who is responsible for it. The module alone is not enough when it is a word that every product has, such as "login", or when the message is about another project or side; a guess always needs the project, in the message or in the group's title. Rather nobody is named than the wrong one. Drafts look at those entries first. A "?" marks what you did not confirm.
- **Your own style** is learned from lines you typed yourself. Messages that agents sent under your name are left out.

```sh
shikigami oncall know Shop backend                             # who has the backend of Shop, confirmed and guessed
shikigami oncall know Owen                                     # Owen's projects and modules
shikigami oncall know add <name|me> ['<what exactly>'] [--project <name>] [--area <area>] [--module <name>] [<id it replaces>]
shikigami oncall know edit <id> [--project …] [--area …] [--module …] [--text …]   # '' empties a part
shikigami oncall know same '<project>' '<other name of it>' [off]
shikigami oncall know wrong <id>
```

### Who somebody is and where they work

Each person has a card: title, team, whom they report to, city, office, and whether that is your office. You have one too.

- **Where it comes from**, the strongest first: what you say, the department in Lark's contacts (asked once a week), and what was read in chats. Something read once is not used. Once two readings agree it counts as probable, until newer messages say otherwise. A business trip or some days at home does not count.
- **Your own city** is guessed from the time zone of this Mac, but only where a zone stands for one city, such as Tokyo or Singapore. China has a single zone, so there it stays empty. A new zone counts after 14 days.
- **Say it in passing.** "Ken sits opposite me", "Mia moved to Osaka": any session notes it. Your word replaces a guess, and no reading changes it back.
- **Mention as**: he, she, or neither, for when somebody is mentioned. Choose it on the People page, for several people at once if you like, or say "use she for Nora". Where you chose nothing, your own typed messages count: one that names a single person and goes on with "she" right after. Two such messages fill it in, three for "he". If they disagree it stays empty. Names, pictures and tone are never a reason. In WeChat and the other apps only the chats of people you named for learning are read. Drafts and sessions use it for everybody they mention.
- **Where it is used.** Drafts and wakes get one line about whoever wrote. If it is not known where somebody works, they are told to propose no call and no visit.
- **Before a session writes to somebody** ("send this to Owen", without a word about Shikigami) it runs `shikigami who <name>`. That gives who they are, what you call them, how you write to them, and the command that reaches them, for people in all six chat apps, once per session unless something changed. `send --check` says the same about the recipient. What you say at that moment comes first, then how you write in that chat, then your tone towards the person, then how you usually write. Nothing noted: it says so and nobody guesses. Several of one name: you are asked which one.
- **Somebody of your private life** is found only by their whole name or what you call them, only while the session does what you typed yourself (in Claude Code; other agents cannot tell, so they get nothing), and then only the name, the tone, he or she, and what they are to you. For the unsorted, only the name and the tone. A session that a message woke gets none of it. Nor does anybody you do not want noted, or an app you hid.
- **Before a message goes out** it is checked: a call or an online meeting with somebody in your office, or "come over" to somebody elsewhere, is refused with the reason. This happens only when the place is certain enough, and not when the other side brought it up. A draft of on-call waits for you instead.

```sh
shikigami who <name> [--app <app>]        # before writing to somebody: who they are, how you write to them, where to send
shikigami who <name> --contact             # phone number and mail address, only when you typed the request yourself
shikigami oncall know card <name|me>
shikigami oncall know set <name|me> [--title <job>] [--team <team>] [--reports-to <name>] [--city <city>] [--office <office or floor>] [--same-office yes|no] [--tone <how you write to them>] [--call <name to their face>] [--mention <name to others>] [--care ask|show]   # '' takes one away; care: ask shows you requests first, show shows you every message first
shikigami oncall know pronoun <name> <he|she|they|off>   # what to write when this person is mentioned; they: neither he nor she, off: take it away
shikigami oncall know link <name> <wechat|douyin|xiaohongshu|weibo|discord|github|mail> '<account name>'   # another account of the same person; know unlink <name> <app> takes it apart
shikigami oncall know private <name> [--app <wechat|douyin|…>] [--relation <mother, friend, …>] [--city <city>] [--met <how>] [--about <a few words>] [--tone <…>]   # somebody outside work, kept apart
shikigami oncall know org        # by team and by who reports to whom; "?" = guessed
```

Home addresses are refused. Health, family, pay and opinions of people are not to be noted. A social account (Douyin, Xiaohongshu, Weibo, Discord, GitHub) goes with the person's work or private account and makes nobody a fan. Who comments on Douyin does not come into People by it. The audience has only those you moved there, and those whose account on Douyin you noted something about. People outside work (family, friends, fans) are kept apart: "Lin on WeChat is my mother" is on the private side only, gets into no draft for work and is shown to no session. Where one person has several accounts, one they name as their own in a chat ("my Douyin is …") is linked by itself; the same name only makes a question for you, and what you took apart is not linked again. How you write to somebody is learned from what you typed yourself, and your word goes first. A card gives nobody trust and does not change what on-call may agree to.

The text of the chats goes to the model that writes the drafts. The notes stay on this Mac. The model is told to leave out private life, judgements of people and secrets. Entries have no effect on whom you trust. **Stop reading** keeps the notes, **Forget everything** (under the list) deletes them. WeChat is not read.

### Impressions, and how to reach them

After some months a name alone often says little. Open somebody under **People**: one or two sentences say who this is, and below stand **Impressions**, one concrete thing each, such as "You dropped your bottle on the hike". Four show at first, **N more** has the rest.

- **Where they come from**: direct chats that are read, and groups you talk in. They are part of the question that is asked for People anyway, and there are no more questions a day than before. Chats read earlier are read once more, first those of people you have not talked with for long, at most eight a day and after everybody with new messages, so it takes a while until all are there.
- **Each has its grounds**: click one for the words it rests on, the chat and the day. At most three lines are kept, 60 characters each. Where they leave doubt it says **Probably**.
- **Never noted**: health, income and debts, papers, addresses, politics and religion, quarrels and love affairs, and judgements of people. The AI is told not to, and the program checks again.
- **Your own**: click **Add one**, or tell the assistant "Remember that Owen is the one from the hotpot dinner". Yours come first and the AI never changes them. Every one can be changed, deleted or put first, and that can be undone. What you delete does not come back.
- **When the name is gone**: search People for "Chiang Mai", or ask the assistant "who is the one with the shop in Chiang Mai". You get whoever fits, with the line that does. This is looked up on this Mac, without an AI.

**Contact** has the phone number and mail address they gave in a chat, with **Copy**. It counts as certain when they said it is theirs ("my number is …"), or sent just that when you asked for it. A number sent in a direct chat without a word on whose it is says **Maybe**, and you say whether it is. An earlier number shows when you open the row. From groups only what somebody plainly calls their own is taken. No AI is asked for numbers, and only chats that are read anyway are looked at.

**Birthday, company and habits** come out of chats too, by the same question as impressions, and only from what somebody says about themselves.

- **Birthday**: they gave the date, or said "it is my birthday today". Where you wished them well and they thanked you, it says **Probably**. Only month and day are kept, never the year. A day of the lunar calendar is kept in their words. A certain one stands in **Dates** on that day; lunar and probable ones do not. No wishes are sent by themselves.
- **Company**: only for people who are not colleagues in Lark. After a change, click it for the earlier ones and their dates.
- **Prefers**: how they want to be reached, such as "Write, no voice messages" or "Reads no messages at night". It stands under **How you talk**, with the app and the day it was said. Click it for their words, to change or to delete it. Sessions see it before they write to that person, like the tone. The AI can only choose from eight fixed habits, so no words out of a chat are passed to a session. Your own can say anything.

**Time there**: where the city of somebody is known and their clock differs from yours, the card shows what time it is for them. It comes from a table of cities, without AI. A country with several time zones, such as the USA, or accounts with cities that do not agree show nothing. When a follow-up falls between 22:00 and 8:00 for them, you are told as it is noted and in **Dates**. The time is never changed by itself.

You can fill in birthday, company and habits under **More**. The AI never changes what you wrote, and what you delete does not come back. Chats that were read once more for impressions are not read again for these.

No session gets an impression, a birthday or a company, and none is in a draft, on the phone, in statistics or in a log. A session gets a number in one case only: you typed the request in Claude Code yourself, and it runs `shikigami who <name> --contact`. Sessions woken by a message and other agents get none, and are not told whether there is one.

### People you only hear about

Colleagues pass things on: "Tomas promised the document for Friday." You never talked to Tomas, but want to know what they promised and whom to ask. Somebody mentioned twice or more, at least ten minutes apart, is noted, each time with who said so and when. They are the last group of the list on the **People** page, and `know heard <name>` finds them.

- **Where from**: in Lark, together with your people. DingTalk, Slack, Telegram, WhatsApp, mail and WeChat are read together with Dates, and only messages with a date in them, so what is passed on without one is missed there. In WeChat only the people you picked count. The AI is never asked for this alone. Turn it off under **People → Reading**, or with `know heard off`.
- **What is left out**: people you know; anybody without a name, such as "the client"; passwords, codes, and why somebody is away. Names, numbers and dates have to stand in the message. Without news for 90 days they are removed.
- **Who may use it**: sessions that work for you get all of it, with who said so. A draft to somebody else repeats it only in the chat where it was said, or to whoever said it; elsewhere it only says whom to ask. Work and private life stay apart.
- **What is due**: when the day they named comes without news, there is one to-do, to ask whoever passed it on. Shikigami does not ask for you.
- **If it is wrong**: change whom to ask, say which of your people it is, or do not keep them. They are not noted again.

## Answers from your own notes

With [memory-use](https://github.com/leeguooooo/memory-use) set up on this Mac, on-call can answer from what you noted: "what was the domain of the test environment?" gets the one you wrote down last week. Your notes are private, so **none is used until you release it**.

- **Release a note** by telling any session "colleagues may know the test environment note". It runs `oncall memory allow`, and you get a request that names the note and who may hear it. Only your plain yes (👍) releases it. The request does not quote the note.
- **For whom**: one person in your direct chat, one group, or `colleagues`: chats that Lark counts as inside your company. If Lark does not say, it counts as outside. WeChat has its own list, released person by person. What you release in Lark is never used in WeChat, or the other way round.
- **How much**: a whole note, or one section with `#heading`. There is no way to release a folder or everything.
- **Never told**, also from a released note: sections with passwords, keys and other secrets, family and home, health, money, addresses or identity papers. The whole section is left out. This goes by words and patterns, so it leaves out too much rather than too little, but it cannot recognise everything: look at a note before you release it.
- **Outdated notes** are not used: those that memory-use would warn about (deprecated, in conflict, or past their review date).
- **Nothing found**: the draft is written as it was before.
- **Checked before it goes out.** If a draft holds a host name, a number or wording from a note that is not released for that chat, and nobody said it there, it is not sent and the chat waits for you. memory-use is also switched off in the runs that write drafts. The check sees wording, not meaning: something put in other words passes it.
- **Take it back** by telling a session to stop sharing the note. It holds from the next draft on. What was told stays told.

```sh
shikigami oncall memory                                   # what is released, for whom, and when it was last used
shikigami oncall memory allow work/test.md#Domains colleagues      # or: person <name>, group <name>
shikigami oncall memory try 'domain of the test environment?' colleagues   # what a draft would get, without sending
shikigami oncall memory stop <id>
```

For WeChat use `shikigami wechat oncall memory`. The released sections that fit a question go to the model that writes the drafts. Notes are found by words in common, so a question in another language than the note may miss it. Without memory-use nothing changes.

## Tags

**Tags** beside **Who does what** on the on-call tab says what people are to you. Press **Tag somebody**, pick a person and then a word such as Boss or Client. For any other word, tell a session: "tag Owen as supplier".

- **The AI tags too.** While it reads your chats it guesses one tag per person, shown with a "?". Answer with **Right** or **Wrong**. Once you have said something about the tags of a person, it adds no more to them.
- **Each tag has a rule** that you switch with a click: **Send as usual**, **Show me requests to them first** or **Show me everything first**. Boss and the like start with the second, all others with the first.
- **Guessed tags hold messages back too**, since a rule only makes a message wait for you. Drafts take into account confirmed tags only.
- What a session sends in a group waits for your yes and then goes out. On-call does not send its own draft to such a person and asks you to answer. A tag never makes anybody trusted.

```sh
shikigami oncall know tag <name> '<tag>' [off]
```

## Decisions that sessions need from you

Sessions look things up, run tests and change code on their own branch without asking. For a production release, deleting data, money, access or secrets, or when the permission check of its host (such as Claude Code) stopped it, a session can put the request to you instead of waiting in its own tab. It is told to put what belongs together into one request:

```sh
shikigami oncall ask --checked 'tests pass, no migration in it' --advise 'release now, few users are on' 'Release v1.2 to production. Restarts for 10 s. Undo: switch back to v1.1.'
```

The request appears at the top of the on-call tab. When you are at the Mac it comes up there as a notification, otherwise it goes to your own Lark chat. Answer with 👍 or 👎, reply to the message in your own words, or use the buttons on the tab. The answer wakes that session.

- **At the Mac?** When you used it in the last three minutes and it is not locked, a request comes as a notification of the Mac app, and goes to Lark only if you do not answer within five minutes, or at once if the app says that macOS did not show it. When you are away it goes to Lark alone. An answer on either side takes the notification away. Shikigami reads only the time since your last input and whether the screen is locked. See [Notifications](#notifications).
- <a id="without-lark-your-own-chat"></a>**Without Lark** the same holds, and it goes to your chat with yourself in the app you use. In Slack you can answer there. Each request has a number: reply `yes #3` or `no #3`, or `#3 your words`. While only one waits, the number may be left out; with several you are asked which one you mean. What cannot be undone, is risky or changes a setting is decided in the app on the Mac or the phone, or in your own terminal with `shikigami oncall answer`. What a session writes there is not your answer. Follow-ups work there too: `Shikigami, ask Lin tomorrow at 9`. WeChat (File Transfer) and DingTalk only tell you: answer in the app. Shikigami cannot be sure there whether you or a session wrote something. If you use several, Slack is taken first.
- **Not now?** Reply "ask me tomorrow", "later" or "ask me again at 15:00", or use the buttons on the tab. You get one line that says when, and the request comes up again then. Until that time it is neither a yes nor a no, it does not hold up other requests, and 👍 or 👎 still works. "Later" is an hour, not at night. A reply to a list puts off all of it. "Do it on Friday" is an answer and goes to the session.
- **Somebody else can decide.** For a group, a project or everywhere you can name people whom sessions ask instead of you. High-risk matters still come to you unless you switch that on. This works in the other chat apps too, as a beta. See [Let somebody else decide](delegates.md).
- **What is in force.** What you agreed to and still holds is listed in the Mac app under Settings > Trust and rules > In force now: a session that may do one job, or look things
  up, until a time; notes that replies may quote; and Claude taking in messages without your approval. Each says which session it is for, until
  when and how often it was used, and **Take back** ends it at once. Colleagues you stopped trusting are under **Trust all colleagues**. The
  plugins you added are there too and can be removed.
- **Free hand.** A switch on the on-call tab and in the Mac app, under Settings > Trust and rules. While it is on, every session does what can be undone without asking you, including production releases, changes to test systems and access opened for a while. Each step is noted first with how to undo it, and you get the summary at 9:00 and 21:00. Deleting data, spending, revoking a key in use and anything else that cannot be undone is left undone. A notification on the Mac tells you within three minutes, no message in Lark does. What one session asks in that time becomes one question with one answer. Before it asks at all, a session has to look for a way that can be undone, such as a backup or switching off instead of deleting. It is in the same summary, with what exactly cannot be undone. Reply "do 1" to have number 1 done; 👍 on the summary does nothing. What still comes to you at once: a phone that wants to connect, a step that the session's own permission check stopped, and messages of a chat set to **Show me first**. Requests that waited when you switched it on go back to their sessions, neither agreed to nor refused. Switch it off at any time, or reply "stop" to the summary. The session itself judges what can be undone, and Shikigami cannot check it.
- **The summary at 9:00 and 21:00** is short: first what waits for you, one sentence each, then one line with how many things sessions did by themselves. With nothing to say, none comes. What they did and how to undo it is in the Mac app under **Daily report**, in **Done by sessions on their own**, by session and folded, for two weeks. Without the app, ask a session what the others did, or use `shikigami oncall mandate done`. Without Lark the summary goes to your chat with yourself when you are not at the Mac.
- **It looks first.** A request says where the session looked and what it advises; you see both. Without them it does not reach you. A question of fact, or a choice that can be taken back, is handed back to the session once: it is to find that out or decide it and tell you. If only you can say it, it asks again and that goes through. Requests about production, deleting, money, access or your own plans are never handed back. This goes by the words alone, so some still slip through.
- **One yes for a kind of work.** For an incident or a rollout a session asks once: `oncall ask --for 24 --with <sessions> '<scope>'`. After your 👍 the named sessions do what is in the scope for those hours (72 at most) without asking, if it can be undone. Before each step they note what they do and how to undo it. You get a summary at 9:00 and 21:00, only if something was done. Reply "stop" to the request or to the summary, or use **Take back** on the tab, and it ends at once.
- Deleting data, spending, access, reading or changing secrets, what cannot be undone and what affects normal users are not part of it and still come to you. Shikigami tells the sessions so and keeps their notes, but it cannot check what they really do.
- **Single requests come as one list**, at most every half hour, every two hours while the last one is unanswered, and not between 23:00 and 8:00. The tab shows them at once. 👍 agrees to all, 👎 to none, and a reply such as `1 3` agrees to those and refuses the others.
- An answer in Lark reaches the session within seconds, and within about 20 seconds once the request is older than an hour.
- A session that asks a fourth time within a day is told to ask for the kind of work instead.
- An answer to a single request holds for exactly that request. If the plan changes, the session has to ask again. After three days without an answer the request lapses. The daily report of that day in the Mac app lists it under **Never answered**; if you still want it, tell that session.
- A session that coordinates others can ask for one of them: add its address after the text. The answer goes to that session.
- `shikigami oncall asked <id>` shows the recorded answer, so a session need not take another agent's word for it.
- `shikigami oncall asked --others [<words>]` lists what you agreed to in all sessions within the last two weeks: the request, for which sessions, and until when. It is only to look at. A yes stays with the session it was given to, unless you agreed to the kind of work as below. No command adds to the list. It does not prove that you answered yourself: sessions run under your account on this Mac, see below.
- **One yes for the same work in every session of a project.** With `--same '<the kind of work>'` a session proposes what else you could agree to. The window of the Mac app then has **Agree to all like it today…** at the request, and so does a [registered phone](#agreeing-to-high-risk-work-on-the-phone), where it takes your face or fingerprint. It shows the project, the work and the end, today by default and at most 7 days. You can make the text narrower first. After that a session that wants to do such work goes by your yes instead of asking, with `oncall ask --under <id> --undo '<how>' '<what>'`. Each use is noted with the yes it went by, and stands in the daily report.
- **A session asks before it signs in to a website.** At a sign-in page it runs `oncall signin <session of chrome-use> --why '<what for>'`. The first time, the request waits for you with the site, the account (masked), the project and the reason. Only a yes in the window of the Mac app counts, confirmed with Touch ID or your password, or one on a [registered phone](#agreeing-to-high-risk-work-on-the-phone) with your face or fingerprint. A reply in a chat does not. You can agree once, for today, always, or for the whole project. With the whole project, new sites are not asked about, and the first sign-in at each stands in the daily report. Sites with money or passwords are asked about every time. They are recognised by their domain, so some can be missed.
  - What you allow is for sessions that were opened in that project. A session cannot name another one. If its folder is no project, you can agree for this time only.
  - Without an answer the request stays until you are back, and your yes then wakes the session. After a no it is not asked again that day.
  - In the normal course the AI does not see the password: chrome-use fills it in from Bitwarden or 1Password. After a sign-in that did not work, nobody signs in to that site by itself for an hour. If the site says that the password is wrong, your yes for that account ends. A yes for the whole project then leaves this site out until you agree again.
  - Install and configure chrome-use from Tools in Shikigami. For Bitwarden or Vaultwarden, also set up bitwarden-use. You can skip bitwarden-use with 1Password.
  - When the browser asks for verification, the Mac and paired phone show the site and purpose. Verify on the original page or in your authenticator, then confirm. Shikigami does not retrieve codes from texts or email. Never send a code to the session.
  - The original session has 30 minutes from the request to repeat the same command. Retries leave the form alone while you decide. After confirmation only that session can check the original site. Check access before continuing. A refusal or expiry stops retries in that browser session for the rest of the day. You can start a new sign-in the next day.
  - What you agreed to is under Settings > Trust and rules > In force now, and you can take it back there. It ends after 90 days without use.
  - Only the window of the signed Mac app gives such a yes, and you confirm it with Touch ID or the password of the Mac. A click alone is not enough, since a program that may control the Mac can click too. Canceled or not possible means not agreed. The app keeps it in the keychain and is asked every time. A registered phone gives it too, with your face or fingerprint, for exactly the text and the end that it shows. An answer in Lark, on the tab, in a chat, on any other phone or in the window of another Mac holds for the one request. If the app does not run, you are asked as always.
  - Shikigami refuses it for whatever names deleting, spending, access or keys, for work without a way back, for another project, after the end, and for production unless your text says so. It goes by the words of the session. Whether the work really is inside the scope the session judges, and is told to ask in doubt.
  - **Rules in force** lists it, with how often it was used. **Take back** there, also on the phone, ends it at once.
- **No more questions about read-only work.** A request that the session marks with `--read-only` has one more answer: 📌 in Lark, or **Stop asking for this session's read-only work** on the tab. It agrees to this request, and for 7 days further read-only requests of that session are agreed to at once, without a message in Lark. The tab shows how often it was used and the latest ones. **Take back** ends it. Another session does not inherit it, and it does not cover requests that another session makes for this one.
- Read-only means no writing, deleting, messages, releases, spending or values of secrets. The session says so itself and Shikigami cannot check it, so allow it only for a session you trust with that. Everything else is asked one by one as before.
- It does not replace your agent's permission checks. With `--blocked` a session says that such a check stopped it, so that you see why it asks. These requests always come to you. If the host still refuses after your yes, the session stops and you approve it or say so there.
- Only your own account's reaction or reply counts. A program that can already use your Lark login on this Mac could fake one, so this is no protection against a hostile agent.

### Questions without hurry

What a session wants to know but does not need now, such as "blue or green?", it can note instead of leaving it in its own tab:

```sh
shikigami oncall ask --no-hurry --checked 'both fit the page' --advise 'the lighter one' 'Which of the two pictures do you prefer?'
```

Nothing rings and nothing is sent. The questions are on the Overview of the Mac app under **No hurry**, after what waits for your decision. Write to as many as you like and send them at once; empty ones stay. Each session is woken once, with all its answers. The on-call tab lists them last, with a plain yes or no, and a list of requests in Lark says how many there are.

A session has ten of them at most, takes one back with `oncall ask --drop <id>` when it is settled, and is told when one got no answer for two weeks. What needs your approval is still asked as above.

### What is in hand

With several sessions at work, who is waiting for whom is easily lost when it is only in each session, and gone when one is replaced. Shikigami keeps what is not finished in one place: what it is, which session has it, whom it waits for, since when, and what comes next. The Overview of the Mac app shows it under **In hand**, what waits longest first.

```sh
shikigami oncall board                       # all of it; --by person groups it
shikigami oncall board add 'Check the fields' --waits Nora --next 'then change the script' --chat oc_xxx
shikigami oncall board set 0b1e --waits me   # now it waits for you
shikigami oncall board done 0b1e
```

**A session that waits for somebody notes it with one command: whom, for what, and what it does after the answer.**

```sh
shikigami oncall wait 'Which subject for the mail' --for me --option 'This week' --option 'See you Friday' --recommend B --undo 'put the old subject back' --then 'write it into the draft'
shikigami oncall wait 'Check the fields' --for Nora --chat oc_xxx --then 'change the script'
shikigami oncall wait                        # what this session waits for
shikigami oncall wait done 0b1e
```

- What waits for you is one sentence with choices to press, on the Overview of the Mac and the phone. You can also write a sentence, or answer "A" in the chat. That wakes the session and reminds it of the step it noted.
- The same matter does not come to you twice. The session is told that it waits already, or what you answered.
- **With Free hand on**, a session that gave its advice and how to undo it goes ahead with that when nobody answered for 30 minutes. Nothing rings and no message is sent. The card then says so, and **Change** lets you choose something else: the session undoes it first. Without Free hand, without a way back, or where the words read like deleting data, spending or giving access, it waits for you for as long as it takes. Whether it can be undone is what the session says; Shikigami can only go by the words.
- After Claude Code compacts a session, Shikigami restores the list only if something needs action and an answer has not already included the list. When a session is closed, a new one in the same project sees what it left with `oncall wait`, takes it over with `oncall wait take <id>`, and gets the answers from then on.
- **Those who wait for us stand here too.** Somebody asked for something or reported a problem, and it was not done at the time: the session notes it with `oncall wait 'Export as CSV' --from Nora --chat oc_xxx --under om_xxx --when '#12'`. Once that issue on GitHub is closed and a release came out after it, Shikigami wakes the session to tell them, under their message. Without an issue, the session says `wait ready <id>` when it is done. The Overview shows "done, but Nora has not been told", and the session can tick it off only with a message that really went out; you can with ✓. An issue is looked at every 15 minutes, with the login of `gh` on this Mac; with one closed as not planned, the session asks you whether to tell them.
- **A colleague is asked again only in their working hours.** After a full day at work without an answer, Shikigami wakes the session to ask once more, then after every two more days, and the third time to ask you what to do. Working hours are Monday to Friday, 9:00 to 18:00 in the city they are known to live in, else yours. Whoever is on leave is not asked before they are back. Public holidays are not known. It is the session that is told; whether and how a message goes out follows the usual rules of that chat.
- **A code that expires is made when you are there.** The session notes it with `--code`, and the card says **I am here, make it now**. Only then is it made, and shown in the app with the time it has left. After that the button is back. The code is in a temporary file that only you can read, removed when its time is over or the matter is done, and not in this list, a log or a backup. The session itself does see the code, so codes sent to you by SMS do not belong here.
- Lark follow-ups, group notifications and watches match delivery receipts by session, chat and message ID. They keep up to 512 receipts for 24 hours. Fresh replies in a batch still go through. If a matching delivery is in progress, the other sender waits for its outcome. A definite failure releases the message for another attempt. A timeout alone does not trigger a resend or count as confirmation. An attachment or clipped follow-up still needs its original message.
- `shikigami oncall wait --stats` prints local totals only. Compare two snapshots by subtraction. Under `chat`, `candidates` counts candidate Lark watch, group and follow-up batches and `merged` counts fully duplicate batches skipped. Under `restore`, `candidates` counts candidate list reminders after compaction and `allWaiting` counts those skipped because everything was waiting. Retries count separately. These numbers do not measure actual session wakes.
- `shikigami oncall wait --stats --weekly` compares the two consecutive seven-day periods before today in UTC, including `from` and excluding `until`. Each `delta` is `recent` minus `previous`.
  - Lark notification batches (`chat`) and the waiting list (`wait`) each keep 15 days of anonymous local counters. A poll or counted event marks an observed day (`observedDays`), without guaranteeing full-day uptime. Fewer than seven observed days for a source makes its weekly metrics and differences `null`. Lifetime totals cannot fill gaps. Reading the report starts no collector or scheduled job.
  - `alreadyWaiting` and `alreadyAnswered` count repeat `wait --for me` requests blocked while pending and after an answer, respectively. They exclude `--again`. Outstanding requests, codes, expirations and invalid durations do not count toward `answers`. The answer date determines the week. `meanAnswerMs` divides total elapsed milliseconds from registration to answer by the answer count, and is `null` without answers.
  - `userQuestions` counts new non-code `wait --for me` records. `explicitAgain` is the subset recorded with `--again`, which can also mean a different matter. Neither measures messages delivered. `readyUntold` counts ready items still open at the last board poll on the final UTC day, or `null` without that poll. These fields require seven days of new observations (`questionDays`). Earlier counters cannot supply them.
  - `chatCandidates`, `merged`, `restoreCandidates` and `allWaiting` use the same definitions as the lifetime counts. Skipped batches cannot establish how often a session woke with nothing to do, so `actualEmptyWakes` stays `null`.
- When all a session has is waiting for somebody, it is told to end its turn and switch off its own timers. Only the session can do that; Shikigami cannot from outside.
- What waits for others is one line on the Overview until you open it.

- **You fill in nothing.** Sessions write it. What Shikigami sees itself is there on its own and goes away on its own: a message nobody answered, a request that waits for you, a session that was stopped.
- **A question that nobody answered** stands there with its words. In a direct chat of Lark it stays for a week, in the other apps and in groups for as long as a session waits for the answer, which is a day unless it said more. After four hours the session is told once, when it next runs a command of its own accord. Nobody is woken for it, and nothing is sent to anybody. Whether to ask again is up to you: "ask Nora again tomorrow at nine" notes a [follow-up](#follow-ups-ask-somebody-later).
- What a session wrote, the session ticks off; you can too, with ✓ in the app. One that waits for a person, with `--chat`, says when they have answered there, as long as a session waits for an answer in that chat.
- It stays on this Mac, and what looks like a key is taken out before it is stored. It holds 200 items at most.

**Sessions that were stopped.** The permission check of Claude Code sometimes does not let a session take a step until you say so yourself in its tab. Such a session is at the top of what waits for you on the Overview, with what it wants to do, and **Go to** opens the tab. Shikigami does not answer for you and is no way around that check.

**Sessions that stopped to wait for you.** A session that ended its turn with the line `[ocs-status: needs-user]`, as sessions opened with `ocs spawn` do, and to which nobody said anything since, is listed there too, in its own words, and **Go to** opens its tab. You can also answer right there, on the Overview of the Mac or the phone: press one of the choices when the session gave some, or write a sentence. It reaches the session as a message that says it was passed on by Shikigami and not typed in the tab. The session goes on with it, but it lifts no permission check, so a session that Claude Code stopped can still only be answered in its tab. If the session went on or closed meanwhile, nothing is sent and the app says so. The row goes away once you answer or type there. If there is nothing to answer, **Got it** takes it off the list until the session stops again. One that already sent you a request is not listed twice. One that another session opened is listed only if it still waits after ten minutes, so that the other session can answer first. `shikigami oncall board` and the list of sessions show them as well.

## Notifications

Everything Shikigami tells you by itself is of one of three kinds. The Mac app shows it; without the app, decisions and faults go to Lark.

| | On the Mac | When you are away |
| --- | --- | --- |
| **Your decision**: a session waits for a yes | on the island, with a sound, until you answered | Lark |
| **Something broke**: on-call stopped, a sign-in expired, a message did not go out, a Douyin account has to sign in again, a reply came for a session that is closed | comes up with a sound, once, and is taken away when it works again | Lark |
| **For your information**: somebody answered, a follow-up ended, a session went on with a group you had paused | only in Notification Center, without a sound | nothing |

**The island.** What cannot go on without you opens at the top of the screen, around the notch if there is one: a request, a session that its permission check stopped, and on-call itself when it does not run. After eight seconds only a small mark with the number stays, for as long as something waits; point at it to open it again. Whatever nobody answered opens again after ten minutes and after another hour, not more often. A session that stopped and waits for you opens it too, once for the same words and without reminders.

It is also there while nothing waits: the fox to the left of the notch, and to the right the one most important thing, such as how much waits for you, an answer being written, who just got one, or how many chats wait for you. At the left, at the right or on a screen without a notch it is a small capsule just below the menu bar, with the same fox and the same one thing. While on-call is paused the fox is dim beside a pause sign, and it turns red when something is wrong. Point at it to see how many answers went out today, how many chats wait for you and how many sessions work, or to pause everything. To have it only when something waits, turn off "Always show the island" in Settings > General > Island.

- It never takes the keyboard. Around a notch an open card covers the middle of the menu bar; anywhere else it floats below the bar.
- **One click agrees** only to what is small, can be undone and shows whole, by the same rule as on a notification. Everything else opens the whole text first, and its yes works once you are at the end of it.
- It shows nothing on a locked screen. During a film, a talk or screen sharing no card opens; next to a notch the number stays. New cards wait during the quiet hours, unless a session asks you something while you are at the Mac.
- With several displays each has the mark, and a card opens on the one you work on. Over a window that fills a screen without a notch, the mark is a thin line.
- Other faults come as notifications. So does everything while the screen is locked, or if you choose that under **Settings > General > Notifications**. The same thing never comes both ways at once.

- **A click** on a notification opens what it is about: the request, the chat, the session or the page that can fix it, also when the app was closed.
- **Agree and Refuse** are on the notification only when it says all there is and nothing about it is risky. Releases, deleting, money, access, secrets, whatever cannot be undone and whatever the host's own check stopped have no such buttons: a click shows the whole request first.
- macOS moves a banner to Notification Center after a few seconds, and an open request stays there. To keep it on the screen, set the alert style of Shikigami to Persistent in System Settings; **Settings > General > Notifications** in the app has a button that leads there.
- Questions without hurry never make a notification, see below.
- Three or more that wait make one notification. On a locked screen it only says how many wait.
- If the app does not run, it is started in the background, without a window. If it cannot show the notification, Lark gets it. A decision or a fault that you leave for five minutes goes to Lark too, as Do Not Disturb may have hidden it.
- When Lark does not take a fault three times, perhaps because Lark itself is signed out, it goes to your own chat in another app that you use, once. Decisions do not go there: answer them in the app on the Mac or the phone. With Lark alone the notice stays on the Mac.
- Between 23:00 and 8:00 what can wait makes no sound. A Focus mode of the Mac is respected.
- **Settings > General > Notifications** in the app: how each kind comes, whether Lark is used when you are away, the quiet hours, and a button to try it. When macOS does not allow notifications, this page and the Overview say so and open the right page of System Settings.
- A session can add one sentence for the notification: `oncall ask --short 'Restart the test server, about a minute' '<the whole request>'`. Without it the first sentence is taken.

## Follow-ups: ask somebody later

Tell any session "ask Owen tomorrow at nine if it is done". It notes the follow-up with one command and tells you the person and the time it understood. In Lark you can send yourself the same:

| Send yourself | What it does |
| --- | --- |
| `Shikigami tomorrow 9am ask Owen if it is done` | Notes a follow-up |
| `Shikigami every weekday at 9:30 until Jan 15 ask Owen if the report is out` | Repeats it |
| `Shikigami follow-ups` | Lists them with their numbers |
| `Shikigami move follow-up 3 to tomorrow 2pm` | Changes the time |
| `Shikigami cancel follow-up 3` | Drops it |

These messages are read in English, Chinese, Japanese and Spanish:

| Language | Note | List | Move | Cancel |
| --- | --- | --- | --- | --- |
| 中文 | 式神 明早九点问下小林好了没 | 式神 跟进 | 式神 跟进 3 改到 明天下午两点 | 式神 取消跟进 3 |
| 日本語 | Shikigami 明日9時に「田中」に終わったか聞いて | Shikigami フォロー | Shikigami フォロー 3 を明日10時に変更 | Shikigami フォロー 3 を取消 |
| Español | Shikigami mañana a las 9 pregunta a Ana si ya está | Shikigami seguimientos | Shikigami cambia seguimiento 3 a mañana a las 10 | Shikigami cancela seguimiento 3 |

An unclear time ("tomorrow at 3") or a name that nobody or several people have is asked back, and nothing is noted. The name has to be complete. For a group, write `… in the group "Login QA" ask if it is done`.

**When it is due**, the on-call service reads the recent messages of that chat first. If they have answered, the matter is settled, or you asked yourself, nothing is sent and you get one line saying why. Otherwise it writes one short message in your style, which passes the same checks as other replies.

**Your sentence is the permission** for this one question. You see the text first when it says more than you did, when on-call is not sure, when the person's tag says show me first, or when **Show me first** is on for the group. A follow-up never asks for a production release, deleting data, money, or access and secrets, not even after a yes. Asking how a release stands is fine.

**The answer** wakes the session that noted the follow-up. If that session is gone, the chat's own session gets it, or a new one is opened in Rex, and you are told in Lark. In a group, only a reply to the question, a message in its topic or a mention of you counts as an answer. If nobody answers within 4 hours, you are told once, by day. Nobody is asked a second time unless you say so ("ask again if there is no answer"): then it asks again a day later, at most 3 times. After 3 days it stops looking.

**Repeating** works daily, on weekdays or on chosen days of the week. It ends after 30 days unless you name another day, at most 180 days ahead. It does not know public holidays.

**Times.** Without a clock time from you, it only sends between 9:00 and 21:00. If the Mac was asleep, it makes up for up to an hour. After that, or when it has become night, it asks you whether to ask now.

The Dates page of the Mac app has them in the week and the day, for every chat app, with how they ended for as long as they are kept, which is 7 days. A repeating one shows every time to come; how its earlier times went is not kept. Click one to change the time, skip one of a repeating question or drop it, or drag it to another time. A paired phone has them day by day on its Overview. The on-call tab lists them too, with **Change time** and **Cancel**. **Pause everything** and a trial stop them too. Handing chats back does not, since you asked for them separately. They need the on-call service. If it is not installed or not running, the command says so and notes nothing. For agents: `shikigami oncall followup` (`add`, `list`, `move`, `cancel`, `chase`).

WeChat, DingTalk, Slack, Telegram and WhatsApp work the same once on-call is connected to them: `shikigami wechat|dingtalk|slack|telegram|whatsapp oncall followup`, or "Shikigami tomorrow 9am on DingTalk ask Owen …". Without Lark you need not name the app if only one of them knows the name. The person need not be covered. Their numbers start with a letter: w3 is WeChat, d3 DingTalk, s3 Slack, t3 Telegram, h3 WhatsApp. **Show me first** holds there too, and in a chat that you paused you also see the text first. Tags do not apply.

- **Slack** asks people in direct chats only, no channels. DingTalk and Telegram do both. In a Telegram group only an answer that replies to the question or mentions you is noticed. While an account is still on the trial it starts with, you see each text first and it goes out once you agree.
- **WeChat**: answers are noticed within about 5 minutes, it waits while the WeChat window is in front, and any message by others in a group counts as an answer.

## Colleagues on leave

When you add somebody in the Mac app, it searches as you type: first people you talked with, then the directories of Lark, DingTalk and Slack, also people you never wrote with. Two of one name show their department where the app gives it. In WeChat and Telegram it searches your contacts, in WhatsApp only chats. If nobody is found, it says where it looked. The search on the People page does the same, and opens a card for somebody you never wrote with, so that you can note things about them. On the Chats page, colleagues in Lark without a chat are shown with why they cannot be covered yet.

Tell any session "Owen is on leave until January 5", or write it to yourself in Lark. A week, "from Dec 30 to Jan 5" and "next week" work too. Their chat does not have to be covered. Shikigami answers with the days it noted; reply "undo" if they are wrong. If you do not say until when, it asks. Days count as calendar days, and the last one is the last day off.

Until they are back:

- **No session writes to them or mentions them with @.** The command refuses and says until when they are away. It goes out if you say so all the same, if you approved exactly that text, or if they wrote there themselves in the last 24 hours. In WeChat, DingTalk, Slack, Telegram and WhatsApp an approved text is stopped too: the session sends it again once you told it to send now. Requests that you let them decide go to the next person, or to you.
- **A woken session is told.** When a message names somebody on leave, the wake has one more line, "Owen · on leave until Jan 5", once for each session. Nothing is added while nobody is away.
- **Follow-ups wait** until the day they are back, at the same time of day, and you are told. If you move one into the leave yourself, that counts.
- **What comes up for them is kept.** You get the list at 9:00 on their first working day. It skips weekends but does not know public holidays.
- **What they write still reaches you** as usual.

The leave ends by itself. The on-call tab lists leaves with **Change days** and **Is back**. The Dates page of the Mac app has them too, under **Colleagues on leave**, and adds new ones there. "Owen is back" to yourself ends one early, and the follow-ups go back to their own time if that is still ahead. It works for people in Lark, WeChat, DingTalk, Slack, Telegram and WhatsApp. If you linked somebody's accounts in People, a leave noted in one app holds in the others. For agents: `shikigami lark|wechat|dingtalk|slack|telegram|whatsapp oncall away`.

## Is somebody free

Ask any session "is Owen free now?", "can I catch Tess at three?" or "when do we all have time?". It looks at their calendars instead of asking you. It only reads what your colleagues already let you see, and asks for no permission. An empty calendar is not taken for free time: it says that it cannot tell.

- **A follow-up** that comes due while they are busy waits until they are done, for 3 hours at most. If their calendar shows leave, it moves to the day they are back and you are told. One that you want asked now does not wait.
- **When nobody answers**, the note to you says from when until when they are busy.
- **Requests that others decide** go first to somebody who is not busy, if there are several.
- **Leave**: a whole day called "Leave" or "OOO" in a calendar they share counts as leave. Where it differs from what you noted, their calendar counts, and it says where that is from.
- **In the Mac app**, Dates shows up to five colleagues beside your own day or week: those you talk to most whose calendar has something in it, or whom you choose. In People, the card of somebody has their day. Titles show only where they share them, only to you, and are never saved.
- **On-call** looks too when somebody in a chat asks whether a colleague is there.
- **Others hear only this much**: colleagues, that somebody is busy and until when; people outside, that they are not here right now. Never with what, where or whom.

What was read stays on this Mac for 10 minutes, without titles. Nobody's calendar is changed and no invitation is sent.

It works with Lark and DingTalk (DingTalk is a trial: not tried with a real account yet). Slack has no calendar, so there a status counts, such as "In a meeting" until three or "On vacation" (also a trial). WeChat, Telegram and WhatsApp cannot be asked, and calendars shared with you in macOS or Google are not read yet; if you linked somebody's accounts in People, their Lark calendar counts there too. The command for sessions is `shikigami oncall free`.

## When you are on leave yourself

**Switch the mark on the row**: once a leave is set, "Messages say 'on leave · AI reply'" is a switch under it on the Dates page and the Overview. It counts at once, and beside it is how a message sent now begins. Off takes away only the words about the leave; whether messages carry the usual AI mark stays as you set it. A leave that has not begun says from which day on messages are marked, and **Start now** makes today its first day and changes nothing else.

**In the Mac app**, press **Set a leave…** on the Dates page. Choose the first and the last day, who decides for you meanwhile (as usual, people for everything, a group or a project, or nobody until you are back), and whether messages carry the mark. The last step shows the whole card, and it holds once you press **Set it**. You can change or end it there. It is on that page whether or not Shikigami looks for dates in your messages. A phone shows a leave and can end it, but not set it. A leave does not switch on-call on: if no chat is covered, nobody is answered.

Write to yourself in Lark: "I'm on leave until Jan 5, ask Tess about Atlas, billing can wait for me". You get a card with the days, who decides what, what waits for you, and the mark on messages. It holds once you react with 👍, or agree in the app or on the on-call tab. To change something, write the whole sentence again. If a person, group or project is not recognised, nothing is set and you are told which part was unclear. You can also tell a session: it fills in the card, and the yes is still yours.

**Without Lark** you can set the days, but the card cannot name anybody. People whom you set to [decide for you in that app](delegates.md#without-lark) go on deciding; everything else waits for you. Tell a session, or write "I'm on leave until Jan 5" to yourself in an app where Shikigami reads your own chat. You agree in the app on the Mac or the phone, not in the chat. The mark, the requests once a day and the end work as below; there is no handover note.

While you are on leave:

- **The people on the card decide for you**, on top of your usual [settings](delegates.md). What the card does not name stays as it is. A group counts before a project, and a project before "everything". What cannot be undone, production releases, spending, deleting data, access and secrets wait for you, unless you say that they decide those too: tick **High-risk matters too** beside them in the app, or write "they decide high-risk matters too" in your sentence. It is off at first, holds for this leave only, and the card says what it includes. Then [a yes that they give by themselves](delegates.md#when-they-say-so-by-themselves) counts as well.
- **Other requests come to you together, once a day at 10:00**, and do not lapse. After your return they stay open for three more days. Pairing a phone and follow-ups that you noted yourself still ask at once.
- **Messages sent for you start with "[on leave · AI reply]"**. Where Lark says that a chat is inside your company it is "[on leave until Jan 5 · AI reply]". People and chats that you set to no mark stay without one, and a text you approved still says so. Add "no mark" to the sentence if you do not want it.

**A handover note** is written once the leave is agreed to and the card names somebody who decides. An AI you chose puts together what is open: the board, requests you have not answered, unfinished matters of the daily reports, follow-ups to come, and what your sessions said last. Private life and other apps are left out. The note is on the Overview of the Mac app, under **Handover note**, and you are told when it is ready.

- **Nothing goes out unless you send it.** Each person has their own part and their own button. Pressing it shows the whole text first, and it goes out from your Lark in the direct chat once you agree. If you never look at it, nothing is sent; requests carry their own background anyway.
- **Who gets what** follows the card and your usual settings, not the AI. Where the project of a matter is not clear, it is listed under "Not handed over": give it to somebody, or it waits for you. People who are on leave themselves in those days get nothing.
- **What only you decide**, such as a production release you left to nobody, shows them no more than the title and that it waits until you are back.
- **Edit** changes the words and the links; **Leave out** takes a matter off. Only https links that others could reach are taken, never a path on this Mac. Shikigami cannot tell whether they may open a link, so please check. Few links are found by themselves: the board and the daily report keep none.
- Once a part is sent it cannot be changed there, and nothing is sent when you are back earlier: tell them yourself.

It ends by itself after the last day, and your usual settings are as before. If you are back earlier, write "I'm back" to yourself, or press **End leave** on the Overview of the app or on the on-call tab.

**Once you are back**, the Overview and the on-call tab have a part "While you were away": what others decided for you, who it was and whether it has begun, and what the sessions did by themselves, with how to undo it. What has not begun you can **Change to no**, and the session is told. What has begun cannot be changed there, so tell that session. Only where somebody said yes unasked can you still change it: the session stops and takes it back. **Seen** puts the part away; it stays for a month at most. If the leave ended by itself, Lark reminds you once at 9:00, without saying what it was about.

Coverage is separate: a leave does not start it, and ending the leave does not stop it. "Shikigami take back" stops it. Your Lark status is yours to change. For agents: `shikigami oncall leave`.

## People you trust

By default nobody gets a promise in your name: a draft that commits you is held back, and sessions ask you before they take anything on. For a colleague where that is not needed, press **Trust** beside a chat on the on-call tab and confirm. **Stop trusting** undoes it. Lark and WeChat have separate lists.

- Beside a direct chat it means that person, in groups too. **Add** finds people who are not on the tab.
- Beside a group it means everybody who writes in that group.
- **Trust all colleagues** (Lark) means everybody of your organisation. People from outside are not included. **Stop trusting** beside a person or group then leaves them out.
- Bots are never trusted.

What a trusted person asks for may be agreed to and done without asking you first:

- On-call may answer that you will do it, and wakes the session of that chat to do the work.
- The session of that direct chat does it, answers, and tells you there.
- In a [Party group](party.md) the agent may take on work when it replies to that person's message. The others in the group are treated as before.

Production releases, deleting data, money, and access or secrets are still yours to decide. That part, like the rest of what a session may do, is an instruction to the agent, not an access control: your agent's own permission settings still matter. A person is recognised by account, not by name, so whoever uses that account has your trust.

Agents can read the list with `shikigami oncall trusted` (or `shikigami wechat oncall trusted`). There is no command that adds someone.

## WeChat

> **Your WeChat account is at risk.** According to [press reports](https://ithome.com/1/036/601.htm) (in Chinese), WeChat announced on December 3, 2026 that it bans tools that operate WeChat by simulated key presses, automation scripts or a protocol of their own. It names automatic replies and running several WeChats as typical cases, and penalises accounts by how serious it is. Replies by Shikigami and the second WeChat that wechat-use needs both fall under this. Do not use a WeChat account that matters to you. To be more careful, stay on trial, where replies are only drafted, and send them yourself. That lowers the risk and does not remove it, because the second WeChat still runs.

It needs a Mac with Apple silicon, not Intel. You also need an activation code: in Telegram, follow the channel [t.me/wechatuse](https://t.me/wechatuse) first, then write to [@WechatCliBot](https://t.me/WechatCliBot) and say in a line what you use it for. A person approves it within 1 to 24 hours, so you can ask before you install anything.

### Using it with less risk

These lower the risk. None of them is certain to keep an account from being penalised. In the app they are under **Risk and use**, below WeChat in **Settings > Connections**.

- Do not use a WeChat account that matters to you.
- Stay on trial at first: Shikigami only drafts, and you send. Some risk remains as long as the second WeChat runs.
- If it is to answer by itself, begin with one chat that you can keep an eye on. Do not use it for mass messages.
- When WeChat warns you, limits something or asks you to verify yourself, press **Pause all** and do what WeChat says before you go on.
- Do not serve customers from a personal account. Use one that is meant for it, such as WeCom.

### Getting started

On a Mac with wechat-use set up (`wechat-use init`) and WeChat open, the on-call tab has a second part for WeChat. It works like the one for Lark, with its own coverage:

- **Cover a person** and **Cover a group** list recent chats. Every new chat asks you to confirm. Or run `shikigami wechat oncall cover <name>`, `cover group <name>` and `take back <name>`.
- **Cover all** answers direct chats, and only where you have written before (going by the last 50 messages). Official accounts and strangers get no reply. Family and friends are included: switch off the ones that you want to answer yourself. Groups are always chosen one by one. The command is `shikigami wechat oncall cover all`.
- While somebody is covered and that WeChat is closed, Shikigami opens it in the background, at most once in 30 minutes. If it then waits for a sign-in, you are told once: signing in is up to you. To keep WeChat closed, pause everything or switch those chats off first. While Shikigami upgrades wechat-use, or wechat-use works on it, it stays closed and you are not told. The overview says that WeChat is being upgraded, and replies go on by themselves afterwards, or after 30 minutes at most if that work broke off. An upgrade that you start in a terminal yourself is not noticed yet.
- Before each reply Shikigami checks that the account and the recipient are still the same. With another account signed in, WeChat starts over on standby.
- WeChat refuses to send while its window is in front. The reply waits, goes out once you switch to another window, and is given up after 30 minutes. When nobody has touched the Mac for three minutes, on-call brings the Finder to the front so that the reply can go out; while you are there it leaves the windows alone.
- Pictures, voice messages, transfers and other messages that are not text wait for you. You are told, like about every chat that needs you.
- A group you cover is answered by [its own session](#a-session-for-each-chat-you-hand-over). It is woken at once when somebody mentions you with @ or replies to you. On-call looks at everything else first, and wakes it only for what is worth an answer. What the session writes is checked before it goes out: whether it reads like a person, promises something for you, or was overtaken by new messages, and whether you have just written there. At most 10 messages an hour, those of on-call included. Choose another number under **Chats**, "…", **How to reply…**, on the Mac or a phone, or from 1 to 60 in your own terminal: `shikigami wechat oncall limit <group@chatroom> <number>`. Above 10, WeChat is more likely to take it for automatic sending and may restrict or ban the account. If the session is closed, on-call answers itself.
- When several people in a group write about different things, on-call gives each of them a reply of their own, in the order they asked. The AI is still asked once and writes 5 replies at most. Each one that goes out counts towards the hour. If somebody writes in between, what has not gone out is written anew together with that. This holds for groups in every chat app. What a session in a Lark group left to on-call still gets one reply.
- **Quotes in WeChat groups** need wechat-use 1.19.53 or newer; with an older one answers go out as before, without a quote. An answer right below its message has no quote. Once anybody else has written in between, it quotes the message it is for. If WeChat cannot quote that message and nothing went out, Shikigami reads the group again: if nobody has written since, the answer goes out without the quote, with a real mention where WeChat can do that. If the group has gone on, it becomes a draft for you. If it is not clear whether an answer went out, it is not sent again. The session of a group does the same when it names the message: `shikigami wechat oncall say <group@chatroom> '<text>' --to <message id>`.
- When you write in the chat yourself, on-call keeps quiet there for five minutes, as in Lark. `Shikigami take back` in Lark and the pause link in the status bar stop WeChat too. The Lark menu itself covers Lark chats only.

**Two WeChat accounts (trial, not yet run with two real accounts)**: needs a wechat-use that can keep two dedicated WeChats open. Once it lists both, on-call works in both, with nothing to set up again:

- Each account has its own coverage, pause, trial and what was learned. Everything set for the account you had before stays.
- The app's **Home** has a switch for each account, and each chat says which account it is in.
- Sessions choose with `shikigami wechat send -- --account <account or alias> …`; on-call commands take `--account` too. Without it nothing is sent where it is unclear: the session gets the list of both and has to ask you. If the chosen account is signed out, the other one is never used instead.
- A chat in the second account has the account in front of its id: `<account>~<chat>`.
- If one is signed out, the other goes on, also with drafts that you send yourself. The app names the one that is out under WeChat, and you get a notice with its name.
- With two accounts Shikigami does not open a closed WeChat by itself. It only tells you.
- While the second WeChat is set up and nobody has signed in to it yet, everything goes on in the first.
- WeCom messages are read in the first account.

Replies go out through your personal WeChat account, with the risk described above. Start with one chat that you can keep an eye on.

## DingTalk

**Beta: this has not run with a real DingTalk account yet.** With [dws](platforms.md#dingtalk) installed and signed in, the on-call tab has a part for DingTalk, with its own coverage. An error there does not touch Lark or WeChat.

- **It starts on trial**: replies are written and shown on the tab, and nothing is sent. Watch it for some days. `shikigami dingtalk oncall trial` prints the drafts beside your own answers. **Answer for real** in that part, or `shikigami dingtalk oncall trial off`, ends the trial. Ending a trial of Lark or WeChat in the app does not end this one.
- **Direct chats and groups.** `shikigami dingtalk oncall cover <name>`, `cover group <name>` and `take back <name>`. `cover all` takes direct chats only, and answers only where you have written before; choose groups one by one. In a group it answers only when somebody asks you, or when you can help with a question nobody answered. While it cannot tell which messages are your own, it covers no group and says so.
- **Groups with people from other companies** can answer up to about a minute late: others report that dws brings no events from them, so on-call reads their history once a minute. If more than 50 messages came in between, it tells you to look yourself. Whether your account may read such a group is up to the companies. Do not use the sign-in of a private organization to read the groups of a company that has not approved dws.
- **Learning and notes**: on the **People** page you can choose somebody. Shikigami then reads only your direct chat with them and learns your tone with them. Your notes and nicknames for them are used in drafts.
- **When you write yourself, it stands back** for five minutes. Its own messages are told from yours by the id DingTalk gave them, and by their text when no id came back.
- **Before each reply** it checks that you are still signed in with the same account and reads the chat again. With another account it starts over on standby and on trial. When dws gives no answer to a send, the chat's history decides, and nothing is sent a second time.
- What needs you is told as for WeChat. Signed out while somebody is covered, you hear of it once.

## Slack

**Beta: this has not run with a real Slack workspace yet.** [Connect Slack](platforms.md#slack) in the app under **Settings > Connections**, or with `shikigami slack connect`, using an app that you create in your own workspace for yourself alone. The on-call tab then has a part for Slack, with its own coverage. An error there does not touch the other chat apps.

- **It starts on trial**, as in DingTalk: drafts are shown and nothing is sent until you choose **Answer for real** in that part, or run `shikigami slack oncall trial off`.
- **Direct chats**: `shikigami slack oncall cover <name>` and `take back <name>`. `cover all` answers only where you have written before. A question in a thread is answered in that thread. A reply in a thread does not count as the answer to a follow-up.
- **Channels, if you want them**: only messages that mention you are answered, in their thread, and what others write in that thread afterwards. `@here` and `@channel` do not count, nor do messages from bots. Choose channels under **Chats**, or run `shikigami slack oncall cover group <channel>`; `cover all` does not include them. The Slack app needs [more permissions](platforms.md#slack) for this. Where a session waits in a thread, that thread is the session's. Without an App-Level Token a channel is looked at once a minute, with one every ten minutes besides the events.
- **When you write yourself, it stands back** for five minutes. Messages that a program writes in the other person's name are left to you, and bots are not covered.
- **Before each reply** it reads the chat again. When Slack gives no answer to a send, the chat's history decides, and nothing is sent a second time. With another account it starts over on standby and on trial.
- **Events are checked.** With an App-Level Token messages arrive at once. All chats are still looked at about every ten minutes. If one had a message that no event told of, on-call reads by the clock from then on and says so.
- **If Slack rations reading** to 15 messages a minute, answers can take some minutes. It reads back to where it stopped before it answers. If that is too far, it tells you to look at the chat yourself.
- Messages of covered chats go to the AI that writes the replies, as in every chat app. Ask your workspace's admin if you are not sure that this is allowed.

## Telegram

**Beta: nobody has run this with a real Telegram account yet.** Read [what Telegram's terms say and what the sign-in means](platforms.md#telegram) first, then press **Connect** in the app under **Settings > Connections**, or run `shikigami telegram connect`. It is off until you do. The on-call tab then has a part for Telegram, with its own coverage. An error there does not touch the other chat apps.

- **It starts on trial**, as in Slack: drafts are shown and nothing is sent until you choose **Answer for real** in that part, or run `shikigami telegram oncall trial off`.
- **Direct chats**: `shikigami telegram oncall cover <name>` and `take back <name>`; `@username` works too. `cover all` answers only where you have written before. Bots, channels that only broadcast, and the chat with Telegram's login codes are never covered.
- **Groups, one by one**: `shikigami telegram oncall cover group <name>`. Shikigami asks Telegram only for messages that mention you or reply to you, and for your own; it does not read the rest. The answer quotes the message it is for. `cover all` does not include groups. When Telegram turns a small group into a large one, the group gets another id: choose it again.
- **When you write yourself, it stands back** for five minutes.
- **Before each reply** it reads the chat again. When Telegram gives no answer to a send, the chat's history decides, and nothing is sent a second time. With another account it starts over on standby and on trial.
- **When Telegram asks for fewer requests**, on-call waits as long as it says and goes on by itself.
- **Signed out**, for example because you ended the session under Devices, on-call stops there and you hear of it once.
- Without Lark, what needs you goes to Saved Messages. Answer it in the app or with `shikigami oncall answer`: what is written there is not read.
- People in Telegram are treated as private until you move them to work on their card, and what is open there is not listed in the daily report.
- Messages of covered chats go to the AI that writes the replies, as in every chat app. Telegram's terms ask for the consent of those concerned.

## WhatsApp

**Beta: this has not run with a real account yet.** WhatsApp does not allow unofficial programs, so your account may be restricted. [Connect WhatsApp](platforms.md#whatsapp) in the app under **Settings > Connections**, or with `shikigami whatsapp connect`. The on-call tab then has a part for it with its own coverage, and trouble there does not touch the other apps.

- **It starts on trial**: drafts are shown and nothing is sent until you choose **Answer for real** in that part, or run `shikigami whatsapp oncall trial off`.
- **Direct chats**: `shikigami whatsapp oncall cover <name>` and `take back <name>`. `cover all` answers only people you have talked with.
- **Groups** are chosen one by one, under **Chats** or with `shikigami whatsapp oncall cover group <group>`. `cover all` leaves them out.
- **A pace**, to spare your account: 3 to 8 seconds between messages, 20 an hour and 100 a day at most, and the same text to at most 3 chats a day. It counts together with what sessions send. A reply over that is not sent, also not later. You get a notice with its text, and that chat waits for you.
- **Before each reply** it reads the chat again. A send without a clear answer is never repeated. With another account it starts over on standby and on trial.
- **The rest as in the other apps**: `shikigami whatsapp oncall followup` asks somebody later (numbers begin with h), `away` notes a leave, `style` learns how you write to people you chose.
- **Not there**: pictures and voice messages are not read, and requests cannot be answered in your chat with yourself. The daily report leaves out what is open in WhatsApp, as it may be private life.

## On-call in the Claude Code status bar

[claude-statusbar](https://github.com/leeguooooo/claude-code-usage-bar), in a version that supports Shikigami, shows in every Claude Code session the chats that this session has in hand, three by name and the rest as a number, and a link that pauses everything or resumes it. Cmd-click a chat to open it, or the first word to open the on-call tab. A session without chats shows none, and no session shows those of another. WeChat, DingTalk and Telegram come to the front without the chat, since they have no links to one. A status bar from before that shows how many people and groups on-call covers in all.

The links need macOS and a terminal that opens links, such as Rex. For them the service puts a small app, `~/Applications/Shikigami Links.app`, on Macs where the status bar is installed. Up to 0.31 it was called `Shikigami.app`, which is now the name of the Mac app; the service moves it. `oncall uninstall` removes it. Any web page can open such a link, so the one that pauses or resumes carries a code that stops working as soon as the state changes, and that of a chat one that ends when the session no longer has it. Neither the name nor the ID of a chat is in a link. Covering all chats is not offered there.

Other tools can read the same summary. It has no chat names unless `chats` is added after `bar`, and exits with 1 when on-call is not installed:

```sh
shikigami oncall bar --json
```

## A session for each chat you hand over

On-call answers messages that arrive after the hand-over. For what was already waiting, handing over one person or group also opens a session in a Rex tab named after the chat: Codex or Claude Code, whichever you chose under **Settings > AI and replies**, else Claude Code, or Codex when that is not installed. The tab is in the Rex window where you typed last, and does not take the place of the one you look at. It reads the recent messages, checks the facts and gives you a draft for each open item. It may look things up, run tests and change code on a branch of its own. It is told to send nothing and change nothing else until you agree in that session. That is an instruction, not an access control, so your agent's own permission settings still matter.

Replies you agree to go out with `shikigami oncall say`, so on-call keeps covering the chat. The session of a WeChat group does not wait for you: it answers by the rules above and asks you only what you have to decide. Covering all chats and drills open no sessions. Without Rex none open.

When its tab was closed, the chat opens again with the same conversation. After you chose the other AI, it gets a new session the next time it opens; one that is still open stays as it is. A session of Codex can be woken once its first turn has begun, a few seconds after it opened. Codex sessions are not [put away](sessions.md#put-away).

### A new session receives, an old one knows

When the session of a chat is woken, Shikigami compares the message with your other sessions: their project, the name of their tab and what they did last. It names at most two that may know. The session asks them for facts, decides itself what is said outside, and keeps internal things in. Open sessions come first, and of two that fit the one used last. Only if none of them fits, one closed within the last two weeks is named; it opens in the background and your screen stays as it is. If nobody knows, the session looks it up, and then asks you. All of this is compared on this Mac.

Sessions start in the directory on-call was installed from. To use another project, run `shikigami oncall project ~/code/app`.

Claude Code asks in a folder it does not know whether to trust it, and a session would wait there while you are away. Where the project is trusted, nothing changes. Where it is not, confirm it once with the button in the app. Until then, and where on-call has no project, sessions for chats can start in `~/.shikigami/desk`, which you confirm the same way: they are told to read the project's `CLAUDE.md` first and keep what it forbids or wants asked. If a session waits at the question all the same, you get a notification that opens its tab. Shikigami never answers the question for you.

Codex checks folders and hooks separately. When Shikigami opens a Rex tab for a chat and Codex waits for a trust decision, a notification takes you to that tab. You decide what to trust.

## When on-call is not sure

In a direct chat some things only you can say: a permission, your opinion, your plans. The same goes for a fact that on-call does not have, and for something you are asked to do. On-call then sends nothing, also no "Let me check and get back to you", and tells you what they want and why it left that to you. If the chat has a session, that looks up what it can first and shows you a reply. Until you answer, the other person hears nothing. If you want them to get a short line first in some chat, tell the chat's session "in this chat, say first that I will get back to them", or run `shikigami oncall note <chat> 'Say first that I will get back to them'` (`shikigami wechat|dingtalk|slack|telegram|whatsapp oncall note` for those apps). An empty text takes the note away. Reply to that message with what to say. On-call writes it, sends it and tells you. 👍 means yes to them, 👎 means no answer is needed.

- If you go to the chat yourself, the matter is closed and nothing is sent for you.
- Your answer goes through the same checks of account, recipient and style. After three drafts that fail, or 30 minutes, you are asked to answer yourself.
- Between 23:00 and 8:00 the question waits for the morning.
- **What a colleague's AI writes in a direct chat is yours alone.** When the message is marked, or Lark says that an AI sent it, on-call says nothing and tells you: anything it wrote could be taken for your decision. This is only about those messages. What the person writes after them is answered as always.
- **Requests without a mark** are judged by the model that writes the drafts. Where you are asked to agree or to choose, on-call sends nothing and tells you. It never agrees or chooses for you. The model can be wrong. People you trust are the exception: on-call may still agree with them.
- When somebody seriously asks whether an AI is writing, or sends a picture, on-call says nothing and tells you.

## When a group's agent is gone

When a Claude Code session in Rex follows a [Party group](party.md), Shikigami keeps the two together:

| What happened | What Shikigami does |
| --- | --- |
| `/clear`, or Claude Code started again in the same tab and directory | The group moves to the new session with its settings, except `party trust`. |
| Rex or the Mac restarted | If the session is not back after about three minutes, it opens again with the same options and the same conversation. Paused groups stay closed. |
| You closed the session | Nothing opens by itself as long as nobody waits for an answer. The group gets a **Reopen** button on the on-call tab, which continues the same conversation. |

Switching to an older conversation with `/resume` does not move the group. A session started with an option Shikigami does not know is not reopened, and has no button.

When somebody then writes something that waits for an answer (in a group: an @-mention, a reply to you, or a question where the session follows every message; in a direct chat: anything but "got it"), on-call deals with it a few minutes after the session was closed:

1. The same session is opened again and told what came.
2. If that is not possible, a session of the same project that is running takes over, with the settings of the group, except `party trust`.
3. If there is none either, you get one message in your self-chat, not at night: who waits, in which chat, what they wrote and when, and what the session was working on. 🔥 hands the chat to the session it names, or looks again once you have opened one. 👋 leaves the chat to you, and you are not reminded of it again.

Chats that you paused and those that on-call answers itself are left alone. The check needs the on-call service installed. It also runs on standby and does not turn on automatic replies. Sessions on other computers are not checked.

## Send a private message to yourself

| Message | Effect |
| --- | --- |
| `Shikigami cover Alex` | Cover one direct chat by exact contact name. |
| `Shikigami cover group Login QA` | Add an existing group by exact title. |
| `Shikigami cover all` | Replace the selection with Lark-wide discovery, including new conversations. |
| `Shikigami take back group Login QA` | Leave that group to you while continuing elsewhere. |
| `Shikigami status` | Show scope and conversations awaiting you. |
| `Shikigami take back` | End coverage and return a short handoff report. |

Chinese examples include `式神 接管小林`, `式神 接管群 登录联调`, `式神 接管整个 IM`, `式神 接管状态` and `式神 我回来了`. The same phrases work after `shikigami oncall` in a terminal. Only commands from your own private self-chat control the receiver. Wait for confirmation before leaving: it takes a few seconds, or about 20 when that chat was quiet for an hour. A tap on a menu older than an hour takes as long.

Write in a covered conversation yourself and on-call keeps quiet in just that one. The receiver checks for new activity before sending, cancels a pending draft when you step in and goes on five minutes after your last message. A send already in transit can still arrive. To hand all conversations back from a terminal, run `shikigami oncall off`. To remove the login item, run `shikigami oncall uninstall`.

## Say that an AI wrote it

There are two ways to have messages sent for you. Choose in the Mac app under **Settings > AI and replies > Messages an AI sends for me**; without a choice there is no mark.

- **Marked, told apart**: a message starts with "[sent by AI]", or "[sent by AI, approved by me]" when you said yes to that text. The AI does not claim that you did something, and may say that a thing is yours to decide.
- **No mark, it is you**: the AI writes in the first person and in your voice, and goes on from what you said last. It never says that it will ask you.

On-call drafts, follow-ups and the sessions that follow a chat write by the setting of that chat. The words of the mark follow the language of the message (Chinese, English, Japanese, Spanish). A change holds from the next message on and can be undone.

- **Exceptions**: one person on their card on the **People** page, one chat under **Chats**, "…", **How to reply…**, on a phone too. Both can follow the general setting, have the mark, or not. A group's own setting comes before everything else. In a direct chat it is the same setting as on the person's card. Somebody's setting counts for direct chats and all their linked accounts.
- **By message**: write to yourself in Lark "Use AI marks", "Don't add AI marks", "No AI mark for Alex". The answer says what changed, and "undo" takes it back. The name has to be written in full.
- **What is covered**: on-call replies, messages you approved, follow-ups, first messages, groups that sessions follow, and what a session sends with `shikigami` in Lark, WeChat, DingTalk, Slack, Telegram, WhatsApp, X and by mail, and drafted replies on Douyin. What you type yourself is never marked, also a Douyin draft that you changed.
- **What is not**: a picture, file or card has no text to put it in front of. Where the mark is wanted, `shikigami` refuses one by itself if text fits into the same message: pictures, files and cards in Lark, pictures and cards in DingTalk. What stands alone goes out unmarked, and the session is told to add a line: pictures and files in WeChat, files, contacts and invitations in DingTalk, voice messages and shares in Lark. It also sends nothing when some people or chats have their own setting and it cannot tell whom the message goes to. A session that calls `lark-cli` or another tool directly goes past Shikigami.
- The program adds the mark, not the model, once, where the message leaves. It is taken off again before Shikigami reads your messages, so it is not learned as your way of writing.

Either way, money, access and promises are still put to you first. When somebody seriously asks whether an AI is writing, drafts are told not to deny it and to leave the answer to you. A text that denies it in the usual phrases is not sent.

## See who is covered

Forgot the commands? Send just `Shikigami` or `式神` to yourself for the current scope and a short menu. You can also ask `Shikigami who are you covering?` or `式神现在接管了哪些群？`. Questions only display information.

Send a status request to yourself in Lark, or run `shikigami oncall status` for JSON. The `coverage` object separates direct chats, groups, chats back with you, items awaiting review and independent Party or reply listeners. A conversation with both listeners appears once. A listener keeps its own routing even when on-call coverage is off. During global coverage, speaking yourself pauses the Party route in that group. Use `shikigami lark party resume oc_example` to restore it. An explicit per-chat exclusion takes precedence until you re-enable that chat, or tell the session that follows the group to go on. Under global coverage the names are conversations discovered since activation. New chats can still arrive. For long lists ask for the next page with `Shikigami status 2`.

| Language | Help | Status | Cover a group | Cover all | Take back |
| --- | --- | --- | --- | --- | --- |
| English | Shikigami help | Shikigami status | Shikigami cover group QA | Shikigami cover all | Shikigami take back |
| 中文 | 式神 帮助 | 式神 状态 | 式神 接管群 QA | 式神 接管整个 IM | 式神 我回来了 |
| 日本語 | Shikigami ヘルプ | Shikigami 状況 | Shikigami 対応 グループ QA | Shikigami 対応 すべて | Shikigami 解除 |
| Español | Shikigami ayuda | Shikigami estado | Shikigami cubrir grupo QA | Shikigami cubrir todo | Shikigami retomar |

Control replies use the language of the command. The latest recognized self-chat command also sets the language for review alerts. Contact and group names keep their original spelling. When drafting a reply to a colleague, the model is asked to follow the sender’s language independently.

## Scope and operating limits

- This is **live automatic messaging** from your account. Use only with conversations whose contents you are authorized to process with your model. 
- Drafts, learning from chats, follow-ups, mail and replies on Douyin are done by an AI you already have, in a confined run. It gets the prompt and gives back text. It cannot run commands, change files or use the network, and does not load your MCP servers, hooks, skills or `AGENTS.md`. The model and the login you use there apply. With Codex, the login has to be in `~/.codex/auth.json`, which is the default; one in the keychain cannot be used.
- You need not say which AI. Shikigami looks for Codex, Claude Code, OpenCode, Pi and (on Mac) Antigravity CLI, then for Ollama, LM Studio and magpie if they are running, takes the first that works and does not change it by itself. Before the first learning the app lists what it found and lets you choose; later, change it under **Settings > AI and replies**. magpie passes the text on to the model you choose, which may be elsewhere.
- <a id="agy"></a>On Mac, you can use **Antigravity CLI (agy)**. Install agy, sign in separately under **Settings > AI and replies**, then refresh. Replies use the default model of the dedicated agy profile. Shikigami keeps this login in a dedicated home (`~/.shikigami/oncall/agy` by default), where agy may also keep conversations. Leave that home free of plugins, hooks and MCP servers. This choice covers drafts and other background AI requests. Work sessions follow the usual selection rules. The dedicated agent excludes default tools, including web search. Strict mode alone still allowed web search in tests with agy 1.6.7. One-off conversations are cleaned in the background by ID. Later runs check daily for conversations of the dedicated agent that have been idle for two days. Start on trial in a test chat.
- <a id="models"></a>**Three choices of AI and model** stand together under Settings > AI and replies: for replies, for sorting, and for replies when the allowance is used up. Each has its own model. The list comes from the program itself (Claude Code, Codex, OpenCode, Pi, agy) and shows what your account has, with a word on how strong or quick each is; older models are left out. Without a choice, replies use the model set in that program, and its name is shown. A Codex model you pick runs with medium effort. If your account cannot use a picked model, the usual one does the work, you are told once, and it is tried again a day later. Sessions that are opened for you keep the model of their own program.
- The first pass over your chats, the daily report, the dates and going through mail use a smaller model, to save your allowance: GPT-6.1 Terra with Codex, Haiku with Claude Code, Gemini Helium (Low) with agy. Drafts that come with the mail list are written by it too; replies in chats, learning from new messages and follow-ups keep your model. It also says [whose a direct Lark message is](lark.md#who-gets-an-answer) when no rule does. A message with a deadline in which the small model finds nothing is read once more by yours. Now and then it notes a matter that waits for somebody as one that goes on. Choose another AI or model under **AI for sorting**. If your account may not use the small model, yours does the work. Other providers are unaffected. With Codex and Claude Code, the switch is also skipped if Shikigami detects a small model in your settings.
- **Used today** in Settings > AI and replies says roughly how many tokens Shikigami used by asking the AI in the background, and which feature took most. Press it for the last seven days by feature. Only what it asks by itself is counted: sessions that it opens or wakes are not, nor are tokens that came out of the cache. Where the AI does not say what it used, or was stopped halfway, it says so and does not guess. The record holds the time, the feature, the AI, the model and the tokens, no text of a chat and no name. It stays in `~/.shikigami/oncall/ai-use` for seven days and is sent nowhere.
- With a personal ChatGPT account, whether chats may be used for training goes by the setting in your ChatGPT account.
- The command lines of Grok and Gemini are not used for now: Grok still loads your skills and instructions with its tools off, and Gemini has not been tried.
- **A second AI for when the allowance is used up.** In the app, **For replies when the allowance is used up** under Settings > AI and replies says **Wait** until you choose one. From then on, replies that on-call cannot write for want of allowance are written by that one. After half an hour the first is tried again, and takes over once it can; you are told of both changes. **What is said in the chats goes to the second one during that time.** To keep a chat from it, switch it off under **How to reply** in that chat. If the second one is signed out or has no allowance either, the chat waits as before. This is only for replies that on-call writes by itself: drafts you ask for, People, the daily report and follow-ups wait for the first, and WeCom and Douyin do not change over yet.
- When your AI allowance is used up, the chat waits for your review and you are told once. The same message is tried again every ten minutes and a new one at once, so replies go on by themselves when the allowance resets. A message older than half an hour is not answered late: it is left to you.
- After ten messages within an hour in one chat, or the number set for it, on-call stops there and tells you until when, once a day for each chat. Then it goes on by itself with the last messages, ten at most and none older than half an hour. If you have answered meanwhile, it stays out as usual. A message that may have gone out counts, one that did not go out does not.
- If the chosen AI is too old for that, on-call writes no drafts. The chat waits for your review, and Lark and the app say why. Upgrade it, or choose another, to go on.
- A confined run cannot read project files. When on-call stands in for a session in a group, it answers from the chat and from what you have confirmed, and leaves the rest to you.
- Full coverage uses Lark message search with overlapping time windows. Search visibility, indexing delays, service quotas and connectivity affect delivery. Existing [Party groups](party.md#transferring-a-group) take priority, with global fallback for offline local owners. Independent watches keep their own routing. Separate foreground cover commands should be stopped before starting service coverage.
- The receiver handles new text and rich text, with up to three draft runs and a limit per chat in a rolling hour, ten unless you [choose otherwise](#how-freely-it-answers). A model can choose silence. Pictures, files and voice messages cannot be read: in a direct chat you get a Lark message to look yourself, in a group it is only noted, and later messages are handled as usual. A draft that fails the checks, ambiguous delivery and other review cases pause that chat for owner attention, and the on-call tab shows the reason. A handoff report contains up to twelve recent chat statuses. Inspect the original conversation for details.
- If it is not certain that a reply went out, on-call looks for it in the chat for two minutes before it asks you. For half an hour after that it looks once a minute, and goes on by itself when the reply turns up or you have written there yourself. That reply never goes out a second time.
- When reading messages gets stuck and nothing moves for ten minutes, the service starts itself again and goes on within seconds. `stuck` in `shikigami oncall status` says at which step it last stood. **Start on-call** in the app does the same at once.
- The service remembers for a minute who is logged in to Lark, for reading only. Before every message it asks again, and with another account nothing is sent.
- No application registration, second computer or separate worker account is required. The service cannot operate during sleep, a closed-lid suspension, logout or expired authentication. It does not guarantee an incident resolution, run deployments, or page a second person.
- **For a slow Mac**, run `shikigami doctor --rex` once. It skips account and task checks even with a task worker configured. Keep just the JSON line. Leave out logs and process screenshots. The check does not start or restart Rex, sample processes, monitor the machine or upload results.
- **One CPU snapshot on macOS.** `shikigami doctor --rex --cpu` reads CPU once before checking Rex. `cpu` shows family totals and `topCpu` lists up to three individual processes with positive CPU usage, highest first. One core is 100. Only Rex, tccd, Claude, Codex and Shikigami are named. Others appear as `other`. Unavailable readings are `null`. No process IDs, paths or stack traces are included.
- **Overnight stalls on macOS.** Run `shikigami doctor --rex --watch 720` in a terminal and leave it open for up to 12 hours. Ctrl+C stops the check. Once a minute the report records versions, Rex status, attribution category and uptime, elapsed minutes and CPU totals for Rex, tccd, Claude, Codex, Shikigami and the system. One core counts as 100. Missing minutes during sleep or a stall are gaps, not zeroes. The report stays in `~/.cache/shikigami/rex-health-*.jsonl` (or under XDG_CACHE_HOME). Nothing is uploaded. Delete the report when finished. Comparing timing cannot establish causation.
  - `shikigami`, `installedApp`, `macOS` and `rex` give the versions of the CLI, the app in a standard installation folder, the OS and the responding server. Missing values are `null`. A `status` of `timeout` means the query timed out. With `unavailable` there was no usable status. Neither proves a hang.
  - Compare `uptimeMinutes` (whole minutes) with the time since the update. A substantially longer uptime means the server was already running before the update. After a restart you can only check the new server.
  - `attribution` reports which program macOS holds responsible for Rex permissions. Values are `self`, `shikigami`, `other` and `unknown`. This cannot identify who started Rex or explain high CPU usage. If it says `shikigami`, save your work and wait for all sessions to end before manually restarting the Rex server. Check the attribution again and see whether the slowdown recurs.
- `shikigami doctor` says why on-call does not answer: whether the service runs, which chat apps are signed in, whether it is paused or only writes drafts, and whether the AI works, each with a command that helps. On a Mac with Rex it also says since when the Rex server runs and in whose name macOS asks for permissions there, for reports of a slow or stuck Mac. It repairs nothing, and its output has no names, chats or accounts, so it can go into an issue as it is. It also lists the last errors in the app of the past week: when, at what and the code. The reasons are in `~/.shikigami/oncall/app.log`, which only you can read and which stays under 64 KB.
- `shikigami oncall status` shows the last poll, heartbeat, active scope, held chats, recent events and healthy minutes observed in the past 24 hours. A healthy minute means at least one successful control check with a recent poll. It does not prove a message was delivered in that minute. Local records are under `~/.shikigami/oncall`. Event metadata expires after seven days. Prompts are deleted when a run ends, its files within a day or so of the next run, and conversations that may be continued after two days. Your model provider keeps its own history.

## Rehearse with a second account

```sh
shikigami oncall install drill ou_test_contact oc_direct_chat oc_two_person_group
```

During a drill, even `cover all` uses a sender filter and only permits the two specified conversations. Before drafting or sending to the test group the receiver checks both people and rejects additional members or bots. Test a direct question, a group question, a manual reply during drafting, a follow-up and a restart. Verify delivery on the other account. End with `take back`. To leave drill mode, run the ordinary install command and confirm standby before choosing a live scope.
