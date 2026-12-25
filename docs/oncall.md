# On call from one Mac

English · [简体中文](oncall.zh-CN.md)

Use v0.4.0 or later for priority routing and offline fallback. For a [new installation](../README.md#quick-start), run the installer first. From v0.2.0 or v0.3.0 run `shikigami upgrade`. For earlier versions, rerun the installer. Verify the version with `shikigami --version`.

If you already have the macOS service installed, **do not reinstall the login item**. The installer refreshes matching running processes and preserves the current scope. Check `shikigami lark status --json` and `shikigami lark oncall status` after upgrading. Custom service managers can set `SHIKIGAMI_REFRESH=0` and restart their own processes.

After signing into Lark CLI and Codex, run the following once from a trusted Git checkout on your Mac. Installing or upgrading the binary alone never enables automatic replies.

```sh
shikigami lark oncall install
```

Keep the Mac awake, signed in and online. Sign into Lark CLI as yourself and send a note to yourself once so the conversation exists. OCS and Codex run as your user in the installation directory. Chinese replies require stop-slop. External conversations also require lark-cli-ext and the matching Lark account in Chrome. On macOS Rex runs the receiver in your user session when available. The login item watches the receiver. Reinstalling puts it back on standby.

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
| 🟡 Paused | Stopped for now and remembered. | **Resume** |
| ⚪ Turned off | Not covered any more, also when you cover all chats. | **Cover** |
| Back with you | You wrote in the chat yourself. | **Resume** |

Messages that arrive while a chat is paused, off or back with you are not answered later. **Pause everything** also pauses the groups that sessions follow. Resuming brings back the same chats. Stopping "cover all" goes back to the chats you had chosen before it. Turning off a group stops following it: you stay in the group and the session stays open.

You can say how a chat should be answered, for example "only banter, joke back". Tell the chat's session, which passes it on with `shikigami lark oncall note <chat> '<text>'` (`wechat` for WeChat). The tab shows it as 📝 beside the name. It stays through a pause and when you write in the chat yourself. It goes when you turn coverage of the chat off. When on-call leaves a message without an answer, the tab says why. If the other side of a direct chat may still be waiting, it wakes the chat's session. With no session running, you get a message in Lark.

### Trial: see the replies before they go out

**Trial** on the tab makes on-call write its replies without sending them. Lark and WeChat each have their own. What you answer yourself within 30 minutes is shown beside the draft, with a count of who answered what over 7 days. During a trial:

- Nothing is sent, and no session is opened for a newly covered chat. You answer as usual, and doing so does not hand the chat back.
- Groups that a session follows go on as before. On-call does not stand in for a session that is gone.
- Drafts that the reply checks would have stopped are marked.
- At most 10 drafts are started per chat and hour. Drafts and answers stay on this Mac and are deleted after 7 days.

**Answer for real** ends it, after you confirm. The same chats stay covered, from that moment on. `shikigami lark oncall trial` (or `wechat`) prints the comparison for an agent, `trial on` and `trial off` switch.

On a group that a session follows, **Show me first** makes every message of that session wait for your yes ([details](party.md)).

Two more buttons beside a chat take you there:

- **Session** opens the agent: the tab of the session that follows a group, or the [session for a covered chat](#a-session-for-each-chat-you-hand-over). If that one is closed, it opens again with its conversation.
- **Lark** opens the chat in the Lark app. Send a message there to take the chat back.

Switching to a tab in another Rex session needs Remote Control, in Rex Settings > General > Client Info.

## The Mac app

The [app](../app/README.md) has the switches of the on-call tab in a window and in the menu bar. It is a second way in: the service and the tab work without it. It needs macOS 13. [Install it](../app/README.md#install-and-update) apart from `shikigami`; it then updates itself.

The app starts `shikigami lark oncall app` and talks to it over a pipe, one JSON per line. Shikigami decides what needs your yes. It hands the app a question with an ID, and does nothing until the app returns that ID. The ID works once and for two minutes. It is void when anything else changes the coverage, when another question is asked, or when Shikigami is upgraded. The app also says which language it speaks, and what Shikigami tells it follows that; the on-call tab and Lark keep their own.

Its **Mail** page lists the mails that [sessions wait for](platforms.md#mail): the subject, the other side, the session that is woken, how long it still waits and when the last answer came. You can stop waiting there, and start the check for new mail when it does not run. The mails themselves are not shown. The page needs a Shikigami from after 0.35 and is hidden until then. Phones do not have it.

Only an app signed by the author of Shikigami may change anything. The signature of the program that started the command is checked again before every change. Any other program sees the state and may open a chat or go back to a [session](sessions.md), as every program of yours can. The exception is a home for trying things: when `SHIKIGAMI_HOME` and `OCS_HOME` are both set and lie outside your real ones, any build may use the switches there.

### On your phone

The Mac app can let your iPhone switch on-call and answer requests. There are two ways to connect it:

- **At the Mac**: in the app's settings, choose Phone > Show code and scan it with Shikigami on the phone.
- **From anywhere**: ask any session for the login link of your phone, also while the Mac is locked. It runs `shikigami lark oncall phone` and gives you the link. Open it on the phone.

The phone then shows six digits. You get the same digits in your own Lark chat, on the on-call tab and in the Mac app, and nothing is paired until you agree in one of these places. In Lark, react with 👍 or reply with the digits. A link works for 30 minutes and for one phone. You may leave the phone's app to answer: it waits, and connects when you come back.

Whoever can use your Lark account can agree there, as with [requests of sessions](#decisions-that-sessions-need-from-you). Without on-call in Lark, you agree on the Mac.

The phone talks to the Mac app, and the Mac app to its own `shikigami lark oncall app`, so the rules above apply to a phone as well. The Mac has to be awake and online with the app running. A phone can pause and resume, cover and leave chats, change to a trial, and agree to or refuse requests. It cannot trust people, manage tags or what was learned, or open anything on the Mac. Remove a phone in the same settings, and its connection ends at once.

The connection is [Tailcat](https://github.com/tailscale/tailcat), encrypted from the phone to the Mac and without an account. It is direct when the networks allow it. Otherwise it goes through Tailscale's free relays, which cannot read it, are limited in speed and come without a guarantee. The Mac app contacts them only while a phone is paired or a link is open. The link opens a page on GitHub that hands it to the phone's app. The secret in it is behind the `#`, which browsers do not send.

There is no download of the phone's app yet. The [app's README](../app/README.md#the-phone) says how to build it.

### What this does not stop

This keeps other programs from using the command as a shortcut. It does not stop one that already runs as you and controls the signed app's window.

## Who does what

Shikigami can work out from your Lark chats what you and your colleagues are responsible for, so that sessions and on-call know whom something belongs to. Nothing is read until you press **Get to know** on the on-call tab and confirm.

- **First reading.** The chats you wrote in during the last 30 days, at most the 40 busiest and the newest 300 messages of each. One chat at a time, which can take half an hour. Replies to people go on meanwhile.
- **After that** it looks every four hours and reads on where it stopped, once a chat has at least six new messages. When someone took something over, the old entry is dropped, or you are asked if you had confirmed it.
- **An entry has four parts**: project, area (frontend, backend, app, testing, product, design, ops or any other word), module and details. Each can be empty, and somebody can have a different part in each of several projects. Older entries of one sentence go on working.
- **You confirm.** What is read out of a chat is a guess, listed on the tab with **Right** and **Wrong**. Drafts only use what you confirmed. A wrong one is not brought up again. Entries without support for 60 days count as possibly outdated.
- **Change one part.** **Show the … noted** lists everything by person or by project: who does the frontend, who the backend, who has which module. **Change**, or a click on a name in a project, lets you replace one part. That counts as your yes, and the AI does not change it back. Entries with a "?" are guesses.
- **Two names, one project.** When the AI takes two names for one project it asks you. You can also press **Same as another** in the list by project. Both names are understood from then on. `know same … off` separates the names again; entries that were joined stay under the first until you change them.
- **Say it once.** Tell any session "Karl has the login backend of Shop now" and it notes it with `shikigami lark oncall know add`. Such an entry counts as confirmed.
- **Where it is used.** When a group message names a project or module, the wake of the session says who is responsible for it. Drafts look at those entries first. Both use only what you confirmed.
- **Your own style** is learned from lines you typed yourself. Messages that agents sent under your name are left out.

```sh
shikigami lark oncall know Shop backend                             # who has the backend of Shop, confirmed and guessed
shikigami lark oncall know Karl                                     # Karl's projects and modules
shikigami lark oncall know add <name|me> ['<what exactly>'] [--project <name>] [--area <area>] [--module <name>] [<id it replaces>]
shikigami lark oncall know edit <id> [--project …] [--area …] [--module …] [--text …]   # '' empties a part
shikigami lark oncall know same '<project>' '<other name of it>' [off]
shikigami lark oncall know wrong <id>
```

The text of the chats goes to the model that writes the drafts. The notes stay on this Mac. The model is told to leave out private life, judgements of people and secrets. Entries have no effect on whom you trust. **Stop learning** keeps the notes, **Forget everything** (under the list) deletes them. WeChat is not read.

## Tags

**Tags** beside **Who does what** on the on-call tab says what people are to you. Press **Tag somebody**, pick a person and then a word such as Boss or Client. For any other word, tell a session: "tag Karl as supplier".

- **The AI tags too.** While it reads your chats it guesses one tag per person, shown with a "?". Answer with **Right** or **Wrong**. Once you have said something about the tags of a person, it adds no more to them.
- **Each tag has a rule** that you switch with a click: **Send as usual**, **Show me requests to them first** or **Show me everything first**. Boss and the like start with the second, all others with the first.
- **Guessed tags hold messages back too**, since a rule only makes a message wait for you. Drafts take into account confirmed tags only.
- What a session sends in a group waits for your yes and then goes out. On-call does not send its own draft to such a person and asks you to answer. A tag never makes anybody trusted.

```sh
shikigami lark oncall know tag <name> '<tag>' [off]
```

## Decisions that sessions need from you

Sessions look things up, run tests and change code on their own branch without asking. For a production release, deleting data, money, access or secrets, or when the permission check of its host (such as Claude Code) stopped it, a session can put the request to you instead of waiting in its own tab. It is told to put what belongs together into one request:

```sh
shikigami lark oncall ask 'Release v1.2 to production. Restarts for 10 s. Undo: switch back to v1.1.'
```

The request goes to your own Lark chat and appears at the top of the on-call tab, with a notification on the Mac. Answer with 👍 or 👎, reply to the message in your own words, or use the buttons on the tab. The answer wakes that session.

- **At the Mac?** When you used it in the last three minutes and it is not locked, a request that would go out at once comes as a notification there first, and on the tab. If you do not answer within five minutes, it goes to Lark, without a second notification. When you are away, or it cannot be told, both come at once. At night nothing is added: what can wait and is still open at 23:00 joins the list in the morning. Shikigami reads only the time since your last input and whether the screen is locked. If you do not allow notifications for Script Editor on the Mac, only the tab shows the request during those five minutes.
- **Not now?** Reply "ask me tomorrow", "later" or "ask me again at 15:00", or use the buttons on the tab. You get one line that says when, and the request comes up again then. Until that time it is neither a yes nor a no, it does not hold up other requests, and 👍 or 👎 still works. "Later" is an hour, not at night. A reply to a list puts off all of it. "Do it on Friday" is an answer and goes to the session.
- **Somebody else can decide.** For a group, a project or everywhere you can name people whom sessions ask instead of you. High-risk matters still come to you unless you switch that on. See [Let somebody else decide](delegates.md).
- **Free hand.** A switch on the on-call tab and in the Mac app, under Settings > Trust. While it is on, every session does what can be undone without asking you, including production releases, changes to test systems and access opened for a while. Each step is noted first with how to undo it, and you get the summary at 9:00 and 21:00. Deleting data, spending, revoking a key in use and anything else that cannot be undone is left undone, and no message asks you about it. It is in the same summary, with what exactly cannot be undone. Reply "do 1" to have number 1 done; 👍 on the summary does nothing. What still comes to you at once: a phone that wants to connect, a step that the session's own permission check stopped, and messages of a chat set to **Show me first**. Requests that waited when you switched it on go back to their sessions, neither agreed to nor refused. Switch it off at any time, or reply "stop" to the summary. The session itself judges what can be undone, and Shikigami cannot check it.
- **One yes for a kind of work.** For an incident or a rollout a session asks once: `oncall ask --for 24 --with <sessions> '<scope>'`. After your 👍 the named sessions do what is in the scope for those hours (72 at most) without asking, if it can be undone. Before each step they note what they do and how to undo it. You get a summary at 9:00 and 21:00, only if something was done. Reply "stop" to the request or to the summary, or use **Take back** on the tab, and it ends at once.
- Deleting data, spending, access, reading or changing secrets, what cannot be undone and what affects normal users are not part of it and still come to you. Shikigami tells the sessions so and keeps their notes, but it cannot check what they really do.
- **Single requests come as one list**, at most every half hour, every two hours while the last one is unanswered, and not between 23:00 and 8:00. The tab shows them at once. 👍 agrees to all, 👎 to none, and a reply such as `1 3` agrees to those and refuses the others.
- An answer in Lark reaches the session within seconds, and within about 20 seconds once the request is older than an hour.
- A session that asks a fourth time within a day is told to ask for the kind of work instead.
- An answer to a single request holds for exactly that request. If the plan changes, the session has to ask again. After three days without an answer the request lapses.
- A session that coordinates others can ask for one of them: add its address after the text. The answer goes to that session.
- `shikigami lark oncall asked <id>` shows the recorded answer, so a session need not take another agent's word for it.
- **No more questions about read-only work.** A request that the session marks with `--read-only` has one more answer: 📌 in Lark, or **Stop asking for this session's read-only work** on the tab. It agrees to this request, and for 7 days further read-only requests of that session are agreed to at once, without a message in Lark. The tab shows how often it was used and the latest ones. **Take back** ends it. Another session does not inherit it, and it does not cover requests that another session makes for this one.
- Read-only means no writing, deleting, messages, releases, spending or values of secrets. The session says so itself and Shikigami cannot check it, so allow it only for a session you trust with that. Everything else is asked one by one as before.
- It does not replace your agent's permission checks. With `--blocked` a session says that such a check stopped it, so that you see why it asks. These requests always come to you. If the host still refuses after your yes, the session stops and you approve it or say so there.
- Only your own account's reaction or reply counts. A program that can already use your Lark login on this Mac could fake one, so this is no protection against a hostile agent.

## Follow-ups: ask somebody later

Tell any session "ask Karl tomorrow at nine if it is done". It notes the follow-up with one command and tells you the person and the time it understood. In Lark you can send yourself the same:

| Send yourself | What it does |
| --- | --- |
| `Shikigami tomorrow 9am ask Karl if it is done` | Notes a follow-up |
| `Shikigami every weekday at 9:30 until Jan 15 ask Karl if the report is out` | Repeats it |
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

The on-call tab lists the follow-ups, with **Change time** and **Cancel**. **Pause everything** and a trial stop them too. Handing chats back does not, since you asked for them separately. They need the on-call service. If it is not installed or not running, the command says so and notes nothing. For agents: `shikigami lark oncall followup` (`add`, `list`, `move`, `cancel`, `chase`).

WeChat works the same with `shikigami wechat oncall followup`, or "Shikigami tomorrow 9am on WeChat ask Karl …", once WeChat on-call is set up. Differences: answers are noticed within about 5 minutes, it waits while the WeChat window is in front, any message by others in a group counts as an answer, and tags and **Show me first** do not apply.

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

Agents can read the list with `shikigami lark oncall trusted` (or `wechat`). There is no command that adds someone.

## WeChat

On a Mac with wechat-use set up (`wechat-use init`) and WeChat open, the on-call tab has a second part for WeChat. It works like the one for Lark, with its own coverage:

- **Cover a person** and **Cover a group** list recent chats. Every new chat asks you to confirm. Or run `shikigami wechat oncall cover <name>`, `cover group <name>` and `take back <name>`.
- **Cover all** answers direct chats, and only where you have written before (going by the last 50 messages). Official accounts and strangers get no reply. Family and friends are included: turn off the ones that you want to answer yourself. Groups are always chosen one by one. The command is `shikigami wechat oncall cover all`.
- While somebody is covered and that WeChat is closed, Shikigami opens it in the background, at most once in 30 minutes. If it then waits for a sign-in, you get one message in Lark: signing in is up to you. To keep WeChat closed, pause or turn off its coverage first.
- Before each reply Shikigami checks that the account and the recipient are still the same. With another account signed in, WeChat starts over on standby.
- WeChat refuses to send while its window is in front. The reply waits, goes out once you switch to another window, and is given up after 30 minutes.
- Pictures, voice messages, transfers and other messages that are not text wait for you. You are told in Lark, like about every chat that needs you.
- Writing in the chat yourself hands it back to you. `Shikigami take back` in Lark and the pause link in the status bar stop WeChat too. The Lark menu itself covers Lark chats only.

Replies go out through your personal WeChat account. WeChat does not offer this officially and may restrict accounts that it takes for automated. Start with one chat that you can keep an eye on.

## On-call in the Claude Code status bar

[claude-statusbar](https://github.com/leeguooooo/claude-code-usage-bar), in a version that supports Shikigami, shows on-call in every Claude Code session: how many people and groups are covered, and a link that pauses everything or resumes it. Cmd-click the name to open the on-call tab.

The links need macOS and a terminal that opens links, such as Rex. For them the service puts a small app, `~/Applications/Shikigami Links.app`, on Macs where the status bar is installed. Up to 0.31 it was called `Shikigami.app`, which is now the name of the Mac app; the service moves it. `oncall uninstall` removes it. Any web page can open such a link, so the one that pauses or resumes carries a code that stops working as soon as the state changes. Covering all chats is not offered there.

Other tools can read the same summary. It has no chat names, and exits with 1 when on-call is not installed:

```sh
shikigami lark oncall bar --json
```

## A session for each chat you hand over

On-call answers messages that arrive after the hand-over. For what was already waiting, handing over one person or group also opens a Claude Code session (Codex when Claude Code is not installed) in a Rex tab beside the on-call tab, named after the chat. It reads the recent messages, checks the facts and gives you a draft for each open item. It may look things up, run tests and change code on a branch of its own. It is told to send nothing and change nothing else until you agree in that session. That is an instruction, not an access control, so your agent's own permission settings still matter.

Replies you agree to go out with `shikigami lark oncall say`, so on-call keeps covering the chat. Covering all chats and drills open no sessions. Without Rex none open.

Sessions start in the directory on-call was installed from. To use another project, run `shikigami lark oncall project ~/code/app`.

## When a group's agent is gone

When a Claude Code session in Rex follows a [Party group](party.md), Shikigami keeps the two together:

| What happened | What Shikigami does |
| --- | --- |
| `/clear`, or Claude Code started again in the same tab and directory | The group moves to the new session with its settings, except `party trust`. |
| Rex or the Mac restarted | If the session is not back after about three minutes, it opens again with the same options and the same conversation. Paused groups stay closed. |
| You closed the session | Nothing opens by itself. The group gets a **Reopen** button on the on-call tab, which continues the same conversation. |

Switching to an older conversation with `/resume` does not move the group. A session started with an option Shikigami does not know is not reopened, and has no button.

After about half an hour the receiver asks you in your self-chat what to do. Tap one of the reactions:

| Tap | Action |
| --- | --- |
| 🔥 | Reopen the session and keep following. Only offered when that is possible. |
| 👋 | Stop following. You stay in the Lark group and nothing is posted there. |
| 🎉 | Choose an online session to take over. Sessions in the same project come first. The group's settings are kept, except `party trust`. |
| ☕ | Leave it as it is, with no more reminders for that session. |

Nothing changes until you tap. An unanswered reminder comes back after a day. The check needs the on-call service installed. It also runs on standby and does not turn on automatic replies. Sessions on other computers are not checked.

## Send a private message to yourself

| Message | Effect |
| --- | --- |
| `Shikigami cover Alex` | Cover one direct chat by exact contact name. |
| `Shikigami cover group Login QA` | Add an existing group by exact title. |
| `Shikigami cover all` | Replace the selection with Lark-wide discovery, including new conversations. |
| `Shikigami take back group Login QA` | Leave that group to you while continuing elsewhere. |
| `Shikigami status` | Show scope and conversations awaiting you. |
| `Shikigami take back` | End coverage and return a short handoff report. |

Chinese examples include `式神 接管小林`, `式神 接管群 登录联调`, `式神 接管整个 IM`, `式神 接管状态` and `式神 我回来了`. The same phrases work after `shikigami lark oncall` in a terminal. Only commands from your own private self-chat control the receiver. Wait for confirmation before leaving: it takes a few seconds, or about 20 when that chat was quiet for an hour. A tap on a menu older than an hour takes as long.

Send an ordinary message in a covered conversation to reclaim just that conversation. The receiver checks for new activity before sending, cancels a pending draft when you step in and leaves the chat on hold until explicitly covered again. A send already in transit can still arrive. To hand all conversations back from a terminal, run `shikigami lark oncall off`. To remove the login item, run `shikigami lark oncall uninstall`.

## See who is covered

Forgot the commands? Send just `Shikigami` or `式神` to yourself for the current scope and a short menu. You can also ask `Shikigami who are you covering?` or `式神现在接管了哪些群？`. Questions only display information.

Send a status request to yourself in Lark, or run `shikigami lark oncall status` for JSON. The `coverage` object separates direct chats, groups, chats back with you, items awaiting review and independent Party or reply listeners. A conversation with both listeners appears once. A listener keeps its own routing even when on-call coverage is off. During global coverage, speaking yourself pauses the Party route in that group. Use `shikigami lark party resume oc_example` to restore it. An explicit per-chat exclusion takes precedence until you re-enable that chat. Under global coverage the names are conversations discovered since activation. New chats can still arrive. For long lists ask for the next page with `Shikigami status 2`.

| Language | Help | Status | Cover a group | Cover all | Take back |
| --- | --- | --- | --- | --- | --- |
| English | Shikigami help | Shikigami status | Shikigami cover group QA | Shikigami cover all | Shikigami take back |
| 中文 | 式神 帮助 | 式神 状态 | 式神 接管群 QA | 式神 接管整个 IM | 式神 我回来了 |
| 日本語 | Shikigami ヘルプ | Shikigami 状況 | Shikigami 対応 グループ QA | Shikigami 対応 すべて | Shikigami 解除 |
| Español | Shikigami ayuda | Shikigami estado | Shikigami cubrir grupo QA | Shikigami cubrir todo | Shikigami retomar |

Control replies use the language of the command. The latest recognized self-chat command also sets the language for review alerts. Contact and group names keep their original spelling. When drafting a reply to a colleague, the model is asked to follow the sender’s language independently.

## Scope and operating limits

- This is **live automatic messaging** from your account. Use only with conversations whose contents you are authorized to process with your model. It runs in your current environment. Choose a trusted checkout and review the host's tool permissions. The prompt asks for a draft only. Do not rely on a prompt to enforce access controls.
- Full coverage uses Lark message search with overlapping time windows. Search visibility, indexing delays, service quotas and connectivity affect delivery. Existing [Party groups](party.md#transferring-a-group) take priority, with global fallback for offline local owners. Independent watches keep their own routing. Separate foreground cover commands should be stopped before starting service coverage.
- The receiver handles new text and rich text, with up to three draft runs and a ten-send limit per chat in a rolling hour. A model can choose silence. Pictures, files and voice messages cannot be read: in a direct chat you get a Lark message to look yourself, in a group it is only noted, and later messages are handled as usual. A draft that fails the checks, ambiguous delivery and other review cases pause that chat for owner attention, and the on-call tab shows the reason. A handoff report contains up to twelve recent chat statuses. Inspect the original conversation for details.
- The service remembers for a minute who is logged in to Lark, for reading only. Before every message it asks again, and with another account nothing is sent.
- No application registration, second computer or separate worker account is required. The service cannot operate during sleep, a closed-lid suspension, logout or expired authentication. It does not guarantee an incident resolution, run deployments, or page a second person.
- `shikigami lark oncall status` shows the last poll, heartbeat, active scope, held chats, recent events and healthy minutes observed in the past 24 hours. A healthy minute means at least one successful control check with a recent poll. It does not prove a message was delivered in that minute. Local records are under `~/.shikigami/oncall`. Event metadata expires after seven days. OCS and your model host keep their own histories.

## Rehearse with a second account

```sh
shikigami lark oncall install drill ou_test_contact oc_direct_chat oc_two_person_group
```

During a drill, even `cover all` uses a sender filter and only permits the two specified conversations. Before drafting or sending to the test group the receiver checks both people and rejects additional members or bots. Test a direct question, a group question, a manual reply during drafting, a follow-up and a restart. Verify delivery on the other account. End with `take back`. To leave drill mode, run the ordinary install command and confirm standby before choosing a live scope.
