# Shikigami for Mac

## 0.53.0

- Browse the full matter history with date ranges on desktop and a month picker on paired phones. The map mixes recent work with recurring topics, people and unresolved matters.
- Shared group types are clues, not confirmed relationships. Clear family labels can suggest a couple for you to confirm, reject or correct.

- WeChat setup distinguishes missing components, permissions and an unconfirmed account. Continue setup opens the relevant setup window.
- Website verification expires after 30 minutes. Concurrent sign-in attempts in one browser no longer overlap.
- A session can request a one-time meeting decision draft for a verified attendee in a covered Lark direct chat. Nothing is sent automatically.
- Tested with simulated accounts. Live WeChat rejection and browser sign-in were not verified.
- Needs shikigami 0.109.0.

## 0.52.0

- The menu bar panel follows the display you clicked. Settings shows installed AIs that still need sign-in and refreshes after you return.
- Choose which imported meeting summaries and tasks appear in local daily reports and to-dos. Review a changed date, time, amount or switch in Memory.
- Confirming on-call for a WeChat chat clears an obsolete queued handoff. A changed account invalidates previous WeCom drafts and unverified Moments replies.
- Tested with fictional data. Multi-display placement and real sign-ins still need device checks.
- Needs shikigami 0.108.0.

## 0.51.0

- People on the phone opens on the same rings as the desktop. Contact cards show impressions by date and an interactive preview of related matters. Contact thumbnails are fetched on demand and kept off disk.
- The phone Memory map shows two rings. Tap to see why a link is there, then tap again to explore it. Search results and answers now share a page.
- Phone views tested with fictional data in four languages. No physical phone was used.
- Needs shikigami 0.107.0.

## 0.50.0

- On your phone, switch between a list and a map of the people you talk with. Filter by work, private life or how often you talk.
- Follow a daily report matter through its timeline, people, topics and projects. Search or ask a question to see matching summaries with sources.
- Edit a card or rename a matter from a paired phone. Confirm before clearing, forgetting, merging or splitting.
- Tested with fictional data in four languages. Pairing and navigation on a physical phone remain unverified.
- Needs shikigami 0.106.0.

## 0.49.0

- WeChat distinguishes an incomplete history from a chat with no recent messages.
- WeCom link cards show their titles and sender when available. A missing sender or a card alone no longer starts a draft.
- On Windows, click a notification to see the corresponding request in the read-only trial.
- Tested with simulated messages and notifications. Live delivery and native notification clicks are unverified.
- Needs shikigami 0.105.0.

## 0.48.0

- Open People and Memory on your phone from Overview. Search daily report topics and progress, or see related work on a person’s card. Tap a card to see impressions, current phone numbers, email addresses and birthdays. Quotes and recordings stay on the Mac.
- The memory map links recordings to named attendees and task owners. Uncertain items remain open.
- When a website needs manual verification, check the site and purpose on the phone and complete verification on the original page.
- WeChat Moments can reply to simple compliments after a successful manual reply. The switch is off by default. Uncertain replies stay blocked after a restart.
- Open the Rex tab where Codex needs you to review a folder or hooks.
- Tested with simulated data. A real phone, real recordings, website sign-in and live Moments replies remain unverified.
- Needs shikigami 0.104.0.

## 0.47.0

- The Memory page lists the recordings of the WeType AI recorder. Tick some or all, and the AI reads their written summaries and keeps what was decided, who does what and what is still open, each with the words it comes from. Delete what is wrong on the spot. New recordings can be read by themselves. Tasks from recordings go to To-dos, what others promised goes to In hand, and the daily report lists the meetings of the day. If a task has the wrong person, press "This is mine" or "Not mine".
- When a session proposes a kind of work it will do again, you can now agree to all of it on a registered phone, with your face or fingerprint. It holds for one project and at most 7 days, and you can take it back at any time. Deleting, spending, access and keys still come to you each time. When the sign-in to Lark, DingTalk or WhatsApp expires, you can sign in again from a registered phone, with your face or fingerprint, to the same account.
- After jumping to a person, a matter, a tool or a setting, the button at the top left takes you back to where you were, scrolled and filtered as before. ⌘[, the mouse's back button and the phone's back gesture work too. Sessions of another Mac now open in Rex on the Mac in front of you, ready to type in.
- When reading stops because your AI allowance runs low, you can go on now or with another AI. Every AI now lets you choose its model. After an update, Shikigami also updates the tools it needs if they are too old. If that shows only when you use something, the tool is updated first and the work goes on. What cannot be updated is explained, and with automatic updates off there is **Update now**.
- Setting up WeChat now says what it waits for at each step: how to get the activation code, how long it takes, and what to press when you cannot sign in. While it is being upgraded, the overview says so and replies go on by themselves afterwards. When a chat cannot be handed to a session, the app says the real reason and what to do next, such as no message in seven days or WeChat not connected. Choosing on-call for a chat it already has now says so.
- Phone approvals and sign-in, remote Rex, AI extraction from real recordings, model switching, automatic tool updates and WeChat sign-in failures still need testing on real devices or accounts.
- Needs shikigami 0.103.0.

## 0.46.0

- **What waits for somebody is in one place.** Sessions note what they wait for, and from whom. What waits for you is on the Overview and on the phone, with the choices to press. With Free hand on, a session goes ahead with its advice after 30 minutes, only where that can be undone, and you can still change it. Deleting, spending, access and going live always wait for you. Colleagues are asked again only in their working hours, and not while they are on leave. A code that expires is made once you press "I am here" (#799).
- **Open a person and see a map** of what you went through together. It opens large, and one step back is the card (#804).
- **The map of the memory is easier to read:** people are their pictures, every kind has its mark, what is open stands out, and one kind can be shown alone (#804).
- **Map or list, wherever you are in the memory.** The choice stays while the list is about one person, Back is a button at the left, and Memory in the sidebar leads to the beginning once you are in it.
- **Everything remembered says where it comes from:** the chat, session or note, who said it and when, and whether an AI put it together (#807).
- **Agree on the phone with your face or fingerprint** to deleting, spending, giving access, going live or signing in to a website. Register the phone once under Settings, Devices. Until then a tap does as before; afterwards these need the face or finger on every phone. Not yet tried on a real phone (#748, #762).
- **A session that meets a sign-in page** can ask you. Agree for this time, today or always, and it signs in with the login in your Bitwarden or 1Password. Banks, payment and password vaults are asked about every time. What you allowed is under Settings, Trust and rules, In force now. Needs the next version of chrome-use, which is not out yet (#748).
- **Play it safe with updates.** Settings, General, When to update has a second choice: only versions that have been out for 3 days and were not taken back. Repairs of serious problems still come at once. Whether the app reopens by itself afterwards is yours to choose, too, and What is new lists every version after yours (#750).
- **Chats: sessions without a title** are told apart by project, AI and start time (#777).
- Needs shikigami 0.102.0.

## 0.45.0

- **The settings are sorted in six groups:** General, Connections, AI and replies, Trust and rules, Devices and backup, About and help. Each line says how it stands, and what needs you, such as a sign-in that ran out, a permission that is missing or an update that failed, is said there. The search above finds a setting in any of the four languages, says where it is and leads straight to it. Every other page that sent you to the settings now does so, too. A phone and another Mac have the same groups with what is there. No setting changed what it does (#747).
- **Support Shikigami,** a line under About and help, has the codes for WeChat Pay and Alipay and the link to GitHub Sponsors. Every feature stays free, nothing asks for it, and nobody counts who opens it. The phone apps do not have it.
- **Answer a session that stopped for you** on the Overview, on the Mac or on the phone: press one of the choices it gave, or write a sentence. It goes on without you being at its tab. The session is told that the answer was passed on and not typed there, so it lifts no permission check; those are still answered in the tab. The phone lists these sessions now, too (#762).
- **The Mac can stay awake for you.** With **Keep the Mac awake while plugged in** under Settings, General it no longer falls asleep by itself while chats are covered. The screen still turns off, and closing the lid still puts it to sleep. It is off until you say so; the Overview asks once (#762).
- **After a time in which nothing was read,** because the Mac slept, was offline or a chat app was shut for ten minutes or more, one notification says from when to when, and who wrote to you. Nothing comes when nobody did (#762).
- **A second AI for replies.** Choose one under Settings, AI and replies, and it writes the replies while the allowance of the first is used up. Off until you choose; single chats can be kept out (#762).
- **Not certain whether a reply went out?** On-call looks for it in the chat for two minutes before it asks you, and goes on by itself when it turns up later or you have answered there yourself.
- **Requests you never answered** are listed in the daily report of the day they lapsed, instead of vanishing. A report missed because the AI's allowance was used up is written once it is back.
- **WeChat window left in front?** When nobody is at the Mac, on-call brings the Finder forward so that replies go out, instead of giving up after 30 minutes.
- **When Lark is signed out,** what went wrong is told in your own chat in another app you use, instead of waiting on the Mac. When the phone cannot reach the Mac, it also says that the Mac may have restarted with nobody signed in.
- **On-call moves to the background only while you are at the Mac,** the first time and after it got stuck, so that a question from macOS does not wait for hours.
- **Learning from older chats** no longer leaves out what could not be read while the Mac was offline or the learning was paused.
- Needs shikigami 0.101.0.

## 0.44.0

- **Memory is a map now.** One matter, person, word, session, note or date is in the middle, around it what belongs to it, and further out, fainter, what that brings to mind. Point at one and its line says why it is linked and since when; press it and it goes to the middle. The way you took stands above, and Esc or ⌘[ goes one step back. Mention something in the field at the top and press Return to begin there. The list is one press away, and the app remembers which of the two you use (#758).
- **Words on the map** can get another name, also that of another word, which makes them one. A word you do not want goes away for good, from the daily report too. Both can be taken back (#758).
- Another of your Macs that allows everything shows the map as well. A phone does not get it.
- **People are known within about a day.** The first pass over WeChat and the other apps reads those you talk with most first, groups included, and long chats from early to recent. A card says whether a chat still waits, could not be read, or did not show the relation. A slow or closed WeChat no longer counts against the people in it, and older chats moved over from the phone are read by themselves. If you used this before, press the button under People, Reading once for the rest (#774).
- **Somebody you chose can say go by themselves,** in the group or the direct chat: the session goes ahead without asking again. Overview, Decided for you, shows the result, who agreed and when, when it was done and how to undo it. High-risk matters need your switch first, for a leave per person, and what cannot be undone is still asked about (#763).
- **New Year greetings together.** Direct chats with nothing but good wishes stand in one group in the list of who waits, in every chat app. One button has a draft written for each, by what they are to you, what you call them and what they wrote; you change them, and one click sends those you ticked. What looks sent to many is marked and not ticked. The service on the Mac sends them one by one, 15 seconds apart and at most 20 an hour in each app, also with the app closed, and stops at 22:00. Nothing is sent that you did not press (#764).
- **Talk with the assistant on an iPhone.** Tap the microphone, say it, and pause: it is sent, and the answer is read to you. Start to talk, and the reading stops. When the answer takes a moment, it says "Let me look" once. What was understood stands in the field and can be corrected. It uses the speech recognition and the voices of iOS, without a key or costs. No sound is kept or sent to the Mac; if a language needs Apple's servers, you are asked first. Covering somebody and resuming always need a tap when they were spoken; stopping and pausing are done at once. Not on Android or in the Mac app (#493).
- **Comments in WeChat Moments.** What others write below your own posts is in the list of who waits, with the post it is about. The AI drafts an answer in your tone with that person when you press Draft a reply. With wechat-use 1.19.57 or newer it can be sent from here, after ten seconds in which you can take it back; with 1.19.56 you copy it (#755).
- **One group on the People page.** Pick it at the top, or click its purple name in the graph, and the graph and the list keep only the people you know there. The search finds groups by name too. Names of Lark groups appear once on-call has read the group again (#760).
- **Unsorted** has a place of its own at the top of People while there is anybody. Clients on WeChat, Telegram or WhatsApp can go with work, one by one or several at once. That is for this page only: your chats with them stay private, and no session for work sees them (#760).
- **A search in the graph** lays out those who match anew, also the ones that were not drawn. "N more people" now counts only the circle you look at (#760).
- **A session chosen in the folded group Idle** stays where it is, and the list no longer jumps. Thanks to PointMountain (#775).
- **Codex sessions of the desktop app and the editors** show their title in Chats, no longer "a session". Thanks to PointMountain (#776).
- Needs shikigami 0.100.0.

## 0.43.0

- **Another of your Macs may do everything on this one,** once you allow it here and confirm with Touch ID or the password of this Mac: a new Mac when you connect it, one connected before under Settings > Devices, or when it asks. Each row there says what that Mac may do and since when, and takes it back, which ends its connection at once. A yes in Lark stays for what a phone may do, since a session could send it in your name. What another Mac changes here is written down on this Mac: which one, when and which step, without any content.
- **Looking at another of your Macs** that allows everything shows every page of it, with the pictures: Sessions, People, To-dos, Dates, Memory, Tools, Mail and Douyin were missing. You can press there what you can press on the Mac itself: whom to trust, the switches, rules, to-dos, dates, people and the settings. A chat opens on the Mac in front of you, except in WeChat, DingTalk and Telegram. Connecting and signing in to apps, letting other devices in, system permissions, and opening sessions, Gmail, Douyin pages and files stay on that Mac, and the app says so. Between two Macs with this version the connection is packed, so a change costs next to nothing after the first look (#730).
- **When another program fails,** the app says what that program said, no longer that it is missing, too old or signed out. This is so when connecting a mailbox, on the Mail page, for the notes of memory-use, for the AI and for signing in to Slack, DingTalk and Lark (#734).
- **Updating a tool** is no longer called a failure when the tool itself is up to date and only something else could not be checked. If it did fail, the reason is shown (#751).
- **Late in the evening,** a question or a plan stays on its own day. After 23:00 it was shown on the next day too.
- **Agree to all like it today…** at a request agrees to the same kind of work in every session of that project, until the end of today, or for 3 or 7 days. The session proposes the text, and you can make it narrower first. Touch ID or the password of this Mac confirms it, since a program that may control the Mac could click the button. Deleting, spending, access and keys are still asked about each time. Each use is noted, and Rules in force takes it back at once (#609).
- **Take back on the phone** works for everything that you allowed. The Mac refused it before.
- **Only what goes with what you connected shows.** Without mail there is no Mail page, without a chat app no People page, and the settings leave out what they would be about. Connect something and it appears at once; disconnect it and it goes away, with what was noted kept. A sign-in that ran out or an app that does not answer changes nothing: the page stays and says why. With nothing connected, the Overview starts with Connect one first (#736).
- **Connections** in the settings, formerly Chat apps, lists all that can be connected, now with mail, the calendars of this Mac and the notes, and says what each adds. What is connected and not wanted in the sidebar can be taken out there. Hiding the people of a chat app has moved there from People; what you hid stays hidden.
- **People on the phone:** at the top of Chats, a list to search and to narrow to work or private life, and a card for each person. It is there to read. Impressions, phone numbers, mail addresses, birthdays, companies and pictures stay on the Mac.
- **On Windows,** a session can wait for replies on X with chrome-use, or by email with a compatible mail-use executable. There is no official Windows download of mail-use yet (#220).
- **WhatsApp on Windows x64** can be linked from a terminal with `shikigami whatsapp connect`. The download of wacli is checked before it runs (#220).
- Needs shikigami 0.99.0.

## 0.42.0

- **When something does not work,** the app and the phone say why in small print below. If no answer came, they say that it may or may not have been done, no longer that nothing changed. Choosing whom somebody reports to tells apart nobody found, no permission and an error, and also finds colleagues who are not on the page yet. The last errors are kept in `~/.shikigami/oncall/app.log`, without names or chats, and `shikigami doctor` lists when and at what (#727).
- **When Lark cannot be reached,** the Overview says so and offers Try again, no longer to sign in. Signing in asks only for what chats need; the calendar has its own button on the Dates page (#724).
- Needs shikigami 0.98.0.

## 0.41.0

- **The island beside the middle, or on a screen without a notch,** is a small capsule below the menu bar with the fox and what goes on, no longer a thin black line. An open card floats there too. The settings say Top left, Top center and Top right. On a second display whose menu bar the system does not count, it no longer covers that bar (#717).
- **Say less,** a new choice under How to reply for a group: only serious questions, reports of trouble and people waiting for a result are answered, and what can wait goes out some minutes later. Chats shows how many messages the AI wrote in a group today and which share that is, with a hint when it is a lot.
- Needs shikigami 0.97.0.

## 0.40.0

- **Rules in force,** the first row of the settings, lists every rule: set by you, learned by the AI or written by a session. Most can be taken back there. The phone has it too, without the rules about single people.
- **Receiving messages from login on** has a switch for each app, and X has its own. The Lark reminder in Claude Code and Codex is switched on the tools page.
- **What you said no to** under People is listed and can be asked again.
- **The day by day list on the phone** also has the Lark calendar, the dates noted here and who is on leave.
- Needs shikigami 0.96.0.

## 0.39.0

- **Birthday, company and how somebody wants to be written to,** as they said it themselves in a chat. Birthdays also stand in Dates. "Write, no voice messages" is shown to sessions before they write to that person, with the day it was said, and you can change or delete it. Every one of them can be filled in by hand.
- **Import** under Memory brings in what Claude Code, Codex and other AIs remember. You tick what to take, and one press takes it back.
- **A session that waits for you** can be put aside with Got it. When Rex does not switch to its tab, you are told which window and which tab.
- **Sessions in herdr** open at their own pane.
- **A mailbox** can be disconnected under Mail.
- **What time it is for somebody elsewhere** stands on their card when their city is known. A question that would reach them at night says so; you decide whether to move it.
- **On-call no longer works in Documents, Desktop or Downloads.** Set up in a project there, it had macOS ask for the folder again after an update. It now stands in your home folder, and its sessions still open in the project.
- **Two of the same name** on the Chats page are told apart: by department and job, or by what the group is for and who owns it. Lark only for now.
- **An AI that is too old** is named with its version, and for Codex the lowest that works.
- Needs shikigami 0.95.0.

## 0.38.0

- **The graph of people no longer holds up the window.** With hundreds of people it is laid out in the background, also while you drag the window larger, and pictures are read there too. With 700 people opening it held everything up for half a second.
- **Who is close to you stands closer.** People are ordered by the days you talked alone, not by the last word in a group. **Often** follows your own habit: 8 days in the last 30, or fewer if you write to few people so often.
- **People who only share a large Lark group with you** are in the list and no longer in the graph.
- Thank you to whoever reported both, with the causes already found in the code.
- **Impressions bring a person back to mind.** The card begins with who it is in a sentence or two, and below stand concrete things out of your chats, such as "You dropped your bottle on the hike". Click one for the words it rests on. Add your own, change, delete or undo. Searching People for one of them finds the person.
- **Phone numbers and mail addresses** that somebody gave you in a chat are on their card, with Copy. A session gets one only when you typed the request in Claude Code yourself.
- **The card is shorter.** What you look for most stands at the top, and the rest is folded.
- **Names of groups in the graph** no longer cover a picture or a name.
- **What you allowed is listed** under Settings, with who has it, until when and how often it was used. One press takes it back. "How to reply…" shows how a session follows a group, and who set each wish, limit or mark.
- **One side answers in a group.** When on-call and a session both keep answering there, you are asked once who should. The question before a trial ends lists such groups.
- **A new date from one sentence,** under Dates or said to the assistant, with a reminder if you want one. The calendars of this Mac can show there too, once you turn it on.
- **Connect a mailbox under Mail, start your notes under Memory.** Both install what they need after asking.
- **The island can move aside.** Under Settings, Notifications, choose the middle, the left or the right, and one screen or all. For whoever has another tool at the notch.
- **What it is made with,** under Settings, About: the tools and every package inside, with their licences.
- **What you closed stays closed:** the card about an update and the notice on the mail page. Settings and the daily report are read anew when they open.
- Needs shikigami 0.94.0.

## 0.37.0

- **On-call runs in the background** instead of in a tab of Rex that comes back when you close it. It moves by itself once no reply is being written. To look at it, choose **Watch on-call** in the menus. If macOS waits for your permission, on-call goes on as before and the Overview says what to allow.
- **How you write in one chat.** Under "…" beside a chat you see what an AI goes by there, and can change it or have it learnt from that chat. The result stands beside what you really answered, and nothing is kept until you press "That's me, use it".
- **Direct chats reach a session at once,** also without a quote.
- **Dates names a missing permission.** Where the Lark login may not read calendars, a button asks for just that.
- **The graph of people keeps up.** Everybody stays where they are when somebody writes or is added; with 180 people one new message took 0.4 seconds to draw and now takes under a millisecond.
- **Private life has more people:** whom you talk with alone in WeChat, WhatsApp or Telegram and wrote to on two days or more, unless they are known from work or a trade. While it is empty, one press puts in everybody you have talked with.
- **Dates marks today, also after noon.** From 12:00 on, the week showed tomorrow as today.
- Needs shikigami 0.93.0.

## 0.36.0

- **Chats shows who answers.** Sessions are on the left, chats on the right, and each row says what became of the last message: answered, not answered and why, or that it needs you. Press it for the steps, press twice to open the chat. Drag a chat to another session, and undo it.
- **The island stays all day.** A small mark says whom an answer went to, that one is being written, or how many chats wait. Point at it for the numbers of the day. A session that stopped to wait for you comes up there once. Switch it off under Notifications.
- **The assistant shows its steps,** answers sooner, and hands work to a session: "look at what nobody answered in that group and answer once".
- **The set-up ends with a first draft** for a message that is there already. It is only shown.
- **No connection** names the chat app it got stuck at, and lets you skip it.
- **The anonymous count asks first, in a window of its own.** It lists every item, says that everything works without it, and has two equal answers. After a no it does not ask again. Four items are new: how far the setup got, whether anything was sent or drafted that day, which kinds of fault there were, and Claude or Codex. Whoever agreed before is asked for those: until then it reports what it did before, and a no ends all of it.
- **People appear as soon as their chat is counted.** Counting no longer waits for a busy Mac, goes back as far as this computer has chats, and it is enough that both sides wrote. What an earlier version had counted is kept.
- **The AI goes on after the 40 you talk with most,** still with at most 20 questions a day. If you agreed to 40 in an older version, it asks you first. "Read 20 more today" goes on when the day's questions are used up.
- **Learning says where it is:** which app and chat, how many people were found, whom the AI is reading, and why it waits. For WeChat it says how far back this computer goes and how to get older chats from the phone.
- **Hide the people of one chat app,** on a card or under Reading. They leave the graph, the list and the search at once, its chats are no longer read for this page, and one click brings them back.
- **Private life has only those who belong there:** whom you put there, and family and friends as the chat shows. The others are "Unsorted", and several can be sorted at once. Sessions still treat them as private.
- **People you hardly know stay out of the graph:** never talked with alone, and in groups on fewer than 3 of the last 90 days. The list has them.
- **A shorter card.** "Do not note this person" is at the top, and what is not known yet is behind "Add details".
- **The graph stays readable with hundreds of people.** Those you talk to often come first, then the latest. "N more people" opens the list.
- Needs shikigami 0.92.0.

## 0.35.0

- **The daily report reads from top to bottom.** What waits for you comes first, then each project with one full sentence for each matter and how far it got. A week can be shown too. The last seven days are written anew once.
- **The assistant answers questions:** whether somebody is covered, how far something is, what was done on a day, who somebody is, and how to use Shikigami. "Cover it" stands beside a chat that is not covered.
- **Sessions that said they wait for you** are listed under what waits for you, with what they need.
- Needs shikigami 0.91.0.

## 0.34.0

- **Dates is a calendar now,** by week or by day. It has your own calendars in Lark, what Shikigami will ask for you and how it ended, dates found in messages, and who is on leave. Without Lark, all but the calendar is there.
- **Drag a question to another time,** and undo it. Click it to see whom, what and why, to change it, or to skip one of a repeating question.
- **Colleagues beside your own time,** up to five, where Lark or DingTalk tells when they are busy.
- **What is missing is said:** Google and Exchange calendars linked to Lark cannot be read through it.
- Needs shikigami 0.90.0.

## 0.33.2

- **Install no longer waits for a Homebrew that stands still.** After a few minutes the installer takes over, and Homebrew can have the command later.
- Needs shikigami 0.89.2.

## 0.33.1

- **Learning says what it does:** counting chats, nothing new just now, or what it waits for, such as a pause. Resume is beside it.
- **Guesses that wait for you** are counted beside Learning, and one click leads to them. What was noted about yourself can be confirmed too.
- Needs shikigami 0.89.1.

## 0.33.0

- **Memory links a date to the matter it is about,** also when it was agreed in another chat or another chat app.
- **Memory puts what is quiet below the rest.** Nothing heard for a week, or for a month of what waits for you: it stands last, and is not taken for done.
- **Memory joins a matter that was called something else** on another day. It asks no extra question of the AI, asks you only when it is unclear, once a day at most, and a day that was joined by mistake can be split off.
- **Backup tells how many Lark colleagues were found** on a new computer.
- Needs shikigami 0.89.0.

## 0.32.0

- **Backup**, in Settings. A copy of on-call's data is kept every day and before each update; go back to any of them, and undo that.
- **Take it to another computer** as one file with a password. Open it on the first page of the setup or in Settings.
- Needs shikigami 0.88.0.

## 0.31.1

- **How to reply…**, in the "…" menu of a chat, on a phone too. Careful: you see every message first, in the list of who waits, and it goes out when you press Send. Normal is as before. Small talk, for groups that on-call answers: it also joins in now and then, up to 20 messages an hour.
- **For one chat alone,** in the same place: with or without the AI mark, and how many messages an hour go out at most.
- **Who has it.** Below a message that waits for you stands which session got it, when, and whether it is working now.
- **Dates shows what Shikigami will ask for you:** whom, what and when, in every chat app, and how it ended. Change the time, skip one of a repeating question, or drop it. A phone has the list on its Overview. The settings of the page are behind the gear.
- **The assistant** has up to three sentences to tap, picked by how things are now.
- **What the AI allowance goes into.** The settings say what the background used today and which feature took most, and the last seven days when you press the line.
- **New sessions** from Tools open in the terminal you use for sessions when Rex is not installed.
- Memory says "Waits for you" where it showed the word "me".
- Needs shikigami 0.87.1.

## 0.31.0

- **An assistant**, on the Mac and on a phone. Ask who is waiting or who is covered, or tell it to stop covering somebody, pause everything or undo that. It cannot do anything with a time or a condition yet.
- **Your other Macs.** Connect them once, under Settings, Devices, and switch between them at the top left of the window: see how on-call stands there, pause it, choose chats and answer requests. Both sides show the same number and both have to agree. If two of them are on call for the same account, the app says so.
- **Change the Mac on call.** On the Overview of a Mac on standby, choose "Put this Mac on call". The other one stops, finishes what it is sending, and this one goes on with the same chats and the messages that have no answer yet. If the connection drops halfway, neither answers until it is clear which one does.
- **On-call goes on by itself** when the AI allowance is back or the hourly limit of a chat is over. Without an AI that works, the Overview says so.
- **People of WeChat** are grouped by what they are to you. A guess is marked, and one click confirms or changes it.
- **Setting up WeChat** says first what it takes, and the other steps can be done while you wait for the code. Pages you have no use for stay out of the way.
- **Open a session** from a request or its chat, in any terminal it runs in.
- **The `shikigami` command comes with the app.** A new Mac needs no other download. This update is about 73 MB, later ones are small again.
- Needs shikigami 0.87.0.

## 0.30.1

- **Who does what** is worked out from every chat app, not only Lark. On a person's card you can change, confirm or clear what they take care of.
- **A covered chat can have a session** before anybody writes there: press the button in its row.
- Recommended tools install also where an old `use` is on the computer.
- Needs shikigami 0.86.1.

## 0.30.0

- **The daily report** is by project, person or group. What waits for you comes first, and each project, person and group has a report of its own. On a phone too.
- **Learn from all of WeChat once**, under People, Learning: the 40 people you talk with most, in groups as well. It says what is read and who gets it, and starts only when you agree.
- **People you only hear about** are the last group of the list under People, with who said it and whom to ask. Turn it off under Learning.
- **Opening a session** goes to its tab in Terminal, iTerm and Ghostty. macOS asks once for each of them.
- **Permissions**, in Settings, shows what macOS allows Shikigami, and where to change it.
- **Trusting a folder** is confirmed once, before a session would wait for it.
- **The AI mark:** marked, others can tell you and the AI apart; without it, messages are written as you.
- **Memory** links agreed dates to their matter, and says why when there is no daily report.
- The front desk has no pause of its own and no daily limit to choose any more. After you agree to a plugin run, its result shows in the same place.
- Needs shikigami 0.86.0.

## 0.29.0

- **Waiting**, the first tab of Chats: who waits for your answer, from all your chat apps. Draft a reply has the AI write one, you change it and send it, and can take it back for 10 seconds. On a phone too.
- **Off means off.** Switch a chat off and no AI gets in, on-call or session, until you switch it on again. "Keep AI out" in the "…" menu does it for a chat that no AI has touched.
- **The row of a chat says which session has it**, and opens it. A session in Orca opens in its own tab.
- **People** of WeChat, DingTalk, Slack, Telegram and WhatsApp groups that you handed over appear by themselves. Colleagues you never wrote with are found in the directory, also when you choose chats to cover. A colleague with a linked Discord or Weibo account is no fan any more.
- Sessions opened from Tools and Mail use the AI you picked in Settings, if it is Claude Code or Codex.
- WeChat groups are shown by name.
- Needs shikigami 0.85.2.

## 0.28.0

- **Memory**, a page of its own. Ask in your own words what was settled, with whom and in which session. The card of a person shows the matters you have with them. Matters come from the daily report.
- **To-dos** (⌘6): what your mail wants you to do, off until you turn it on. With reminders-use they are in Apple Reminders too.
- **A front desk for your group** (beta), with a Telegram bot of your own, under Settings > Chat apps. You see every reply first, unless you choose otherwise.
- **Lark connects in a window here**, without Terminal, also when the sign-in has expired.
- **Dates** shows who is busy today, you and up to five colleagues beside each other. On your own leave, switch the words in front of your messages, see how one begins now, and start a later leave today. Colleagues you never wrote with are found in the directory.
- **People:** choose he, she or neither, for several people at once if you like.
- **Problems with Shikigami** that your sessions met are under Settings: send them, let clean ones go out by themselves, or keep them here.
- DingTalk connects with a button (beta). WhatsApp, Telegram, Slack and WeChat chats can be handed to a session as a whole (beta).
- Searching sessions is two to three times as fast, and a failed search says so.
- The app's background process takes about a tenth of the processor time it took. A download that breaks off goes on where it stopped, from the next update on.
- A phone does not have Memory, and cannot switch the words about your leave.
- Needs shikigami 0.85.1.

## 0.27.0

- **Recommended programs** come first when you start: Rex, chrome-use, ocs and what your chat apps need. One press installs those that are ticked. Later they are on the Tools page.
- **Your leave, on the Dates page.** Choose the days, and who decides meanwhile: as usual, somebody by name for everything, a group or a project, or all of it waits for you. Colleagues' leave is there too. A phone shows your leave and can end it, but cannot set one.
- **Slack, Telegram and WhatsApp connect in the app** (beta), one step at a time. For Slack you send one command, confirm, and copy a code.
- **A count without names**, once a day at most, starts 24 hours after you say "Got it" on the Overview. Settings > General shows what is sent and turns it off.
- **Updates keep quiet.** They install themselves in a quiet moment, say why when one fails, and show once what is new.
- **The language** changes in two clicks, from every page and menu.
- The sidebar and the menus have one order, and ⌘1 to ⌘9 follow it. When a chat app cannot be read, the Overview says which one and signs you in again.
- When the AI does not work, Settings say what it lacks: a sign-in, a key by its name, or the network.
- The Tools page opens at once.
- Needs shikigami 0.85.0.

## 0.26.0

- **More works without Lark.** The daily report covers WeChat, DingTalk, Slack and your sessions. You can agree to your own leave on the Overview. Naming somebody who decides for you meanwhile still needs Lark.
- **Connect Slack here** (beta), under Settings > Chat apps, step by step. Channels are a choice of their own: the Slack app can then read every channel you are in, and only messages that mention you are answered. Manage adds them later, and disconnects.
- **Groups in DingTalk** (beta) can be covered one by one.
- **People:** choose in DingTalk and Slack too whom it learns from. Only your direct chat with them is read.
- The Overview shows whose replies your sessions wait for in WeChat, DingTalk and Slack.
- **When on-call has no answer, the other person hears nothing until you decide.** It no longer writes "Let me check and get back to you".
- **Dates from WeChat, DingTalk and Slack** go into your calendar. If you had this on before, switch it off and on once to add them.
- Chat apps are listed in the order that fits your language, and the Douyin page shows only once an account is connected. ⌘K finds it before that.
- Needs shikigami 0.84.0.

## 0.25.0

- **Tools**, a page of its own. It lists what else your AI can learn from the use family: your own Chrome, your phone, your mail and more. Before something is installed you see where it comes from, what is installed and what it can see. Afterwards the page says whether it works and which step is missing, with a button for that step. Uninstalling first lists what goes and what stays; your own data stays.
- chrome-use has a comparison with other ways of doing the same, and says when those are the better choice. "Try it" opens a new session that really does it, after asking.
- **The switch "Update automatically" now also covers these tools**, once a day, including the ones you installed yourself earlier. If you do not want that, switch it off; it also stops updates of Shikigami and the app. Tools you set up with `use auto` yourself stay as they are.
- The first use ends with up to two suggestions. You can pass them by.
- **Homebrew** can keep Shikigami and the app up to date. Where it is on the Mac, Settings has a button that switches over. An app that came from Homebrew also gets the command from there.
- Needs shikigami 0.83.0.

## 0.24.0

- **A handover note before a leave.** Once your leave is set and names somebody, an AI puts together what is open, sorted by who decides it meanwhile: how far it is and what may have to be decided. You can change it, leave things out or give them to somebody else. Each person's part goes out only when you press send and agree to the whole text. What only you decide says that it waits for you.
- **Dates**, a page of its own. Meetings from your chats and mails go into a calendar in Lark that only you see, whole days of colleagues' leave too. Moved meetings move, cancelled ones go, and an overlap is told once. What you changed yourself stays as it is. With one click things go to the macOS calendar as before. The switch is the one that was in Settings, and stays as you set it.
- **Put away sessions that only wait**, a switch on the Sessions page, off at first. A Claude session in Rex that was idle for an hour is closed and shown as listening. A message or Return in its tab opens it again, as the same conversation.
- **Start with the app alone.** On a Mac without Shikigami the app installs it with one press, and goes through chat app, AI and chats with you. New users get drafts first. Whoever is set up already does not see this.
- **Lark's command line** can be installed and signed in to from Settings.
- While on trial, the question before covering a chat no longer says that replies are sent.
- Needs shikigami 0.82.0.

## 0.23.0

- **Your own leave.** Say it once, in Lark to yourself or to a session, and confirm it on the Overview. It shows until when, and who decides what meanwhile, with a button that ends it. Back again, you see what others decided for you and what sessions did with a free hand, and what has not begun you can still change to no.
- **When a colleague's session asks you to decide**, it is on the Overview, with the background, the options and what they recommend. One click answers from your own Lark, or you write a sentence. No AI answers it for you.
- **Use it without Lark.** Settings lists your chat apps: what is connected, how many chats are covered, and one button for what is next. With WeChat alone the app covers chats, answers requests, pauses and resumes. The daily report and who does what still need Lark, and say so.
- **DingTalk, as a beta.** With dws signed in, on-call answers direct chats. It starts on trial: replies are only written and shown until you end the trial for DingTalk. It has not run with a real DingTalk account yet.
- **What cannot go on without you comes down from the top of the screen**, around the notch if there is one: requests of sessions, also those that cannot be undone, a session that was stopped by a permission check, and on-call that stopped. You can answer right there. Small things that can be taken back need one click; for the rest you read all of it first and say yes a second time. After eight seconds it closes, and a mark with the number stays until everything is settled. Nothing shows on a locked screen, and no card opens during a film, a talk or a shared screen. **Notifications** in Settings has the old way. With several screens, the mark shows on each of them.
- **On the iPhone, the Dynamic Island keeps the number of what waits** after you leave the app. Hold it to see which sessions wait. The lock screen shows no names. It appears once you have opened the app, and with the app closed a new request can take long to show there.
- **Daily reports follow what happened later.** What was finished on a later day says when, and shows how that is known. What nobody has mentioned for three days says so instead of "in progress". You can mark something as done, or take that back, also on the iPhone. The year in review counts only what is done, so its numbers are lower.
- **Always the newest version, by itself.** The app looks for a new one every hour, and when it starts, wakes up or comes to the front. Shikigami itself is kept current too. A new version that is installed says so in the sidebar and in the menu bar, with a button that reopens the app on the same page. If you leave it, the app reopens by itself when nobody uses it, never over an open question or a text you have not sent.
- **Updates** in Settings: one switch for both, both versions, and one button that checks and updates both. **Skip This Version** is gone. Whoever had automatic updates off still has them off.
- Needs shikigami 0.81.0.

## 0.20.0

- **Your year in review**, on the Daily report from December 20 until the end of January, also on the iPhone: what you and Shikigami got done and with whom, the busiest day, the latest night, and your sessions and projects. Everything is counted, and every page says how. The last page can be saved as a picture without anybody's name in it.
- Needs shikigami 0.78.0.

## 0.19.0

- **Daily report**: what was done for you each day, with whom and how it ended, what is still open and what you decided. It is made by itself, and the calendar opens every earlier day since December 22, 2026. On the iPhone too, where the last ones you looked at stay readable without the Mac.
- Needs shikigami 0.77.0.

## 0.18.0

- **In hand**, on the Overview, lists what is not finished across your sessions: which session has it, whom it waits for, since when, and what comes next. Sessions write it; you can tick things off.
- A session that Claude Code's own permission check stopped is at the top of what waits for you, with what it wants to do and a button to its tab. The page of sessions marks it too.
- Needs shikigami 0.76.0.

## 0.17.2

- The People page says whose chats are being read, and **What to read** beside it offers the choice: Lark, the people you name in WeChat, and Douyin comments.

## 0.17.1

- When `shikigami` itself is still an old version, the app updates it instead of quietly showing old pages, such as a plain list on People. If that does not work, or you turned automatic updates off, the Overview and People say so and have a button for it.

## 0.17.0

- Choose which AI reads and writes for you: Codex, Claude Code, OpenCode, Pi, Ollama, LM Studio or magpie, whichever is on this Mac. You are asked before the first learning; later it is under Which AI in Settings. Needs shikigami 0.71.0.
- The Overview and the page of people offer to learn from Lark and WeChat until it has begun. WeChat friends are found by name and chosen with one click.
- Colleagues and groups have their pictures without the learning too.

## 0.16.0

- Dates no longer ask you anything. What is agreed on is noted, a new time moves it, and what others call off is removed; you can undo each. What is not settled waits until the chat settles it. Its switch is in Settings once it is on. Needs shikigami 0.69.0.
- iPhone: look around with made-up data before connecting a Mac, and a link to get Shikigami for the Mac.
- Answers to questions without hurry can be sent from the iPhone; the Mac refused them.
- Updates are found again when several versions came out on one day.
- Settings links to the privacy policy.

## 0.15.0

- Sessions go by their title instead of a number, and say what they do now: on the graph of sessions, in its list, in requests, mail and notifications. The number is in the tooltip.
- "No hurry" on the Overview: questions of your sessions that can wait. Answer as many as you like and send them together. They make no sound and do not count in the red number. Needs shikigami 0.68.0.

## 0.14.0

- Notifications come from this app. What waits for your decision and what broke come up with a sound and are taken away when settled; the rest only goes to Notification Center. A click opens what it is about, and simple requests can be agreed to right there.
- People who decide for you in a group are shown as deciding in that group only, not in direct chats.
- Settings has Notifications: how each kind comes, whether Lark is used when you are away, quiet hours, and a button to try it. If macOS does not allow notifications, the app says so. Needs shikigami 0.67.0; with an older one everything stays as before.

## 0.13.0

- Settings has a choice for the messages an AI sends for you: no mark, as before, or "[sent by AI]" in front, with a sample of what others see. A person's card and a group's menu can have their own. Needs shikigami 0.66.0.

## 0.12.1

- Search on Chats finds everybody in Lark and WeChat you have a chat with, also by their English name or nickname, and also when the last message was long ago. Search on People knows those names too. Needs shikigami 0.65.1.

## 0.12.0

- Colleagues who left the company are grey and marked everywhere. The graph leaves them out and says how many there are; the list has them at the end, with everything that was noted.
- When a boss left, one question settles whom their people report to now. A card asks who took over what somebody left behind. Needs shikigami 0.65.0.

## 0.11.0

- The rings of the People graph mean something: often, at times, never talked. They are counted from your own messages, and nothing you fill in moves anybody.
- Choose somebody to see whom they report to, all the way up. Teams sit together, and pictures are larger.
- A card says how much you talk and names the chain of bosses, each one to click. Needs shikigami 0.64.0.

## 0.10.0

- Something can be done with the mails on the Mail page. AI sorts them by what belongs together, and one button opens a session for a whole group. Tick mails to choose your own, or open one by itself. The session drafts and looks things up, and is told to send nothing until you agree there.
- Read a mail on the page, open it in Gmail, or note its deadline in Dates. Needs shikigami 0.63.0.

## 0.9.0

- "Dates" on the Overview: meetings and deadlines that come up in your Lark messages and mails go into your own Calendar and Reminders. Off until you turn it on. What is not clear is asked first, and each entry can be undone.
- The app writes them, so macOS asks once for access to Calendar and Reminders. It changes only what it wrote itself. Needs shikigami 0.62.0.

## 0.8.0

- What you call somebody: to their face, and when speaking of them to others. Both are on their card and can be changed there, or said in one sentence at the bottom of the People page.
- When a nickname could mean several people, the page asks who it is.
- WeChat pictures show once wechat-use hands them out. Needs shikigami 0.61.0.

## 0.7.0

- "Have AI go through it" on the Mail page reads the last 7 days of your inbox and lists what waits for your answer, has a deadline or looks overlooked, with the reason and sometimes a draft to copy. It asks first which mailboxes it may read. It sends nothing and changes nothing in your mailbox. Needs shikigami 0.60.0.

## 0.6.0

- The organisation goes from the top down. After a few answers to "Reports to" it works out the rest: guesses are dashed, and one question at the top settles several people at once, with one undo.
- Choosing whom somebody reports to shows the three likeliest with the reason. The others are behind a search.
- City, office and title offer first what others in the same team have.
- Pictures come as soon as the app opens, and are also in the overview, the chats, the messages that wait for your yes and the sessions. Needs shikigami 0.59.0.

## 0.5.1

- When Codex could not write a reply, the message says why: allowance used up, not signed in, model not available, or a Codex that is too old. Needs shikigami 0.58.1.

## 0.5.0

- The People page is drawn anew: private life on the left, work on the right, and the closer to the middle, the more recently you talked. It fills the window, and with many people the lines show only for the one you point at.
- People have their own pictures from Lark and Douyin. WeChat hands out none, so the first letter stays.
- "Have AI read it" beside the title starts the reading of your chats, shows how far it is, and says why when it cannot go on.
- Under a message that waits for your yes: what it was written by, and a button to have it written anew. Needs shikigami 0.58.0.

## 0.4.1

- A chat that gets no answers now looks that way: its switch is off and Resume is in the row. The line below says when on-call goes on, or how many messages wait in a paused chat.
- "Trusted" now reads "May agree for you", since that is all it decides. Needs shikigami 0.57.0.

## 0.4.0

- People has a graph of sessions: which session is at which chat, and with whom. Hand a chat to another session from there.
- Douyin: comments that deserve your own words come first, with the reason. Somebody who may be in need comes before all and gets no drafted reply.
- Learn from WeChat, only about people you name, each with a switch that is off at first. "Sources and rules" shows where the notes come from. Needs shikigami 0.55.0.

## 0.3.0

- A page for the people you know: a graph of whom you know directly and through whom the others are, a list, the organisation, and a card for each person. Work, private life and fans are kept apart.
- Say it in one sentence ("Lin on WeChat is my mother"), or click a line to change it. Every change can be taken back. Needs shikigami 0.54.0.

## 0.2.9

- Times are shown on the clock of this Mac. They were in UTC, so "next look" on the Douyin page was hours off.

## 0.2.8

- Douyin: when macOS has not allowed reading Chrome's users, the page says so and what to click. It used to say that there are none.

## 0.2.7

- A page for Douyin: add accounts, see new comments with a drafted reply, and send the ones you approve. Covering an account is off until you turn it on. Needs shikigami 0.49.0.

## 0.2.6

- New versions install by themselves. The app starts again when nobody has used the Mac for five minutes and its window is closed, or for two hours when it is open. It comes back the way you left it.
- Remembers where its window was and what you chose about updates. Since 0.2.0 it forgot both.

## 0.2.5

- Settings has the people who decide for you: confirm whom a session suggests, take somebody off, end a setting, or let them decide high-risk matters too. Needs shikigami 0.44.0.
- A request that somebody else was asked about says whom it waits for, and does not count as waiting for you.

## 0.2.4

- With Free hand on, sessions no longer ask about what cannot be undone. They leave it, and it is in your summary at 9:00 and 21:00. In the app it is listed, and does not count as waiting.

## 0.2.3

- Sessions that wait for your answer come first in the list. They used to look as if they were working.
- The clock beside a request puts it off until 9:00 the next morning.

## 0.2.1

- New versions come out by themselves after every change to the app. Nothing else is new.

## 0.2.0

- Updates itself: it looks for a new version once a day and asks before it installs one. Settings > About has a button to look now.
- Connects an iPhone: Settings > Phone.
