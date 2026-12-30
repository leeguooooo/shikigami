# On call from one Mac

English · [简体中文](oncall.zh-CN.md)

On-call answers your chats from your own account while you are away. Until you choose a chat it only stands by and answers nobody.

**New here?** [Install Shikigami](../README.md#quick-start), open the Mac app and press **Start**. It goes through the rest with you, and you can skip to [The Mac app](#the-mac-app). What follows is for setting it up from a terminal. **You do not need Lark**: any one of Lark, WeChat, DingTalk, Slack, Telegram and WhatsApp is enough, see [Without Lark](#without-lark).

## Set it up from a terminal

If you already have the macOS service installed, **do not reinstall the login item**. It [updates itself](guide.md#installing-and-updating). The installer refreshes matching running processes and preserves the current scope. Check `shikigami lark status --json` and `shikigami oncall status` after upgrading. Custom service managers can set `SHIKIGAMI_REFRESH=0` and restart their own processes. Versions before v0.4.0 lack automatic group fallback: run `shikigami upgrade`, or before v0.2.0 the installer.

With Lark: after signing into Lark CLI and an AI (Codex, Claude Code, OpenCode or Pi; Ollama, LM Studio and magpie work too), run the following once from a trusted Git checkout on your Mac. Installing or upgrading the binary alone never enables automatic replies.

```sh
shikigami oncall install
```

<a id="without-lark"></a>**Without Lark:** run `shikigami oncall prepare`. It lists how to connect each chat app, and one is enough. No Lark account is needed. It starts without any chat app too, if you only use sessions and mail. For WeChat, install wechat-use and sign in to its WeChat first, then cover a chat with `shikigami wechat oncall cover <name>`. The Mac app tells you what needs you, and away from the Mac it goes to [your own chat](#without-lark-your-own-chat). To add Lark later, run `install` as above: WeChat coverage and open requests stay. `shikigami oncall apps` lists each chat app and whether it is installed and signed in.

**From the command line alone** (without the app, or on Windows): without Lark, commands such as `shikigami oncall cover Owen`, `followup`, `away` and `trial` go to the chat app that is connected. With several, and when it is not clear which one is meant, the commands to choose from are listed. Nothing is guessed.
- `shikigami oncall pause` stops the answering in every chat app, `shikigami oncall resume` goes on. A session may pause for you. To resume, you must have typed in that session within the last half hour, or run it in your own terminal.
- `shikigami oncall answer` shows the requests of your sessions one by one, to answer in your own terminal: `y` yes, `n` no, Enter for later, or a sentence. A session cannot answer for you.

macOS may tell you that `shikigami` can run in the background. That is this service, and it has the same name in System Settings > General > Login Items & Extensions.

Keep the Mac awake, signed in and online. Sign into Lark CLI as yourself and send a note to yourself once so the conversation exists. Chinese replies require stop-slop. External conversations also require lark-use (formerly lark-cli-ext) and the matching Lark account in Chrome. On macOS Rex runs the receiver in your user session when available. The login item watches the receiver. Reinstalling puts it back on standby.

## Homebrew

```sh
brew install --adopt leeguooooo/tap/shikigami leeguooooo/tap/shikigami-app
```

This installs the command and the Mac app. On Linux run `brew install leeguooooo/tap/shikigami`. Name both: Homebrew trusts only what you name from a tap that is not its own, and asks about each. If the app is there already, `--adopt` hands it to Homebrew as it is; without it Homebrew stops with an error.

About once a month Homebrew cleans up after an installation. That can take minutes, and it removes packages that came along with others and are no longer needed. This is Homebrew's own habit and concerns all your packages. Put `HOMEBREW_NO_INSTALL_CLEANUP=1` before the command to leave it out this time. Updates by Shikigami never do it.

- **Updates.** Shikigami keeps itself up to date through Homebrew: only this package, without questions or a password. The tap follows a release within about an hour; until then nothing is reported as failed. `brew pin shikigami` or `shikigami upgrade --auto off` stops it. If you run `brew upgrade` yourself, the services move to the new version within a few minutes, or at once with `shikigami upgrade`. The app updates itself.
- **Moving from the installer.** Run `shikigami upgrade --brew`, or press the button under Updates in the app's settings. Homebrew's copy is installed and checked first. Then `~/.local/bin/shikigami` becomes a link to it, so login items and hooks stay right, and on-call restarts once. Settings and covered chats are not touched. If a step fails, the program you had goes on. Nobody has to move.
- **Two copies.** On-call runs the one in its login item, and the app uses the same one. Each updates in its own way. Shikigami mentions it once.
- **Uninstalling.** First `shikigami oncall uninstall`, then `brew uninstall --cask shikigami-app` and `brew uninstall --formula shikigami`. If you forget the first, on-call notices after ten minutes, tells you, and removes its login item and hooks. If the Mac was off all that time, a login item that starts nothing stays in `~/Library/LaunchAgents`; it can be deleted. Chats, records and settings stay in `~/.shikigami` and `~/.ocs/lark`, also with `--zap`, which removes only what the app stored. After installing again, `shikigami oncall prepare` goes on where it stopped. If you used WeChat, also uninstall wechat-use on the app's **Tools** page, and move the second WeChat, the one with `wechat-use` in its name, from `~/Applications` to the Trash.

## Windows

A trial version. It was tested on GitHub's Windows computers with a made-up Lark and a made-up AI, and not yet for days on somebody's own computer.

You need Claude Code, signed in, or Ollama, LM Studio or magpie. With Lark you also need `lark-cli.exe`, signed in. Chinese replies also need `stop-slop.exe`, which the installer and updates bring along if there is none: without it they are written but wait for you. Then run `shikigami oncall install`, or `shikigami oncall prepare` if you have no Lark, in a project or anywhere else. Administrator rights are not needed.

**Without Lark** you can connect Slack (`shikigami slack connect`), Telegram (`shikigami telegram connect`) or DingTalk (install `dws.exe`, then `dws auth login`). After that everything is done in a terminal: `shikigami oncall cover Owen`, `status`, `pause`, `resume`, and `answer` for the requests of your sessions. A session can run these for you, except `answer`, which is yours alone. **Nobody has tried these three on Windows yet**: the automatic test only makes sure that on-call starts there without Lark. WeChat and WhatsApp cannot be connected on Windows yet. Please say how it went in [#220](https://github.com/leeguooooo/shikigami/issues/220), without names or chats.

It runs as a task of yours in the Task Scheduler while you are signed in, without a window. If it ends, it is started again within seconds. Updates replace it while it runs. Nothing is answered while the computer sleeps. `shikigami oncall uninstall` removes the task. What went wrong is in `~\.shikigami\oncall\error.log`.

Not there yet: Codex for drafts, sessions woken by replies and groups followed by a session, the Rex tab, WeChat, and messages to external groups. Of the app there is a [trial to download](../app/README.md#windows). It is not signed, so Windows warns about it, and it can look at on-call and not change it. With Lark, requests of sessions come to you there. Without it, `shikigami oncall answer` shows them, and [your own chat](#without-lark-your-own-chat) reminds you.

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

The on-call service runs in a Rex tab named in your language. The tab shows the running version, whether it works, what it covers, which groups a session follows and its recent replies. If you close it, the service opens it again.

The buttons at the top cover all chats, pause everything, resume, or let you pick a recent person or group. Anything that starts replies in a new place asks you to confirm first.

Each chat has its own state:

| State | Meaning | Back again |
| --- | --- | --- |
| 🟢 | Covered, or followed by its session. | |
| ⚪ You switched it off | No AI gets in: no replies, and no session may read along or send. | **Resume** |
| Back with you | You wrote in the chat yourself. | By itself five minutes after your last message, or **Resume** |

**When you write in a chat yourself**, on-call keeps quiet there for five minutes, counted from your last message, and then goes on. It answers what came in after your last message, and says nothing when there is nothing new. The tab and the app say when it goes on. To keep the chat to yourself for longer, switch it off.

**A chat you switch off is shut for AI until you switch it on again.** On-call answers nothing there. Any session that tries to wait for answers, take the chat over, or send there is refused, whatever options it adds. Scheduled follow-ups and drafts for the chat are dropped, and the sessions that were in it are told once. A session cannot open it again: you do that in the app, on the tab, in the Lark menu or in your own terminal. The chat stays in the list so that you find it. To shut one that no AI has touched yet, pick **Keep AI out** in its “…” menu in the app. This holds in every chat app and for every account. It covers what goes through Shikigami, not another tool that a session might use on its own.

Messages that arrive during **Pause everything** or while a chat is off are not answered later, and nobody is told of them. **Pause everything** is for now: it also stops the groups that sessions follow, and resuming brings back the same chats. What you switched off stays off. Stopping "cover all" goes back to the chats you had chosen before it. **Stop following** a group only takes its session off it: you stay in the group and the session stays open.

You can say how a chat should be answered, for example "only banter, joke back". Tell the chat's session, which passes it on with `shikigami oncall note <chat> '<text>'` (`shikigami wechat oncall note` for WeChat). The tab shows it as 📝 beside the name. It stays while the chat is off and when you write in the chat yourself. When on-call leaves a message without an answer, the tab says why. If the other side of a direct chat may still be waiting, it wakes the chat's session. With no session running, you get a message in Lark.

### Trial: see the replies before they go out

**Trial** on the tab makes on-call write its replies without sending them. Lark and WeChat each have their own. What you answer yourself within 30 minutes is shown beside the draft, with a count of who answered what over 7 days. During a trial:

- Nothing is sent, and no session is opened for a newly covered chat. You answer as usual, and doing so does not hand the chat back.
- Groups that a session follows go on as before. On-call does not stand in for a session that is gone.
- Drafts that the reply checks would have stopped are marked.
- At most 10 drafts are started per chat and hour. Drafts and answers stay on this Mac and are deleted after 7 days.

**Answer for real** ends it, after you confirm. The same chats stay covered, from that moment on. `shikigami oncall trial` (or `shikigami wechat|dingtalk|slack|telegram|whatsapp oncall trial`) prints the comparison for an agent, `trial on` and `trial off` switch.

On a group that a session follows, **Show me first** makes every message of that session wait for your yes ([details](party.md)).

Two more buttons beside a chat take you there:

- **Session** opens the agent: the tab of the session that follows a group, or the [session for a covered chat](#a-session-for-each-chat-you-hand-over). If that one is closed, it opens again with its conversation.
- **Lark** opens the chat in the Lark app. When you write there, on-call keeps quiet for five minutes.

Switching to a tab in another Rex session needs Remote Control, in Rex Settings > General > Client Info.

## The Mac app

The [app](../app/README.md) has the switches of the on-call tab in a window and in the menu bar. It is a second way in: the service and the tab work without it. It needs macOS 13. [Install it](../app/README.md#install-and-update) apart from `shikigami`; it then updates itself.

The app starts `shikigami oncall app` and talks to it over a pipe, one JSON per line. Shikigami decides what needs your yes. It hands the app a question with an ID, and does nothing until the app returns that ID. The ID works once and for two minutes. It is void when anything else changes the coverage, when another question is asked, or when Shikigami is upgraded. The app also says which language it speaks, and what Shikigami tells it follows that; the on-call tab and Lark keep their own.

**The first use starts in the app.** On a Mac without Shikigami, open the app and press **Start**. The command comes with the app, which puts it into `~/.local/bin` without a network; an app from Homebrew has Homebrew install it. Then the service runs in the background. It does not run from inside the app, so you can move or delete the app. Then you choose a chat app, an AI and the chats, and on-call begins.

- **Recommended with it** comes first: programs that go well with Shikigami and are not on this Mac yet, with what each is for and about how large it is. One press installs all that are ticked. Listed are Rex, chrome-use and ocs, the program for each chat app found on the Mac (all of them when none is found), stop-slop if the app speaks Chinese, and an AI only if there is none. What does not run on this computer is left out.
- They come from their own makers: Rex, lark-cli and dws are installed only with the right signature, downloads from GitHub only with the published checksum, and Codex and Claude Code by their own installers. Nothing that is there already is replaced. By installing Rex you accept [its terms](https://www.superlogical.com/terms). wechat-use is not ticked, because of its risk and its activation code.
- If one fails, the others go on; the page says which and why, and you can try again. You can skip the step: the **Tools** page shows what is still missing, and `shikigami recommend` lists it in a terminal, also on Windows and Linux. `shikigami recommend install` installs what is ticked, `shikigami recommend install rex` only that one.
- **Rex** comes first in the list. Where it can be installed and is not, the overview and the top of the **Sessions** page offer it too, until you press **No, thanks** once. What needs it, such as opening the session of a covered chat or having a mail worked on, then asks whether to install Rex and goes on afterwards. After a no, or on a Mac that cannot run Rex, it opens the Mac's own terminal instead. An agent may mention it once on a computer (`shikigami recommend offer`) and does not install it. If on-call was set up before Rex, it moves into a tab of Rex by itself within a few minutes, when nothing is being written or sent. If Rex does not open the tab, on-call goes on without it and tries again after an hour.
- You sign in, scan codes and allow permissions yourself. An AI that is installed but signed out has a button that opens its sign-in in Terminal.
- Lark is connected in a window of the app. Its command line comes from Lark's own GitHub releases, and its checksum and Lark's signature are checked. Then you agree twice on Lark's pages, in the browser or by scanning a code with Lark on your phone: to create an app of your own, and to let it read and send messages as you. The window goes on by itself.
- If you choose WeChat, the page first says what it takes and what the risk is. The guide opens once you tick that you know it.
- New users get drafts first: a chat app that was just connected only writes drafts and sends nothing. After you switch to **Answer for me**, your choice stays.
- You can close the window halfway and go on from there. Whoever set on-call up with the command sees none of this, and their trial switch is left alone.

**The assistant.** It has a page in the sidebar of the Mac app and a tab on a phone, with the same conversation in both. Say it in a sentence: who is waiting for me, who is covered, stop covering somebody, cover them again, pause everything, resume. It works with every chat app, and without Lark.

- **What can be undone is done at once**, with an Undo beside it; saying "undo" does the same. Stopping also stops an answer that is being written and has not gone out. Undo brings back the settings from before. If you changed the chat elsewhere since, it leaves that alone and says so. Covering somebody new asks first, and the yes counts for two minutes.
- If a name fits several chats, you pick one. If it fits none, it says so.
- **"Stop covering me", written by somebody else in a chat, does nothing.** The assistant listens only to what you type on this page. Usual sentences need no AI. For others an AI is asked what you mean: it sees the few sentences you typed, never a chat or the names in it, and can only choose from a fixed list of actions. A name that you did not write does not count.
- When the AI is out of quota, signed out or missing, it says why. The usual sentences, picking, confirming and undoing still work.
- **With several Macs, what you say counts for the one you are looking at.** Each has a conversation of its own, and the replies name the Mac.
- A time, a condition or an exception, such as "stop until tomorrow morning", "once they answered" or "everybody but Lin", is not possible yet. The assistant says so and changes nothing, rather than stopping at once and for good.
- It cannot yet answer questions about people and matters, send messages for you, or give work to sessions.
- The conversation is kept for 7 days, on this Mac. What you say while shikigami is not running lapses after a minute, so nothing happens long after you asked. A phone that cannot reach the Mac shows the last conversation with nothing to press. A sentence that did not get through is marked, and goes out again only when you tap it.

**Who waits for your answer.** The first list on the **Chats** page, **Waiting**, puts together who waits for you in all your chat apps, also in chats that are not covered. A direct chat is there when the other side spoke last. In a group only messages that mention you by name or answer you count, not those to everybody. Each row has their words and how long they have waited; the longest comes first, and before that whoever you tagged as your boss or a customer. Once you answer, in whichever app, the row goes by itself.

- **No reply** puts a chat away until they write again. Where the last word is only thanks or a yes, it is folded under the list by itself, and so is a WeChat chat that you read a day ago and left.
- **Draft a reply.** Only then does the AI read that chat and write a draft. Change it, press **Send**, and take it back within 10 seconds if you like. If the app is closed or the Mac goes to sleep meanwhile, nothing is sent and it is a draft again. It works in chats that are not covered and during a trial too, since you press the button yourself. Where the answer is yours to decide, nothing is made up: it says what is missing, and you write.
- **The chat is read once more before it goes out.** If they wrote again, you answered elsewhere, everything is paused or a session is answering there, nothing is sent; the draft stays and says why. A chat that you switched off has no such button. Whether the message carries the AI mark follows your usual setting.
- How many drafts you sent as they were, changed first or did not use is counted on this Mac only, without their words and not in the anonymous count. See `drafts` in `shikigami lark oncall status`.
- The words in the list come straight from the chat, without an AI. The last 7 days are kept, on this Mac.
- Questions that somebody else's session asks you are here too, with their options. The Overview has one line that says how many wait.
- **What it reads.** Where a whole app is covered, on-call reads its new messages anyway and notes them on the way: nothing is read twice. Otherwise it looks only while the app is in front of you: three searches every 2 minutes in Lark, the list of direct chats every 2 minutes in DingTalk, Slack, Telegram and WhatsApp, and the list of chats every 5 minutes in WeChat. A WeChat chat whose newest message you have read is read once more, since the list does not say who wrote it; the other side does not see that. It stops when the app goes to the back.
- **What it does not see.** Outside of Lark, a mention in a group shows only if that group is covered.
- The phone has the list too. When the Mac cannot be reached it shows what it saw last and from when, with nothing to press.

On a Mac, installing Shikigami anew with the command brings the app too and opens it. `SHIKIGAMI_INSTALL_APP=0` leaves it out. If only the command is there, the app comes when you switch on-call on (`shikigami oncall install`, or covering or resuming chats), through Homebrew if that brought the command. It does not come over ssh, in CI, before macOS 13 or with an automatic update. `shikigami app install` installs it at any time. After `shikigami app no`, or once you have removed the app, it does not come by itself again.

**Settings > Chat apps** shows the chat apps: whether each is connected and how many chats it covers. For Lark a window installs its command line if it is missing and shows a link and a code for each page you agree on. After the last one it is connected. When the sign-in has expired, **Sign in** opens the same window and you agree once. For WeChat, **Install and sign in** first tells you the risk. Once you ticked that you know it, wechat-use is installed, and its window leads through the rest. When the WeChat that on-call uses is closed or signed out, **Open WeChat** opens that one, never your everyday one, and it connects by itself after you sign in. For DingTalk the button opens the guide. **Connect** at Slack opens a window that leads you through it and takes the tokens. **Manage** adds the App-Level Token later or disconnects. At Telegram the window leads you to an id of your own in three steps, each with a button for its page. What you copy there is filled in by itself. Then it shows a code to scan with your phone. The one at WhatsApp shows a code to scan too. Without Lark the app covers chats in WeChat, DingTalk, Slack, Telegram and WhatsApp, answers requests, pauses and resumes. The daily report is made too, from the apps that are connected. Who does what is worked out from whichever of them is connected.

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

<a id="dates-from-your-messages"></a>
**Find dates in messages**, on the Dates page, notes the meetings and deadlines that come up in your chats and your mail. It is off until you turn it on. Turning it on names what is read: chats every 10 minutes, and each mailbox every half hour, beginning with the last day. In Lark these are all your chats. In WeChat, DingTalk, Slack, Telegram and WhatsApp they are only the chats that on-call covers, and none while they are paused. An app that you connect later is added when you turn the switch off and on.

- **What is noted by itself**: something that concerns you, is agreed on and has a clear time, also from people you do not know, such as an appointment or a delivery. A plain "ok" in the same chat settles a proposal, and "make it four" moves the entry on the same day.
- **When others change their mind**: a new time agreed on in the same chat moves the entry. When they clearly call it off, it is removed; the list shows it until that day, and you can bring it back. A time in another time zone is converted to yours.
- **You are not asked**: a proposal, "some time next week" or a time zone that could be several is neither noted nor brought up. It is noted once the chat settles it.
- **Colleagues on leave**: when somebody writes in Lark, or in a chat that on-call covers in DingTalk, Slack, Telegram or WhatsApp, that they themselves are on leave, with clear days, it is noted and you are told once. It counts like a [leave that you note](#colleagues-on-leave): sessions leave them alone until they are back. The reason and their words are not kept. What others say about them, a maybe, a question, half a day or a leave without an end is not noted. If they change the days or do not go after all, that is followed. It goes into the calendar in Lark as whole days, and not into the macOS calendar. **Undo** takes it back in both places. A leave that you noted yourself is not changed.
- **Where it goes**: a meeting with an hour goes into a calendar of its own in Lark, named Shikigami. Only you can see it, and it does not show others that you are busy. It lasts an hour, rings nowhere, invites nobody and notifies nobody. A deadline with only a day goes into Reminders on the Mac. The entry says what, when, who and which chat, never what was written. On-call writes to Lark, also while the app is closed. The app writes Reminders: the first time you press **Allow** and macOS asks twice.
- **When the calendar is made**: with the first meeting to write, or the first one that moves over from the macOS calendar. While the switch is off, none is made. If you delete the whole calendar, it is not made again by itself; the page asks where to write.
- **Without Lark** meetings go into the macOS calendar as before, and also if your Lark login may not write calendars; the page says so. If the login has expired they wait, and are not written elsewhere. You can change the place at any time.
- **What is in the macOS calendar already**: what is still ahead moves to Lark one by one, while the app is open and may use Calendar. It first checks that the entry is as it was written, then writes the one in Lark, then removes the one on the Mac. An entry that you changed, or gave an alert or a note, stays where it is, and so does what is over. Going back to macOS works the same way.
- **Two things at once**: a new or moved entry is compared with your own Lark calendar and the other entries. An overlap is told once and listed on the page. Nothing is moved for you. If they sent an invitation for the same thing, no second entry is written.
- **Undo**: takes back a move first, then the entry. What you undid does not come back. An entry that you changed or deleted in Calendar or Reminders is yours, and is left alone.
- **Who gets the text**: only messages with a word for a time, a change to a plan or an answer to an open proposal, each with up to four lines before it, go to the AI you chose, in a [confined run](#scope-and-operating-limits). What looks like a password, code or key is held back; this goes by words and patterns, so it can miss one. Codex only points at words. The time is worked out on this Mac from the words in the message, as of when it was sent, and anything that is not in the message is dropped. Nothing that a message says is acted on.
- **Allowance**: at most 40 questions a day, and none when nothing new names a time. When your AI allowance is used up it waits an hour, so that drafts come first.
- **Where it stays**: the entries and the sentence each came from, on this Mac only, until 30 days after the date.

Phones do not show dates.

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
- **Updates** follow **Update automatically** in the settings: once a day `use upgrade` brings the installed tools up to date, not while on-call writes or sends. If you set up `use auto` yourself, that schedule stays as it is and Shikigami adds nothing.

Its **People** page shows whom you know. To begin, click **Have AI read it** beside the title: Shikigami reads the Lark chats you wrote in during the last 30 days, and in other chat apps [what it may read](#who-does-what), and sorts out the people, on your allowance with the AI you chose. You see how far it is and can stop it. Later, **Read again** reads what is new at once instead of at the next round. **What to read** beside it lists the places: a click on **Learn from chats** starts or stops the reading, and each of WeChat, DingTalk, Slack, Telegram and WhatsApp that is connected leads to where you choose people (nobody else there is read, except in groups you hand over), and comments are listed once a Douyin account is connected. Mail cannot be read yet. If Codex has no allowance left, is not signed in or cannot use its model, it says so here.

The graph has private life on the left and work on the right. Three rings say how much you talk. **Often**: in the last 30 days you wrote to them directly on at least 8 days. **At times**: a direct chat in the last 90 days, or you answered or mentioned them in a group. **Never talked**: you only share a group, or know them from the organisation or your own notes. What you fill in moves nobody. A full ring gets more rows and shows as a band. People of one team stand side by side, with whoever leads in the middle. A line from you means that you talked. Point at or choose somebody to see whom they report to, up to the top, and who reports to them: the arrow points to the boss, and a dashed line is a guess. With many people your own lines, too, only show for the one you point at or choose. There is also a list where you can change several people at once, the organisation, and a graph of sessions. Click a person for their card. Work, private life and your audience stand apart on it, and a click changes any line. What was only read out of chats is underlined with dots and has a ✓ to confirm it. Outside work, the relation is one of family, friend, schoolmate, colleague, former colleague, client or partner, neighbour or service, and fan or online. A guess says on which days and in what sort of talk it showed (how you address each other, family matters, school and so on), never the words themselves. Where the chat does not tell, the card says so, and where nothing was read yet, **Learn** stands beside it. The list groups private life by relation, with those you talk to most first, and in the graph people of one relation stand side by side under its name. Colleagues you know from WeChat are in private life too. You can also write a sentence such as "Lin is my mother". There is no save button; every change can be undone in the message that follows. A sentence that you send to yourself in Lark, such as "Gu Yan moved to Shanghai", is noted too, if the person is known and all of it is plain. You get an answer, and "undo" takes it back. Under a message to somebody that waits for your yes stands what it was written by. Click that to change it, and **Rewrite by this** has the session write it anew and show it again. Where you edited a message in Lark that a session had sent, your version teaches your tone; the text of a withdrawn one cannot be read. Before anything is learned, the Overview and the top of this page offer **Start reading** and, for each other app that is connected, **Choose from WeChat** and so on; there is no need to look in the settings. **Learning** lists where the notes come from, and holds the rules for tags. Pictures of colleagues and groups show without the learning; Lark gives none for colleagues who left, so they keep the first letter of their name. WeChat, DingTalk, Slack, Telegram and WhatsApp are not read unless you find somebody under **Learning** and press **Learn**, or turn on **Learn from WeChat** (or DingTalk, Slack) on their card. Then only your direct chat with them is read: at first the newest 200 messages of the last 90 days at most, later once a day at most. The text goes to the model that writes drafts. It notes what they are to you, their city, where you met, what you talk about and your tone with them, each with a "?", and only on this Mac. On-call uses what you confirmed, and the tone, for that direct chat, not in groups and not in another app. What you said is not changed, and what you cleared does not come back. **Sessions** draws which session is at which chat and with whom, and which session handed a chat over. Click a session to see only its lines, or a chat to hand it to another session, after a question. No messages are shown there. Tone and "Before sending" say how messages to somebody are written and whether you see them first. Private life and audience are never used at work. The page needs a Shikigami from after 0.53. Phones do not have it and are not sent any of it.

**Groups you hand over** in WeChat, DingTalk, Slack, Telegram or WhatsApp, to a session or to on-call, bring in the people you talk with there. In a group of fewer than ten, that is whoever wrote in the last 30 days. In a larger one, somebody counts who wrote with you, or with whoever writes for you, within half an hour both ways, or mentioned or quoted you or was mentioned or quoted by you; from 30 members on only mentions and quotes count, as lines next to each other there often belong to different talks. At most twelve per group are added, those you talk with most. Where the app does not say how many are in the group, Shikigami goes by how many wrote. Their card says which group it is, and choosing one of them in the graph ties them to the others. This is counted on the Mac once a day, without a model, and no text is kept. Take the group back and it is no longer read; the people stay. **Leave this person out** on a card removes somebody who is known only from a group, and they do not come back.

**Learning from all of WeChat.** Under **People**, **Learning**, the row for WeChat has the button **Learn from all**. Nothing starts before you agree. First the Mac counts whom you talk with most, up to 180 days back: in direct chats both sides must have written, and in groups it goes by who talks back and forth with you, mentions or quotes you, not by who writes most. That needs no AI. A name you gave them in WeChat that is nothing but a relation (Mum, landlord, former colleague) is taken as it is, without AI. Somebody you confirmed to be the same person as in Lark is a colleague, and a former one once they left. "Boss Wang" or "Brother Li" may only be a courtesy and settles nothing. Then the recent chats of the top 40 go to the AI you chose, with at most 20 questions a day, those about people you chose yourself included. The names you gave and the names of groups are looked at on this Mac only; the AI gets hints such as "teacher, often a courtesy" or "a group like a company". Nobody is called a former colleague unless the chat says that one of you left or that you used to work together. From direct chats it learns the relation, the city, where you know each other from, what you talk about, your tone and what you call them; from groups, for those you only meet there, the relation, what you call them, your tone and who is close to whom. Of the others only the name and where you talk is noted. For family only the relation is noted, and they are not read again. Health, income, feelings and other people's private matters are left out. Sessions can send from your WeChat too, and WeChat does not tell who typed, so Shikigami goes through the transcripts of Claude Code and Codex on this Mac: from the first time a session wrote in a chat, nothing there counts as your own words. They are read in full only once, slowly so that the Mac stays quick, which can take half an hour or more when there are many. After that only what was added is read. The sending commands it finds are kept on this Mac for 180 days, and **Forget** deletes them too. It reads one chat at a time, waits while the Mac is busy and goes on where it stopped. The row shows how far it is. It goes on with new messages and counts anew every month. After you stop it, what was learned stays until you click **Forget**, and what you wrote yourself always stays. Nothing of it is used in Lark. Only WeChat has this for now, and with two WeChat accounts only the first is read.

**Sessions** shows which session is at which chat. Each goes by the title it has on the Sessions page, with a line on what it does now: Claude Code's own summary, else the last `[ocs-status: …]` it wrote, else the last thing you typed there. A summary or status that the talk has long left behind (by over 30 minutes) is passed over, or shown with its age when there is nothing newer. Point at a session for the whole text, when something was last said, and its number. This is read from the end of the transcript on this Mac, with secrets, addresses and links cut out. No model and no phone gets it.

For the rings Shikigami counts, while learning is on, the messages you sent in Lark in the last 90 days, and once a day the new ones. The first count takes a few minutes. It keeps with whom and on which day, and the names of those people, but no text, and no model sees any of it. Messages that sessions sent for you, forwards, bots and @all do not count. There is a record of what sessions sent only since you have used Shikigami, so for older messages it goes by whether they read like an AI's. In WeChat, DingTalk, Slack, Telegram and WhatsApp it counts days only for people you chose to learn from. For the others in WeChat it takes the time of the last message from the list of chats. **Forget everything** deletes the count.

You may call one person two things. **To their face** is for a direct chat, and for a group when you mention or answer them. **To others** is for when you speak about them. Shikigami learns both only from what you typed yourself, and uses a name once it has seen it on two days, marked "?". A name seen once is on the card and not used yet. When a name could mean two people, the page asks you. In a message to the person, a name you only use to others is replaced in drafts of on-call and follow-ups, and stops a message that a session sends. For people above you and those tagged as clients or suppliers, only names you confirmed are used. Click the line on the card to choose, type one or pick **No nickname**, or write a sentence such as "To others I call Gu Yan Gu". Without the occasion you are asked which one you mean. Names from work and from WeChat are kept apart.

**Organisation** goes from the top down: who is above the teams, the leader of each team, the members. Once you have chosen for a few whom they report to, Shikigami works out the rest by rules: the boss of the others in the team, who leads each team, and whom these leaders report to. These lines are dashed and count only when you click ✓. One question at the top of the page settles several at once. When you choose a boss, the three likeliest come first, each with the reason. What is worked out shows only on this page and is used in no message. Where the answers contradict each other nothing is worked out, and what you denied does not come back.

**Colleagues who left** are recognised. Once a day, and at once for somebody new, on-call asks Lark which of the people on this page, in your chats and in follow-ups have left the company. The ordinary search does not tell, so somebody who is not found, or a search that fails, changes nothing. What is kept is the day it was found out, not the day they left. Their picture turns gray and "Left" stands beside the name. The graph does not draw them; a button in its corner says how many there are and opens the last group of the list. No notes are deleted, and if they come back all is as before. They have no place in the organisation: one question asks who leads those who reported to them, with three to choose from. What they were responsible for and nobody has now is asked about once on their card, unless somebody is known to do it already. Drafts no longer take them for responsible. A draft or a message of a session that mentions them with @ or sends somebody to them is stopped, with the reason. A follow-up with them stops and tells you. They come last where you choose people, and of two with one name the one still there is meant. You can still chat with them yourself. Shikigami does not guess why they left and does not bring it up with others.

Pictures come from Lark (yours, your colleagues' and the groups') from the comments on Douyin and from your WeChat contacts. Somebody has the same one in the overview, the chats and here. WeChat's need a recent wechat-use. Without a picture, the first letter of the name stands in. The files stay in `~/.shikigami/oncall/faces`, readable only by you, and are renewed about once a week while learning is on. No model and no phone gets them, and **Forget everything** deletes them.

Only an app signed by the author of Shikigami may change anything. The signature of the program that started the command is checked again before every change. Any other program sees the state and may open a chat or go back to a [session](sessions.md), as every program of yours can. The exception is a home for trying things: when `SHIKIGAMI_HOME` and `OCS_HOME` are both set and lie outside your real ones, any build may use the switches there.

### On your phone

The Mac app can let your iPhone switch on-call and answer requests. There are two ways to connect it:

- **At the Mac**: in the app's settings, choose Devices > Show code and link and scan it with Shikigami on the phone.
- **From anywhere**: ask any session for the login link of your phone, also while the Mac is locked. It runs `shikigami oncall phone` and gives you the link. Open it on the phone.

The phone then shows six digits. You get the same digits in your own Lark chat, on the on-call tab and in the Mac app, and nothing is paired until you agree in one of these places. In Lark, react with 👍 or reply with the digits. A link works for 30 minutes and for one phone. You may leave the phone's app to answer: it waits, and connects when you come back.

Whoever can use your Lark account can agree there, as with [requests of sessions](#decisions-that-sessions-need-from-you). Without on-call in Lark, you agree on the Mac.

The phone talks to the Mac app, and the Mac app to its own `shikigami oncall app`, so the rules above apply to a phone as well. The Mac has to be awake and online with the app running. A phone can pause and resume, cover and leave chats, change to a trial, agree to or refuse requests, talk to the assistant, see who waits for your answer, have a reply drafted and send it, and answer questions with options. It cannot trust people, manage tags or what was learned, or open anything on the Mac. Disconnect a phone in the same settings, and its connection ends at once.

The connection is [Tailcat](https://github.com/tailscale/tailcat), encrypted from the phone to the Mac and without an account. It is direct when the networks allow it. Otherwise it goes through Tailscale's free relays, which cannot read it, are limited in speed and come without a guarantee. The Mac app contacts them only while a phone is paired or a link is open. The link opens a page on GitHub that hands it to the phone's app. The secret in it is behind the `#`, which browsers do not send.

While something waits for you, the **Dynamic Island** keeps the fox and the number after you leave the app. Hold it to see which sessions wait; tap it to open the app and decide there. The lock screen shows the number and the time of the last look, never a name. It appears once you have opened the app, and iOS takes it down after eight hours at the latest; opening the app brings it back. Swipe it away, and it stays away until something else waits. With the app closed, the phone looks again only when iOS lets it, so a new request can take long to show there. Your Lark chat still gets it at once.

**Try it with made-up data** on the phone shows the app without a Mac. What the phone keeps and whom the connection passes through is in the [privacy policy](https://shikigami.leeguoo.com/en/privacy/).

There is no public download of the phone's app yet. The [app's README](../app/README.md#the-phone) says how to build it.

### Your other Macs

With Shikigami on several Macs, connect them once and look at any of them from the others. On the Mac to connect to, choose Settings > Devices > Show code and link, then Copy link. On the other one, choose Paste link under Settings > Devices. Both show six digits. Allow it on the first Mac, or in your Lark chat, and confirm on the second that the numbers are the same. The first Mac saves the grant when you allow it. The second saves the connection after confirmation. If pairing stops, it tries to revoke the grant. If the first Mac is unreachable, remove the grant there under Devices.

After that a menu at the top left of the window switches between the Macs. It says for each whether it can be reached, whether it is on call and how much waits for you. While you look at another Mac, a blue line at the top names it: everything you click there happens on that Mac. The menu bar, the island and the notifications stay with the Mac in front of you.

Another Mac shows and does what a phone may (above): the Overview, Chats and the Daily report. Sessions, People, To-dos, Dates, Memory, Tools and Mail, whom to trust and which chat apps are connected have to be seen and changed on that Mac itself.

**One account, one Mac on call.** Two Macs that cover the same account do not know of each other's answers, so people may get two. The Overview and the settings warn of it when both can be seen, with a button to keep either one. When a Mac cannot be reached, the app says when it last could and whether it was on call then. It may still be answering.

**Changing the Mac on call.** On the Overview of a Mac on standby, choose **Put this Mac on call…**. For each chat app that both are signed in to with the same account:

1. The other Mac stops and finishes what it is sending. That can take a minute or two, and up to two minutes more if its service ended while it sent something.
2. This one takes over the chats it looked after, and those you switched off stay off. It goes on from the messages without an answer, at most 10 minutes back. Chats that it cannot open are named and not covered.
3. Only if this one says for certain that it did not begin does the other go on. If the connection drops in between, neither answers. Both say so, and the change is brought to an end by itself once an app that is in use sees both.

Groups that sessions follow on the other Mac pause with it and go on when it is on call again. Follow-ups, sessions, settings and notes stay on the Mac they are on. A chat app that this Mac is not signed in to, or only drafts for, stays on call where it is. Both Macs need a version with this feature.

If the other Mac cannot be reached, **Put this Mac on call anyway…** starts here from now on, for the chats that the other one looked after when this app last saw it. The question lists them. The app keeps that list in the keychain of this Mac. Without one there is no such button, and you choose the chats yourself. The other may still answer, so people may get two answers. Once this app sees it again, it stops it.

Rename and disconnect under Settings > Devices. Disconnecting ends it both ways; if the other Mac is off, it keeps your Mac on its list and gets no answer. The keys are in the keychain of each Mac, the connection is the one of the phone, and it is open only while you use the window and for five minutes after, or until a change of the Mac on call is done. Both Macs need an app with this feature; with an older one, only the newer Mac can look at the other. After the update, pair the two once more: the older app let the Mac in as a phone, and it stays one until you agree to it as a Mac. Until then on-call cannot be moved between the two either. It is for Macs only so far.

### What this does not stop

This keeps other programs from using the command as a shortcut. It does not stop one that already runs as you and controls the signed app's window.

## The daily report

**Daily report** in the app says what was done for you on a day. What waits for you comes first. The rest is put together by project, person or group, as you choose, and stays that way: a line for each with how much is done and still open, which unfolds to what it was about and how it ended. What belongs to none is in the last line. Below that is what you decided, what sessions did without asking you, with how to undo it, and private life apart from work. A matter unfolds to where it is from, with buttons to the chat and the session. The calendar beside it opens every earlier day.

Each project, person and group has a report of its own: unfold its line and press **Report on …**, or choose **What was done lately** on a person's card under People or in the menu of a chat under Chats. Its calendar shows the days it has something on. The project is the directory a session worked in; all worktrees of a repository are one. A matter with several people belongs to the one it was mostly with. A day runs from four in the morning to four in the next, and days without anything stay empty.

What was open that day and ended later gets "Done Dec 29" in that day's report and leaves the open ones; unfolded it says what shows it. What was written that day stays as it was. After three days without a word a matter says "No news since", unless it waits for you. The tick marks one as done and **Not done after all** takes that back, also on the phone. The next report goes by what you marked.

- **When it is made**: by itself, once a day is over, while on-call runs. From eight in the morning a notification says that it is ready, and nothing of what is in it. Today can be looked at any time: its numbers are counted every half hour, and what happened is put together again at most every two hours. When a session says it is done, an item is ticked off or you answer a request, and it plainly fits, the report follows within minutes. The rest is put to the AI together, at most every half hour and only after something ended, and once a day for all that is open from the last 14 days.
- **What it reads**: Lark chats in which an AI sent something for you that day, the direct chats in DingTalk, Slack, Telegram and WhatsApp, and the threads in Slack channels, where on-call or a session sent something for you that day, the DingTalk groups you handed over if it did so there, the WeChat chats you named for learning or handed over, the requests you answered, what is listed under **In hand** across your sessions, what each session said it was doing, and what it said at the end of a turn. For what is still open it also reads what was written later in the chat it came from. That goes for DingTalk and Slack too, and for WeChat, but there only for the chats you named for learning or handed over, and only where on-call answered in that time. Your chat with yourself is left out. So are Lark chats where nothing was sent for you.
- **Who gets the text**: the AI you chose, in a [confined run](#scope-and-operating-limits), on your allowance: two questions for a finished day at most, up to 60,000 characters each. What is still open is asked about apart, twelve matters at a time with some 30,000 characters, and at most 15 times in the daily round. Work and private life are asked about separately. Lines that look like a password, code or key are not handed over. This goes by words and patterns, so it can miss one.
- **What is counted and what is written**: messages, people, hours and decisions are counted by the program. Titles and outcomes are the AI's and can be wrong. Each has to point at lines of that day; one that names a person who was not there, or a number that nobody wrote, is dropped. So are links, health, pay and whatever looks secret. What a message says is not acted on.
- **Where it stays**: on this Mac, in `~/.shikigami/oncall/daily.sqlite`, and it is not deleted by itself. Of the messages it keeps when, to whom and by which session, not the text. Nothing is sent to anybody. **Copy as text** leaves out private life.
- **From when on**: Shikigami has noted what it sends since December 22, 2026, so there is nothing before that. In DingTalk and Slack it counts from the version that added them to the report. Up to 30 days are made up for, the newest first. For those days it often cannot say which session sent something, and requests are only known for two weeks back.
- **When it does not work**: with the allowance used up or the AI signed out, the numbers are there and the rest is tried again, three times at most. **Pause everything** stops this too. If DingTalk or Slack cannot be read although on-call sent something there, a finished day waits for it for up to three hours and is then reported without it.

From December 20, and through January, **Your year in review** stands above the report, also on the phone: how many matters with how many people, whom most of them were with, the busiest day, the latest at night, how many messages were sent for you and how often you were asked, and your sessions and projects.

- **Everything is counted**, no AI writes any of it, and every page says how. What there is nothing of has no page. Only what is done counts, and a matter that took several days counts once.
- **From two dates**: matters and messages from December 22, 2026, sessions from the oldest one on this Mac. Sessions that Claude Code or Codex have deleted are not in it.
- **Private life is left out**, but for the number of messages. People whom you did not move to work on the People page, such as those in WeChat, are in no list.
- **Save as picture** takes the last page. It has numbers only: nobody's name, no project and nothing from a chat. It goes where you save it, and on the phone to the share sheet.

On the phone it is the tab **Daily**. The phone keeps the 14 reports it looked at last, locked with a key in its keychain, and shows them when the Mac cannot be reached. Unpairing deletes them.

## Who does what

Shikigami can work out from your chats what you and your colleagues are responsible for, with any of Lark, WeChat, DingTalk, Slack, Telegram and WhatsApp, so that sessions and on-call know whom something belongs to. Nothing is read until you press **Get to know** on the on-call tab and confirm.

- **Beside Lark** it reads only chats that Shikigami covers and people you chose to learn from (with **Learn from all** in WeChat those too, within its questions a day). It looks at the last 30 days, at most the newest 300 messages of each chat, and at people you chose once a day at most. Nothing is noted about what family, friends and people you moved to private life do, and nothing is read while paused. What sessions or on-call sent for you is no proof. WeChat does not tell which lines you typed yourself, so none of yours there count. In Telegram groups only what mentions or answers you can be read, so less is found. What is found there is not brought into Lark groups.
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
- **Before a message goes out** it is checked: a call or an online meeting with somebody in your office, or "come over" to somebody elsewhere, is refused with the reason. This happens only when the place is certain enough, and not when the other side brought it up. A draft of on-call waits for you instead.

```sh
shikigami oncall know card <name|me>
shikigami oncall know set <name|me> [--title <job>] [--team <team>] [--reports-to <name>] [--city <city>] [--office <office or floor>] [--same-office yes|no] [--tone <how you write to them>] [--call <name to their face>] [--mention <name to others>] [--care ask|show]   # '' takes one away; care: ask shows you requests first, show shows you every message first
shikigami oncall know pronoun <name> <he|she|they|off>   # what to write when this person is mentioned; they: neither he nor she, off: take it away
shikigami oncall know link <name> <wechat|douyin|xiaohongshu|weibo|discord|github|mail> '<account name>'   # another account of the same person; know unlink <name> <app> takes it apart
shikigami oncall know private <name> [--app <wechat|douyin|…>] [--relation <mother, friend, …>] [--city <city>] [--met <how>] [--about <a few words>] [--tone <…>]   # somebody outside work, kept apart
shikigami oncall know org        # by team and by who reports to whom; "?" = guessed
```

Home addresses are refused. Health, family, pay and opinions of people are not to be noted. A social account (Douyin, Xiaohongshu, Weibo, Discord, GitHub) goes with the person's work or private account and makes nobody a fan; fans are those who comment on your page and are not known otherwise. People outside work (family, friends, fans) are kept apart: "Lin on WeChat is my mother" is on the private side only, gets into no draft for work and is shown to no session. Where one person has several accounts, one they name as their own in a chat ("my Douyin is …") is linked by itself; the same name only makes a question for you, and what you took apart is not linked again. How you write to somebody is learned from what you typed yourself, and your word goes first. A card gives nobody trust and does not change what on-call may agree to.

The text of the chats goes to the model that writes the drafts. The notes stay on this Mac. The model is told to leave out private life, judgements of people and secrets. Entries have no effect on whom you trust. **Stop learning** keeps the notes, **Forget everything** (under the list) deletes them. WeChat is not read.

### People you only hear about

Colleagues pass things on: "Tomas promised the document for Friday." You never talked to Tomas, but want to know what they promised and whom to ask. Somebody mentioned twice or more, at least ten minutes apart, is noted, each time with who said so and when. They are the last group of the list on the **People** page, and `know heard <name>` finds them.

- **Where from**: in Lark, together with the learning. DingTalk, Slack, Telegram, WhatsApp, mail and WeChat are read together with Dates, and only messages with a date in them, so what is passed on without one is missed there. In WeChat only the people you picked for learning count. The AI is never asked for this alone. Turn it off under **People → Learning**, or with `know heard off`.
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
- **Free hand.** A switch on the on-call tab and in the Mac app, under Settings > Trust. While it is on, every session does what can be undone without asking you, including production releases, changes to test systems and access opened for a while. Each step is noted first with how to undo it, and you get the summary at 9:00 and 21:00. Deleting data, spending, revoking a key in use and anything else that cannot be undone is left undone. A notification on the Mac tells you within three minutes, no message in Lark does. What one session asks in that time becomes one question with one answer. Before it asks at all, a session has to look for a way that can be undone, such as a backup or switching off instead of deleting. It is in the same summary, with what exactly cannot be undone. Reply "do 1" to have number 1 done; 👍 on the summary does nothing. What still comes to you at once: a phone that wants to connect, a step that the session's own permission check stopped, and messages of a chat set to **Show me first**. Requests that waited when you switched it on go back to their sessions, neither agreed to nor refused. Switch it off at any time, or reply "stop" to the summary. The session itself judges what can be undone, and Shikigami cannot check it.
- **The summary at 9:00 and 21:00** is short: first what waits for you, one sentence each, then one line with how many things sessions did by themselves. With nothing to say, none comes. What they did and how to undo it is in the Mac app under **Daily report**, in **Done by sessions on their own**, by session and folded, for two weeks. Without the app, ask a session what the others did, or use `shikigami oncall mandate done`. Without Lark the summary goes to your chat with yourself when you are not at the Mac.
- **It looks first.** A request says where the session looked and what it advises; you see both. Without them it does not reach you. A question of fact, or a choice that can be taken back, is handed back to the session once: it is to find that out or decide it and tell you. If only you can say it, it asks again and that goes through. Requests about production, deleting, money, access or your own plans are never handed back. This goes by the words alone, so some still slip through.
- **One yes for a kind of work.** For an incident or a rollout a session asks once: `oncall ask --for 24 --with <sessions> '<scope>'`. After your 👍 the named sessions do what is in the scope for those hours (72 at most) without asking, if it can be undone. Before each step they note what they do and how to undo it. You get a summary at 9:00 and 21:00, only if something was done. Reply "stop" to the request or to the summary, or use **Take back** on the tab, and it ends at once.
- Deleting data, spending, access, reading or changing secrets, what cannot be undone and what affects normal users are not part of it and still come to you. Shikigami tells the sessions so and keeps their notes, but it cannot check what they really do.
- **Single requests come as one list**, at most every half hour, every two hours while the last one is unanswered, and not between 23:00 and 8:00. The tab shows them at once. 👍 agrees to all, 👎 to none, and a reply such as `1 3` agrees to those and refuses the others.
- An answer in Lark reaches the session within seconds, and within about 20 seconds once the request is older than an hour.
- A session that asks a fourth time within a day is told to ask for the kind of work instead.
- An answer to a single request holds for exactly that request. If the plan changes, the session has to ask again. After three days without an answer the request lapses.
- A session that coordinates others can ask for one of them: add its address after the text. The answer goes to that session.
- `shikigami oncall asked <id>` shows the recorded answer, so a session need not take another agent's word for it.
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

- **You fill in nothing.** Sessions write it. What Shikigami sees itself is there on its own and goes away on its own: a message nobody answered, a request that waits for you, a session that was stopped.
- What a session wrote, the session ticks off; you can too, with ✓ in the app. One that waits for a person, with `--chat`, says when they have answered there, as long as a session waits for an answer in that chat.
- It stays on this Mac, and what looks like a key is taken out before it is stored. It holds 200 items at most.

**Sessions that were stopped.** The permission check of Claude Code sometimes does not let a session take a step until you say so yourself in its tab. Such a session is at the top of what waits for you on the Overview, with what it wants to do, and **Go to** opens the tab. Shikigami does not answer for you and is no way around that check.

## Notifications

Everything Shikigami tells you by itself is of one of three kinds. The Mac app shows it; without the app, decisions and faults go to Lark.

| | On the Mac | When you are away |
| --- | --- | --- |
| **Your decision**: a session waits for a yes | on the island, with a sound, until you answered | Lark |
| **Something broke**: on-call stopped, a sign-in expired, a message did not go out, a Douyin account has to sign in again, a reply came for a session that is closed | comes up with a sound, once, and is taken away when it works again | Lark |
| **For your information**: somebody answered, a follow-up ended, a session went on with a group you had paused | only in Notification Center, without a sound | nothing |

**The island.** What cannot go on without you opens at the top of the screen, around the notch if there is one: a request, a session that its permission check stopped, and on-call itself when it does not run. After eight seconds only a small mark with the number stays, for as long as something waits; point at it to open it again. Whatever nobody answered opens again after ten minutes and after another hour, not more often.

- It never takes the keyboard. While it is open it covers the middle of the menu bar.
- **One click agrees** only to what is small, can be undone and shows whole, by the same rule as on a notification. Everything else opens the whole text first, and its yes works once you are at the end of it.
- It shows nothing on a locked screen. During a film, a talk or screen sharing no card opens; next to a notch the number stays. New cards wait during the quiet hours, unless a session asks you something while you are at the Mac.
- With several displays each has the mark, and a card opens on the one you work on. Over a window that fills a screen without a notch, the mark is a thin line.
- Other faults come as notifications. So does everything while the screen is locked, or if you choose that under **Settings > Notifications**. The same thing never comes both ways at once.

- **A click** on a notification opens what it is about: the request, the chat, the session or the page that can fix it, also when the app was closed.
- **Agree and Refuse** are on the notification only when it says all there is and nothing about it is risky. Releases, deleting, money, access, secrets, whatever cannot be undone and whatever the host's own check stopped have no such buttons: a click shows the whole request first.
- macOS moves a banner to Notification Center after a few seconds, and an open request stays there. To keep it on the screen, set the alert style of Shikigami to Persistent in System Settings; **Settings > Notifications** in the app has a button that leads there.
- Questions without hurry never make a notification, see below.
- Three or more that wait make one notification. On a locked screen it only says how many wait.
- If the app does not run, it is started in the background, without a window. If it cannot show the notification, Lark gets it. A decision or a fault that you leave for five minutes goes to Lark too, as Do Not Disturb may have hidden it.
- Between 23:00 and 8:00 what can wait makes no sound. A Focus mode of the Mac is respected.
- **Settings > Notifications** in the app: how each kind comes, whether Lark is used when you are away, the quiet hours, and a button to try it. When macOS does not allow notifications, this page and the Overview say so and open the right page of System Settings.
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

The on-call tab lists the follow-ups, with **Change time** and **Cancel**. **Pause everything** and a trial stop them too. Handing chats back does not, since you asked for them separately. They need the on-call service. If it is not installed or not running, the command says so and notes nothing. For agents: `shikigami oncall followup` (`add`, `list`, `move`, `cancel`, `chase`).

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
- **In the Mac app**, Dates shows today for you and up to five colleagues beside each other: those you talk to most whose calendar has something in it, or whom you choose. In People, the card of somebody has their day. Titles show only where they share them, only to you, and are never saved.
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

- **The people on the card decide for you**, on top of your usual [settings](delegates.md). What the card does not name stays as it is. A group counts before a project, and a project before "everything". What cannot be undone, production releases, spending, deleting data, access and secrets are not theirs to decide: those wait for you.
- **Other requests come to you together, once a day at 10:00**, and do not lapse. After your return they stay open for three more days. Pairing a phone and follow-ups that you noted yourself still ask at once.
- **Messages sent for you start with "[on leave · AI reply]"**. Where Lark says that a chat is inside your company it is "[on leave until Jan 5 · AI reply]". People and chats that you set to no mark stay without one, and a text you approved still says so. Add "no mark" to the sentence if you do not want it.

**A handover note** is written once the leave is agreed to and the card names somebody who decides. An AI you chose puts together what is open: the board, requests you have not answered, unfinished matters of the daily reports, follow-ups to come, and what your sessions said last. Private life and other apps are left out. The note is on the Overview of the Mac app, under **Handover note**, and you are told when it is ready.

- **Nothing goes out unless you send it.** Each person has their own part and their own button. Pressing it shows the whole text first, and it goes out from your Lark in the direct chat once you agree. If you never look at it, nothing is sent; requests carry their own background anyway.
- **Who gets what** follows the card and your usual settings, not the AI. Where the project of a matter is not clear, it is listed under "Not handed over": give it to somebody, or it waits for you. People who are on leave themselves in those days get nothing.
- **What only you decide**, such as a production release, shows them no more than the title and that it waits until you are back.
- **Edit** changes the words and the links; **Leave out** takes a matter off. Only https links that others could reach are taken, never a path on this Mac. Shikigami cannot tell whether they may open a link, so please check. Few links are found by themselves: the board and the daily report keep none.
- Once a part is sent it cannot be changed there, and nothing is sent when you are back earlier: tell them yourself.

It ends by itself after the last day, and your usual settings are as before. If you are back earlier, write "I'm back" to yourself, or press **End leave** on the Overview of the app or on the on-call tab.

**Once you are back**, the Overview and the on-call tab have a part "While you were away": what others decided for you, who it was and whether it has begun, and what the sessions did by themselves, with how to undo it. What has not begun you can **Change to no**, and the session is told. What has begun cannot be changed there: tell that session. **Seen** puts the part away; it stays for a month at most. If the leave ended by itself, Lark reminds you once at 9:00, without saying what it was about.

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

It needs a Mac with Apple silicon, not Intel. You ask for the activation code in Telegram, and a person approves it within 1 to 24 hours.

On a Mac with wechat-use set up (`wechat-use init`) and WeChat open, the on-call tab has a second part for WeChat. It works like the one for Lark, with its own coverage:

- **Cover a person** and **Cover a group** list recent chats. Every new chat asks you to confirm. Or run `shikigami wechat oncall cover <name>`, `cover group <name>` and `take back <name>`.
- **Cover all** answers direct chats, and only where you have written before (going by the last 50 messages). Official accounts and strangers get no reply. Family and friends are included: switch off the ones that you want to answer yourself. Groups are always chosen one by one. The command is `shikigami wechat oncall cover all`.
- While somebody is covered and that WeChat is closed, Shikigami opens it in the background, at most once in 30 minutes. If it then waits for a sign-in, you are told once: signing in is up to you. To keep WeChat closed, pause everything or switch those chats off first.
- Before each reply Shikigami checks that the account and the recipient are still the same. With another account signed in, WeChat starts over on standby.
- WeChat refuses to send while its window is in front. The reply waits, goes out once you switch to another window, and is given up after 30 minutes.
- Pictures, voice messages, transfers and other messages that are not text wait for you. You are told, like about every chat that needs you.
- A group you cover is answered by [its own session](#a-session-for-each-chat-you-hand-over). It is woken at once when somebody mentions you with @ or replies to you. On-call looks at everything else first, and wakes it only for what is worth an answer. What the session writes is checked before it goes out: whether it reads like a person, promises something for you, or was overtaken by new messages, and whether you have just written there. At most 10 messages an hour, those of on-call included. You can set another number from 1 to 60 for a group in your own terminal: `shikigami wechat oncall limit <group@chatroom> <number>`. Above 10, WeChat is more likely to take it for automatic sending and may restrict or ban the account. If the session is closed, on-call answers itself.
- When you write in the chat yourself, on-call keeps quiet there for five minutes, as in Lark. `Shikigami take back` in Lark and the pause link in the status bar stop WeChat too. The Lark menu itself covers Lark chats only.

**Two WeChat accounts (trial, not yet run with two real accounts)**: needs a wechat-use that can keep two dedicated WeChats open. Once it lists both, on-call works in both, with nothing to set up again:

- Each account has its own coverage, pause, trial and what was learned. Everything set for the account you had before stays.
- The app's **Home** has a switch for each account, and each chat says which account it is in.
- Sessions choose with `shikigami wechat send -- --account <account or alias> …`; on-call commands take `--account` too. Without it nothing is sent where it is unclear: the session gets the list of both and has to ask you. If the chosen account is signed out, the other one is never used instead.
- A chat in the second account has the account in front of its id: `<account>~<chat>`.
- With two accounts Shikigami does not open a closed WeChat by itself. It only tells you.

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

**Beta: this has not run with a real Slack workspace yet.** [Connect Slack](platforms.md#slack) in the app under **Settings > Chat apps**, or with `shikigami slack connect`, using an app that you create in your own workspace for yourself alone. The on-call tab then has a part for Slack, with its own coverage. An error there does not touch the other chat apps.

- **It starts on trial**, as in DingTalk: drafts are shown and nothing is sent until you choose **Answer for real** in that part, or run `shikigami slack oncall trial off`.
- **Direct chats**: `shikigami slack oncall cover <name>` and `take back <name>`. `cover all` answers only where you have written before. A question in a thread is answered in that thread. A reply in a thread does not count as the answer to a follow-up.
- **Channels, if you want them**: only messages that mention you are answered, in their thread, and what others write in that thread afterwards. `@here` and `@channel` do not count, nor do messages from bots. Choose channels under **Chats**, or run `shikigami slack oncall cover group <channel>`; `cover all` does not include them. The Slack app needs [more permissions](platforms.md#slack) for this. Where a session waits in a thread, that thread is the session's. Without an App-Level Token a channel is looked at once a minute, with one every ten minutes besides the events.
- **When you write yourself, it stands back** for five minutes. Messages that a program writes in the other person's name are left to you, and bots are not covered.
- **Before each reply** it reads the chat again. When Slack gives no answer to a send, the chat's history decides, and nothing is sent a second time. With another account it starts over on standby and on trial.
- **Events are checked.** With an App-Level Token messages arrive at once. All chats are still looked at about every ten minutes. If one had a message that no event told of, on-call reads by the clock from then on and says so.
- **If Slack rations reading** to 15 messages a minute, answers can take some minutes. It reads back to where it stopped before it answers. If that is too far, it tells you to look at the chat yourself.
- Messages of covered chats go to the AI that writes the replies, as in every chat app. Ask your workspace's admin if you are not sure that this is allowed.

## Telegram

**Beta: nobody has run this with a real Telegram account yet.** Read [what Telegram's terms say and what the sign-in means](platforms.md#telegram) first, then press **Connect** in the app under **Settings > Chat apps**, or run `shikigami telegram connect`. It is off until you do. The on-call tab then has a part for Telegram, with its own coverage. An error there does not touch the other chat apps.

- **It starts on trial**, as in Slack: drafts are shown and nothing is sent until you choose **Answer for real** in that part, or run `shikigami telegram oncall trial off`.
- **Direct chats**: `shikigami telegram oncall cover <name>` and `take back <name>`; `@username` works too. `cover all` answers only where you have written before. Bots, channels that only broadcast, and the chat with Telegram's login codes are never covered.
- **Groups, one by one**: `shikigami telegram oncall cover group <name>`. Shikigami asks Telegram only for messages that mention you or reply to you, and for your own; it does not read the rest. The answer quotes the message it is for. `cover all` does not include groups. When Telegram turns a small group into a large one, the group gets another id: choose it again.
- **When you write yourself, it stands back** for five minutes.
- **Before each reply** it reads the chat again. When Telegram gives no answer to a send, the chat's history decides, and nothing is sent a second time. With another account it starts over on standby and on trial.
- **When Telegram asks for fewer requests**, on-call waits as long as it says and goes on by itself.
- **Signed out**, for example because you ended the session under Devices, on-call stops there and you hear of it once.
- Without Lark, what needs you goes to Saved Messages. Answer it in the app or with `shikigami oncall answer`: what is written there is not read.
- People in Telegram count as private life until you move them to work on their card, and what is open there is not listed in the daily report.
- Messages of covered chats go to the AI that writes the replies, as in every chat app. Telegram's terms ask for the consent of those concerned.

## WhatsApp

**Beta: this has not run with a real account yet.** WhatsApp does not allow unofficial programs, so your account may be restricted. [Connect WhatsApp](platforms.md#whatsapp) in the app under **Settings > Chat apps**, or with `shikigami whatsapp connect`. The on-call tab then has a part for it with its own coverage, and trouble there does not touch the other apps.

- **It starts on trial**: drafts are shown and nothing is sent until you choose **Answer for real** in that part, or run `shikigami whatsapp oncall trial off`.
- **Direct chats**: `shikigami whatsapp oncall cover <name>` and `take back <name>`. `cover all` answers only people you have talked with.
- **Groups** are chosen one by one, under **Chats** or with `shikigami whatsapp oncall cover group <group>`. `cover all` leaves them out.
- **A pace**, to spare your account: 3 to 8 seconds between messages, 20 an hour and 100 a day at most, and the same text to at most 3 chats a day. It counts together with what sessions send. A reply over that is not sent, also not later. You get a notice with its text, and that chat waits for you.
- **Before each reply** it reads the chat again. A send without a clear answer is never repeated. With another account it starts over on standby and on trial.
- **The rest as in the other apps**: `shikigami whatsapp oncall followup` asks somebody later (numbers begin with h), `away` notes a leave, `style` learns how you write to people you chose.
- **Not there**: pictures and voice messages are not read, and requests cannot be answered in your chat with yourself. The daily report leaves out what is open in WhatsApp, as it may be private life.

## On-call in the Claude Code status bar

[claude-statusbar](https://github.com/leeguooooo/claude-code-usage-bar), in a version that supports Shikigami, shows on-call in every Claude Code session: how many people and groups are covered, and a link that pauses everything or resumes it. Cmd-click the name to open the on-call tab.

The links need macOS and a terminal that opens links, such as Rex. For them the service puts a small app, `~/Applications/Shikigami Links.app`, on Macs where the status bar is installed. Up to 0.31 it was called `Shikigami.app`, which is now the name of the Mac app; the service moves it. `oncall uninstall` removes it. Any web page can open such a link, so the one that pauses or resumes carries a code that stops working as soon as the state changes. Covering all chats is not offered there.

Other tools can read the same summary. It has no chat names, and exits with 1 when on-call is not installed:

```sh
shikigami oncall bar --json
```

## A session for each chat you hand over

On-call answers messages that arrive after the hand-over. For what was already waiting, handing over one person or group also opens a Claude Code session (Codex when Claude Code is not installed) in a Rex tab named after the chat. The tab is in the Rex window where you typed last, and does not take the place of the one you look at. It reads the recent messages, checks the facts and gives you a draft for each open item. It may look things up, run tests and change code on a branch of its own. It is told to send nothing and change nothing else until you agree in that session. That is an instruction, not an access control, so your agent's own permission settings still matter.

Replies you agree to go out with `shikigami oncall say`, so on-call keeps covering the chat. The session of a WeChat group does not wait for you: it answers by the rules above and asks you only what you have to decide. Covering all chats and drills open no sessions. Without Rex none open.

### A new session receives, an old one knows

When the session of a chat is woken, Shikigami compares the message with your other sessions: their project, the name of their tab and what they did last. It names at most two that may know. The session asks them for facts, decides itself what is said outside, and keeps internal things in. Open sessions come first, and of two that fit the one used last. Only if none of them fits, one closed within the last two weeks is named; it opens in the background and your screen stays as it is. If nobody knows, the session looks it up, and then asks you. All of this is compared on this Mac.

Sessions start in the directory on-call was installed from. To use another project, run `shikigami oncall project ~/code/app`.

Claude Code asks in a folder it does not know whether to trust it, and a session would wait there while you are away. Where the project is trusted, nothing changes. Where it is not, confirm it once with the button in the app. Until then, and where on-call has no project, sessions for chats can start in `~/.shikigami/desk`, which you confirm the same way: they are told to read the project's `CLAUDE.md` first and keep what it forbids or wants asked. If a session waits at the question all the same, you get a notification that opens its tab. Shikigami never answers the question for you.

## When on-call is not sure

In a direct chat some things only you can say: a permission, your opinion, your plans. The same goes for a fact that on-call does not have, and for something you are asked to do. On-call then sends nothing, also no "Let me check and get back to you", and tells you what they want and why it left that to you. If the chat has a session, that looks up what it can first and shows you a reply. Until you answer, the other person hears nothing. If you want them to get a short line first in some chat, tell the chat's session "in this chat, say first that I will get back to them", or run `shikigami oncall note <chat> 'Say first that I will get back to them'` (`shikigami wechat|dingtalk|slack|telegram|whatsapp oncall note` for those apps). An empty text takes the note away. Reply to that message with what to say. On-call writes it, sends it and tells you. 👍 means yes to them, 👎 means no answer is needed.

**What you answered once is shown to you the next time.** When somebody asks nearly the same in a direct chat, that message has one more line: "On Dec 20 you answered Alex: …". 👍 sends that again, and a reply of yours says something else. It takes your yes every time; nothing is answered by itself.

- Only the words you gave as the answer are kept, and only once the reply is out. A plain 👍, or what you wrote in the chat yourself, is not.
- They are kept for 60 days, counted anew when you agree to one again, in `~/.shikigami/oncall` on this computer, 200 at most.
- Nothing is kept that mentions passwords, money, accounts, family, health, papers, addresses, emails or long numbers, nor what held for that day, such as "tomorrow afternoon". This goes by words and can miss some.
- Work and private life stay apart. An answer with the name of whom it was for is shown only when they ask again.
- Questions are compared by the words they share. Other wording may be missed, and something else may be taken for the same: read it before you agree.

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

There are two ways to have messages sent for you. Choose in the Mac app under **Settings > Messages an AI sends for me**; without a choice there is no mark.

- **Marked, told apart**: a message starts with "[sent by AI]", or "[sent by AI, approved by me]" when you said yes to that text. The AI does not claim that you did something, and may say that a thing is yours to decide.
- **No mark, it is you**: the AI writes in the first person and in your voice, and goes on from what you said last. It never says that it will ask you.

On-call drafts, follow-ups and the sessions that follow a chat write by the setting of that chat. The words of the mark follow the language of the message (Chinese, English, Japanese, Spanish). A change holds from the next message on and can be undone.

- **Exceptions**: one person on their card on the **People** page, one group in its menu under **Chats**. Both can follow the general setting, have the mark, or not. A group's own setting comes before everything else. Somebody's setting counts for direct chats and all their linked accounts.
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
- You need not say which AI. Shikigami looks for Codex, Claude Code, OpenCode and Pi, then for Ollama, LM Studio and magpie if they are running, takes the first that works and does not change it by itself. Before the first learning the app lists what it found and lets you choose; later, change it under **Which AI** in the settings. magpie passes the text on to the model you choose, which may be elsewhere.
- The daily report, the dates and going through mail use a smaller model, to save your allowance: GPT-6.1 Terra with Codex, Haiku with Claude Code. Drafts that come with the mail list are written by it too; replies in chats, learning and follow-ups keep your model. It also says [whose a direct Lark message is](lark.md#who-gets-an-answer) when no rule does. A message with a deadline in which the small model finds nothing is read once more by yours. Now and then it notes a matter that waits for somebody as one that goes on. Switch it off under **Small model for sorting** in the settings. If your account may not use the small model, yours does the work. Nothing changes if you use another provider or already a small model.
- With a personal ChatGPT account, whether chats may be used for training goes by the setting in your ChatGPT account.
- The command lines of Grok and Gemini are not used for now: Grok still loads your skills and instructions with its tools off, and Gemini has not been tried.
- When your AI allowance is used up, the chat waits for your review and you are told once. The same message is tried again every ten minutes and a new one at once, so replies go on by themselves when the allowance resets. A message older than half an hour is not answered late: it is left to you.
- After ten messages within an hour in one chat, or the number you set for a WeChat group, on-call stops there and tells you until when, once a day for each chat. Then it goes on by itself with the last messages, ten at most and none older than half an hour. If you have answered meanwhile, it stays out as usual. A message that may have gone out counts, one that did not go out does not.
- If the chosen AI is too old for that, on-call writes no drafts. The chat waits for your review, and Lark and the app say why. Upgrade it, or choose another, to go on.
- A confined run cannot read project files. When on-call stands in for a session in a group, it answers from the chat and from what you have confirmed, and leaves the rest to you.
- Full coverage uses Lark message search with overlapping time windows. Search visibility, indexing delays, service quotas and connectivity affect delivery. Existing [Party groups](party.md#transferring-a-group) take priority, with global fallback for offline local owners. Independent watches keep their own routing. Separate foreground cover commands should be stopped before starting service coverage.
- The receiver handles new text and rich text, with up to three draft runs and a ten-send limit per chat in a rolling hour. A model can choose silence. Pictures, files and voice messages cannot be read: in a direct chat you get a Lark message to look yourself, in a group it is only noted, and later messages are handled as usual. A draft that fails the checks, ambiguous delivery and other review cases pause that chat for owner attention, and the on-call tab shows the reason. A handoff report contains up to twelve recent chat statuses. Inspect the original conversation for details.
- When reading messages gets stuck and nothing moves for ten minutes, the service starts itself again and goes on within seconds. `stuck` in `shikigami oncall status` says at which step it last stood. **Start on-call** in the app does the same at once.
- The service remembers for a minute who is logged in to Lark, for reading only. Before every message it asks again, and with another account nothing is sent.
- No application registration, second computer or separate worker account is required. The service cannot operate during sleep, a closed-lid suspension, logout or expired authentication. It does not guarantee an incident resolution, run deployments, or page a second person.
- `shikigami oncall status` shows the last poll, heartbeat, active scope, held chats, recent events and healthy minutes observed in the past 24 hours. A healthy minute means at least one successful control check with a recent poll. It does not prove a message was delivered in that minute. Local records are under `~/.shikigami/oncall`. Event metadata expires after seven days. Prompts are deleted when a run ends, its files within a day or so of the next run, and conversations that may be continued after two days. Your model provider keeps its own history.

## Rehearse with a second account

```sh
shikigami oncall install drill ou_test_contact oc_direct_chat oc_two_person_group
```

During a drill, even `cover all` uses a sender filter and only permits the two specified conversations. Before drafting or sending to the test group the receiver checks both people and rejects additional members or bots. Test a direct question, a group question, a manual reply during drafting, a follow-up and a restart. Verify delivery on the other account. End with `take back`. To leave drill mode, run the ordinary install command and confirm standby before choosing a live scope.
