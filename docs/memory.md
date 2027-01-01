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

### Choose recordings

The AI recorder of WeType writes a summary of every recording. Press Choose on the same page to list them all, with when they were made, how long they are and whether they were read. Tick one, several or all. Under each recording you then see what was decided, who does what and what is still open, each with the words of the summary.

- **You are asked first.** Before anything is read you see which AI gets it. It reads the written summary, not the sound.
- **The words are checked.** Nothing is kept unless its words stand in the summary, and the numbers as well. What the summary itself calls uncertain is listed as open.
- **Put it right.** Delete what is wrong, and it does not come back when the recording is read again. With "Do not read" a recording is left out, and what was kept from it goes.
- **Updated.** A summary that changed later is marked. Read it again to replace what was kept.
- **By themselves.** Once you turn that on, new recordings are read as soon as they have a summary. It looks back 7 days and reads up to 20 a day.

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
