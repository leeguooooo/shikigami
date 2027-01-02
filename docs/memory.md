# What Shikigami remembers

English · [简体中文](memory.zh-CN.md)

The Memory page of the [app](../app/README.md) shows your matters: what was settled, with whom, in which chat, in which session, and which of your notes belong to it. Ask in your own words, or open a person on the People page: their card has a small map with them in the middle. "Open the map" shows it large, and one step back is the card again. Where no daily report has a matter with them yet, the card says so.

It opens as a map. One thing is in the middle, around it what belongs to it, and further out what that brings to mind. Point at one to read why it is linked, press it to go on from there, and go back with Esc or ⌘[. At the top you can show only what is still open, only matters, only people, or only chats and sessions. What is still open has an outline and says for whom it waits, and what is done is paler. Mention something at the top and press Return to begin there. "List" shows everything one below the other. The page remembers which of the two you used last.

```sh
shikigami recall                     # the matters, open ones first
shikigami recall refund timeout      # those that fit, with people, sessions and notes
shikigami recall show <id>           # one matter: how it went, and what belongs to it
```

You can also ask any agent session: "how did we settle the refund timeout?"

It works with any chat app, with several, and with none: what your agent sessions did is enough.

What nothing was heard of for a week stands below the rest, under "Nothing heard for a while". It is not taken for done. What waits for you stays among the open ones for a month. A date ahead keeps a matter there too, and when you say in the daily report that it is not over, the week starts anew.

## Notes

Notes are what you ask your AI to remember. [memory-use](https://github.com/leeguooooo/memory-use) keeps them, and every Claude Code and Codex session can look them up. Press Start on the Memory page and agree once. No account is needed.

- **On this computer**: they are in `~/.local/share/memory-use/notes` by default. The page says how many there are and opens the folder.
- **In a repository of yours**: for a copy, or for several computers, press "Sync to my repository". Shikigami installs `gh`, GitHub's own program. You sign in and create the repository on GitHub's page yourself. Only private repositories are taken, notes that are there already stay, and from then on it syncs every 15 minutes. For GitLab, Gitea and others, paste the address.
- **Not synced**: the page says why, for example that the sign-in ran out, that there is no connection, or that the repository is public now. The notes are still on this computer.
- **You use memory-use already**: it is found, and there is nothing to set up. If it is too old, the page offers the update.

A new Mac has no git and python3. Apple then shows a window of its own to install them, and Shikigami says so before you agree. If the notes stay only on this computer, you are told once, after five days.

### Bring in from elsewhere

You are asked once right after Start. Later, press Import in the same place.

| From | |
| --- | --- |
| The memory of Claude Code | By project. Project status is not ticked. |
| The memory of Codex | Summaries of sessions are not ticked. |
| CLAUDE.md, rules and AGENTS.md | Not ticked, as the AI reads them anyway. |
| A folder of Markdown | Such as an Obsidian vault. Hidden files and links are not read. |
| ChatGPT and Claude on the web | The memory in an exported file, if it has one. Chats are not read. Otherwise copy what the web app lists under Memory and paste it. |

First you see what there is and how much, and only what you tick is read. Then it is listed by project, with one tick for each. Open one to see every entry. Nothing is saved before you press Save. What is there twice becomes one, and what is among your notes already is left out. Where a note has the same name, you see both and choose; yours stays if you do not.

What looks like a password or key stays out, and so does what has the number of a document or card, or an address. You are told how many there are and in which file. This goes by rules and not by an AI, so it can miss something: have a look before you save. The original files are only read.

Every note says where it came from. A whole import can be taken back. Notes that you edited stay, and those that were replaced hold again. If your notes are synced, the history of the repository still has them.

### Import a Lark Minutes summary

Save only the generated summary as a UTF-8 text file. Check it for private details and leave out transcripts and audio. Put the title first, then any of the headings Summary, Decisions, Action items and Open questions on separate lines. Use one item per line, 4–120 characters each, without colons in the title or items. The limits are 40 items and 32 KiB.

```text
Tea shop meeting
Decisions
Open in March
Action items
Prepare the opening menu
```

Supply the meeting time with its time zone and confirm the file contains only the summary. The same title and time replace the previous import.

```sh
shikigami minutes import 2026-12-11T12:00:00+08:00 --summary-only < summary.txt
shikigami minutes list
```

Use an ID from the list with `shikigami minutes show <id>` to see the source and items or `shikigami minutes forget <id>` to remove the import. The original file stays intact. Local memory search reflects changes on its next refresh. General summary lines and uncertain items stay open. No recording or Lark sign-in is needed. Imports stay out of AI answers, outgoing messages, promises and system reminders.

Optionally add `Attendees: Lin, Jay` immediately after the title and use `@Lin Prepare the opening menu [2026-12-14]` for an assigned task. An assignee alone does not establish attendance. Use `show` to find task IDs and review selections. Both options below start off. Replace `on` with `off` to withdraw either choice. Reimporting resets choices and completion status for that meeting.

```sh
shikigami minutes daily <meeting-id> on
shikigami minutes todo <meeting-id> <task-id> on
```

The first adds the meeting, decisions and counts of tasks and open items to that day's local report. The second adds one task to your desktop to-dos, where you can open the source summary.

### Choose recordings

The AI recorder of WeType writes a summary of every recording. Press Choose on the same page to list them all, with when they were made, how long they are and whether they were read. Tick one, several or all. Under each recording you then see what was decided, who does what and what is still open, each with the words of the summary.

- **You are asked first.** Before anything is read you see which AI gets it. It reads the written summary, not the sound.
- **The words are checked.** Nothing is kept unless its words stand in the summary, and the numbers as well. What the summary itself calls uncertain is listed as open.
- **Put it right.** Delete what is wrong, and it does not come back when the recording is read again. With "Do not read" a recording is left out, and what was kept from it goes.
- **Updated.** A summary that changed later is marked. Read it again to replace what was kept.
- **By themselves.** Once you turn that on, new recordings are read as soon as they have a summary. It looks back 7 days and reads up to 20 a day.

What is to be done goes on from there. Nobody is written to.

- **Yours** goes to To-dos. So does what nobody was named for, marked as unsure, for you to decide.
- **Somebody else's** goes to In hand, with who said they would do it. If there is a date, you are reminded once, at six that evening.
- If that is wrong, press "This is mine" or "Not mine" there. The name counts that way from then on. Deleting the line takes its to-do back too, unless you ticked it off.
- Only recordings of the last 7 days do this. An older task becomes a to-do only when you press "This is mine".
- The daily report lists the meetings of the day under "Recorded meetings", with what was decided.
- On the memory map, a recording links to the people named on its tasks. A name or alias must match exactly one person. If two people share the name, neither gets a link.
- A line such as `Attendees: Lin, Ana` links the recording to uniquely identified participants. A mention elsewhere does not count. The map also links a recent matter with the same person if its full title (at least four characters) appears in the meeting title. Its chats are one step away.
- Matter details show related meetings and the last chat, newest first. If the latest meeting has decisions or tasks that differ in wording from the chat summary and the times are clear, a hint identifies the newer source. When a single explicit date, time, quantity with units or switch state changes in otherwise matching text, the detail recommends the later source. Open the sources to check. The outcome stays as written. Recording hits are excluded from AI answers.

What was kept can be searched, also with `shikigami recall`, and says which recording it is from. Recordings have no place, so it says that the place is not known. All of it stays on this computer. It takes memory-use, which is updated first if it is too old.

## Where it comes from

| What | From |
| --- | --- |
| Matters, and what came of them | The [daily report](oncall.md). Without daily reports there are no matters, and the page says so. |
| People | The People page. Work and private life stay apart, as they do there. |
| Dates | The Dates page. One belongs to a matter when it is about the same thing, whichever chat it was agreed in. From another chat, more of the words have to fit. |
| Sessions | The Claude Code and Codex sessions that worked on it |
| Recordings | Those you [chose](#choose-recordings), and new ones if they are read by themselves |
| Notes | Your memory-use notes, which you can [start](#notes) on the same page. A note belongs to a matter when a session of it named the file and the note is about the same thing. |

Words tie matters together as well: what the daily report files a matter under, up to three particular things that it names in it, and the project. Where such a word stands in the title or the outcome of another matter, that one gets it too. Spellings that differ only in case, spaces or hyphens are one word. Names of people, numbers, sums and whatever is private are never words, one that is in more than 12 matters and a tenth of them all is left out, and work and private life share none. The words come with the daily report and take no question of their own.

Every link says why it is there. When Shikigami is not sure, it makes no link.

Everything also says where it comes from: which chat in which app, which session or which note, who said it, and when. If it came up in several places, all of them are listed. What an AI put together and what you wrote are marked apart. What is not known is left out. `shikigami recall` shows the same.

## One matter under several names

A matter that goes on for days is often called something else each day. The daily report joins its days when it is made, and looks back a month for that. What it missed is joined later: without an AI where the words and the place are the same, else in the question for the next report, so it takes no extra one. When the AI cannot tell, the page asks you, at most once a day, and it can wait. After two weeks it stops asking.

## Put it right

- **Rename** a matter, and it keeps your name for it.
- **Give a word another name** on the map. If it is the name of another word, the two become one, and "Part" undoes that.
- **Drop a word** you do not want. The daily report does not use it again either. The list has the dropped ones, to put back.
- **Cut** a link, and it does not come back.
- **Split off** a day that is about something else. It becomes a matter of its own and is not joined again.
- **Forget** a matter, and it is gone with its links and its search entries. It is not built again. The daily report, the session and the note it came from stay where they are.

```sh
shikigami recall forget <id>
```

## What stays private

Everything is in `~/.shikigami/oncall/memory.sqlite` on this computer, and what was kept from recordings in `meetings.sqlite` beside it, readable by you alone. None of it is in the anonymous counts. Text that looks like a password, a key or a code is left out, so it cannot be found here either.

Searching uses no AI. Only the button for a short answer gives the entries that were found to the AI you chose for sorting.

## A decision draft for one attendee

Use `shikigami recall <words> --json` to find the meeting reference. Run `shikigami minutes decisions <ref>` for decision positions and IDs only. In a session, request one local draft for a covered Lark direct chat.

```sh
shikigami lark oncall memory cite <decision-id> person <name>
```

The person must uniquely match an explicit attendee and the chat account. The meeting must have a known time within the last 120 days. Groups, sensitive content and uncertain decisions are excluded. The request omits the decision text. After the owner approves in the app or in Lark, the same session may repeat the command once within 30 minutes of the original request. Review the dated draft against any later changes. The command never sends a message or releases the whole meeting, original audio or supporting quotes.

## Older matters and shared groups

The list exposes the full indexed history. On desktop, choose a date range or browse 40 matters per page. On a paired phone, select a month and load 30 visible matters at a time. Dates refer to the latest activity on each matter. The map samples recent topics, long-running work, unresolved questions and recurring people or projects.

With WeChat learning already on, a completed sweep can refresh group categories from the shared groups in the contact snapshot, up to 24 contacts per idle tick. Only known direct contacts get these membership hints. No additional message history is needed. A shared family, school or gaming group does not establish kinship or friendship. Exact kinship labels may suggest a couple. Confirm, reject or undo that link on the card without merging the contacts.
