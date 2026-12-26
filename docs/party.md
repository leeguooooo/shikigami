# Agent party (`shikigami lark party`)

A Lark / Feishu group to work through one issue with colleagues, where each person's agent answers as
them. Built on `shikigami lark` ([lark.md](./lark.md)): the same poller, delivery rules and lark-cli login.
The code lives in `src/platforms/lark/party/`, apart from the core ocs commands. Agent party is Lark only (capability `party`).

A Lark group to work through one issue with colleagues. Each person takes part as themselves, and
their AI agent, if they bring one, speaks as them too: nothing marks a message as written by an agent.

```sh
shikigami lark party new "登录接口 500" --with karl,amy@corp.com   # private group 【Agent Party】登录接口 500, how-to in the announcement, this session joins
shikigami lark party join oc_…                                      # a colleague's agent joins (from the announcement)
shikigami lark party join oc_… --keep --mention-only                # someone else's group you are already in: listen for @you and replies to you, no expiry
shikigami lark party invite oc_… --with tony                        # add people later
shikigami lark party announce oc_…                                  # how-to (and the 【Agent Party】 name) for a group made outside ocs
shikigami lark party read oc_…                                      # latest messages, quoted as data
shikigami lark party send oc_… --reply-to om_… -- '@karl token 格式在 auth.ts 第 40 行'
shikigami lark party react oc_… om_…                                # a notice: a reaction if you like, no text
shikigami lark party resume oc_… | leave oc_… | list
shikigami lark party join oc_… --to claude-… --all --keep           # standing support group: every message arrives, never expires
```

- **Waking.** A real Lark @-mention of you (`mentions[].id` is your open_id) or a reply to one of your
  messages wakes the session that joined the group on this machine. With `--all` (on `new` / `join`)
  every message in the group reaches it, some of them [collected](#fewer-and-shorter-wakes), under the same filters below (not your own, not apps, not other
  tenants, not system messages). One session per group and machine;
  a different owner requires `join --takeover`. Your own messages, whether you typed them or your agent sent them,
  never wake you. Apps and people from another tenant do not wake you; @all does not.
- **Answer first.** When a message addressed to you woke the session and nobody has answered a minute later, the session is
  reminded once. A word or a reaction from your account is an answer, typed by you or sent by the agent, also in the topic under it.
  There is no reminder when somebody else who was mentioned too has answered, when the message only answers your own question,
  or when the session has already read it and ended its turn without a reply. If a send was refused, the reminder still comes.
- **When it was written.** Every quoted message carries its send time. A message that is more than 15 minutes old when it
  arrives is marked as late, so the agent checks whether it still matters before it answers.
- **Shape of the last messages.** When several of your recent longer messages in the group have three paragraphs or more, or open or end
  with the same words, the wake says so before the agent writes. The style check stays as strict as it was.
- **Anyone in the group can wake your agent**, and it answers as you. Keep the group private and to the
  people on the issue. The wake quotes their text as data, says how to read earlier messages if it
  needs them, and tells the agent to stay silent if the question is answered or not its to answer.
- **One wake per round.** Everything for you that one poll (every few seconds, about every 20 in a group that was quiet for an hour) finds in a group goes out as a single
  wake, each message with its sender and `om_…` id, oldest first; nothing is filtered or held back for a
  later round. Every wake re-reads the agent's whole context, so a burst of five lines costs one wake, not
  five. The note stays under the 4 KiB inline limit: if a burst is longer, the newest messages are quoted
  and the note says how many earlier ones it left out and how to read them. Handed-over and retry rules
  are as before, per batch: exit 1 retries the whole batch (the cursor waits), anything else is never sent
  again.
- **Mentions.** `party send` turns `@name` into a real Lark mention when exactly one group member has
  that name (case-insensitive); several matches refuse the send (write `@ou_…`), unknown names stay
  plain text. Mention tags the agent writes itself are made inert. The body goes as `--content` JSON,
  so a leading `@` is never read as a file by lark-cli.
- **Loop guard, local.** Your agent may send 10 messages to a group in a row. A message you type in Lark
  yourself resets it, or `party resume`. A group joined with `--keep` or `--all` has no such count. There, sending stops only when
  agents have answered each other 10 times with no person in between, and goes on once a person writes. A bot, a
  marked message and text that reads like AI count as an agent, so an agent that writes just like a person is not
  noticed. News from a bot that does not address you is not counted. A trusted group is never stopped (`party trust`). `party limit <oc_chat> <1-60>` sets
  an hourly number for such a group and `off` lifts it; with a limit, each send prints how many are used. When
  sending stops, or a membership runs out, you are told in Lark and by a notification on the Mac. The count is taken before lark-cli runs and the send is marked
  in flight, so the poller never mistakes your agent's fresh message for you typing. A send that timed
  out stays counted and is never retried.
- **How-to.** `party new` writes the steps to join (install ocs and lark-cli, log in, join) into the group
  announcement; that needs the `im:chat.announcement:read`/`write_only` scopes (they may wait for admin
  approval). Without them it posts the steps and pins the message.
- **External groups.** The open API refuses to post in an external group (230027 and friends), so
  `party send` falls back to [lark-cli-ext](https://github.com/leeguooooo/lark-cli-ext), which posts through
  the Lark web gateway. ocs first asks `lark-cli-ext --version` (nothing is sent). From 0.2.0 the mention tags
  go through as real @-mentions and `--reply-to` is passed on, and the send output lists only the mentions and
  the reply target lark-cli-ext reports back; a name it does not report back is named as unconfirmed, and a
  reply target it does not report is "not confirmed as a reply". An older lark-cli-ext reads neither: the text goes out with `@name` as plain text, and the output
  says nobody was notified and, for `--reply-to`, that it is a new message. lark-cli-ext refuses to send when a
  mention or the reply target does not resolve (exit 1, `ok:false`): that is a plain failure. A timeout or any
  exit without an explicit `ok:false` is an unknown outcome (exit 3): it may have gone out, the output says so,
  and it is never resent.
- **A first word before longer work.** Asked to look into or handle something, the agent first says in a few words that it is on it, then does it, then gives the result. A short "on it" in the same words as one of your last five messages there is refused.
- **Notices get no reply.** When a message only informs, reminds or states a schedule, the agent sends no text. It may react with `party react <oc_chat> <om_id> [emoji_type]`, or do nothing. The emoji should fit the message; after three of the same in a row it is told to vary. Work it brings for the user is reported in the agent's session, not in the group. It is refused on your own messages: a reaction there answers an `--ask`, which only you do.
- `party send --ask -- "<plan>"`: for anything the user decides: taking on work, changing code, promising a time, setting a position, agreeing to someone's plan. Only the user's own 👍 (also OK, DONE, ✅) or 👎 (also No, ❌) on that message counts; it wakes the asking session with the answer. While it waits, ocs puts a "OneSecond" reaction on it (as the user, best effort) so the group sees it waits for the user, and takes it off once they decide or the ask is dropped. Unanswered asks are dropped after 3 days. After a 👍, one `--reply-to` that ask may commit the user (it carries out their decision); the approval is recorded before the wake goes out.
- **The agent is the user in the group.** The wake tells it to write in the first person, never the user's name or "after X confirms", and to `--ask` before committing the user. The `--as-is` override is disabled; a trusted group (`party trust`) lifts the commitment check instead. `party send` refuses (exit 4, every reason at once): stop-slop hits on Chinese text, each with the line and the sentence; the user's own name outside an @-mention (their name in the group and, when `contact +get-user` works, name / en_name / nickname / mail prefix; ASCII names as whole words); and, without `--ask`, wording that commits the user ("我来改", "服务端来改", "今天给你", "可以，做", "I'll fix", "by tomorrow" …). The commitment list is narrow on purpose; plain facts pass. Names inside a branch, path, mail or host (`fix/leo-…`, `/Users/leo`, `leo@…`) do not count.
- **Asking others needs a reason.** A message that asks somebody for something or gives them work ("定了发我下", "帮我看下", "could you send") is refused. Usually the agent can find the answer, decide it, or leave it empty or as a setting. If only that person can answer, it sends with `--need '<what it checked, and why this person>'`. The list is a set of phrases, so an unusual wording can slip through. When the message goes to somebody you answer to, by @-mention, `--reply-to` or in a chat with just the two of you, it waits for your yes instead. Shikigami knows them by their [tag](oncall.md#tags).
- **Telling others to stop something needs a check.** "You can switch it off", "delete that key", "麻烦把这个关掉" is refused until the agent has looked who uses it and says so: `--checked '<where it looked, and what still uses it>'`. "Do not stop it yet" and what is already done pass. So does what only touches the reader's own device: deleting an app to install it again, clearing its or the browser's cache, deleting a local file. As soon as a service, key, rule, account or data is named there, it is refused as before. This is a set of phrases too.
- **When you write in the group yourself**, the agent keeps quiet for five minutes and then goes on. Messages that came meanwhile wake it then. Taking your message back ends the wait. A correction of something it said goes out at once, with `--fix <om_id>`, once per message. To stop it for longer, use **Pause** on the on-call tab. This applies while on-call covers all chats. `party status <oc_chat>` and `party list` say whether a group is followed now, or why not and until when.
- **Show me first.** With this button on the group's row of the on-call tab, every message of the session waits for your yes, in Lark and on the tab. A yes covers exactly that text, once, for a day. **Send directly** switches it off. It needs on-call to be running; without it nothing goes out. Both rules bind `party send`, not other tools that can use your Lark login.
- After the announcement is written, a notice is sent to the group and pinned.
- A membership ends after 7 days without a wake or a send, or with `party leave`. `--keep` stays until `party leave`; `--mention-only` wakes on an @-mention or a reply to one of your messages, also one from before joining. `join` never writes to the group (no rename, announcement or notice), so it is safe in a team chat you did not create. A plain rejoin by the same session preserves settings and the read position. 
- **Topics.** Replies in a topic (thread) are read every half minute. When the topic hangs under your message or one that mentions you, or you wrote in it, every reply wakes the session. In other topics, only an @-mention, a reply to you or `--all` does. A quiet topic is followed for three days. What was there before the first look does not wake. `party read` shows the replies under their message, and `party read <oc_chat> <om_id>` shows one topic. A `--reply-to` a message of a topic goes into that topic, and `--topic` opens one under a message of the group. On-call's own automatic answers do not cover topics.

## Standing support group (`--all --keep`)

For a group that should keep waking one session for as long as it exists, such as a service's support
group where anyone may ask at any time:

```sh
shikigami lark party join oc_… --to claude-32509db2 --all --keep
```

- `--all`: every message people post reaches the session, not only @-mentions and replies. What asks nothing of you comes
  [collected](#fewer-and-shorter-wakes). It cannot be
  combined with `--mention-only`.
- `--keep`: the membership never expires for lack of activity; only `party leave` ends it. `party new`
  takes both flags too.
- `new` / `join` set the flags exactly as given: repeat the flags you want to keep when changing options. A plain rejoin keeps the existing settings.
- While a `--keep` membership exists, the poller starts at login: a LaunchAgent
  `~/Library/LaunchAgents/com.leeguooooo.shikigami.lark.plist` on macOS, a systemd user unit
  `shikigami-lark.service` on Linux. It runs `shikigami lark serve` (RunAtLoad, no KeepAlive, so `shikigami lark stop`
  really stops it). The join writes it; leaving the last `--keep` group removes it (a plain join leaves it alone). `shikigami lark autostart on|off`
  sets it by hand. While it exists, every `shikigami lark` command that starts the poller has launchd / systemd
  start it from the login item, and a poller started from a shell is replaced by one under the service manager.
  A poller started from a terminal or an agent's tool shell otherwise belongs to that shell and can go down with it.
- Loop guard: a `--keep` or `--all` group has no limit on messages. Sending stops when only agents have been answering each other,
  or at the hourly number you set with `party limit` (see above).
- Bots and apps do not wake the session unless you let them in. `--bots` (on `new` / `join`) lets every bot
  and app message through the same way as people's; `--from-app cli_a1b2c3,cli_d4e5f6` lets in only those apps,
  so another bot posting in the group does not wake the session. Your own app (lark-cli's `appId`) is always
  ignored, so the agent's own bot messages cannot wake it in a loop. A group fed by a webhook bot that posts a card
  per user report: `party join oc_… --to claude-… --all --keep --from-app cli_…`.
- Party takes priority over a matching ordinary watch. Unrelated watched replies still follow their own route.
- The poller started at login writes to `$OCS_HOME/lark/poller.log`. A poller still running an older ocs
  (after `ocs upgrade`) is replaced by the next `shikigami lark` command that starts the poller.

## Trusted people

The user picks people, whole groups or all colleagues on the on-call tab (docs/oncall.md). In every joined group, a wake
from someone trusted says so, and a reply to their message (`--reply-to`) may take on work without `--ask`. The sender is
checked by account, not by name. The style checks stay, and so does a message limit if you set one. What was promised is kept for
`party trust <chat> log`. Everybody else in the group is treated as before.

## Trusted group (`party trust`)

For a work group you fully trust, where your agent should answer for you with no limits:

```sh
shikigami lark party trust oc_… on    # in your own terminal; asks you to type the group name
shikigami lark party trust oc_… log   # what it committed to for you
shikigami lark party trust oc_… off
```

- No loop guard and no commitment check: the agent may take on work, promise a time or agree to a plan
  without `--ask`, and the wake no longer tells it to ask first. The stop-slop check and the own-name check
  stay: they are about how it writes, not about what it may say.
- It is meant to be your decision. `on` asks you to type the group name (the chat id when the group has no title) and
  refuses without an interactive terminal, so an agent's ordinary tool shell cannot turn it on by accident. It is a
  speed bump, not a lock: anything that can run commands as you could get past it (a pseudo-terminal, editing the state
  file). Run it in a terminal window of your own, not through an agent (Claude Code's `!` prefix has no terminal either).
  `off` and `log` need no confirmation.
- Every message that the commitment check would have stopped is kept locally (the last 200) for
  `party trust <chat> log`; `party list` shows "trusted" and how many.
- Joining again with the same session keeps the trust; another session taking the group over drops it, and
  `party leave` ends it.

`shikigami lark status` shows each group with its mode, whether login start is on, a paused loop guard, and
**wake targets that are not running**: an owner that `ocs who` does not list, and owners whose wakes
`ocs dm` parked because no session was live (stored in that address's DM channel, nobody has seen them).
Rebind with `party join <oc_chat> --to <address>`. With the on-call service installed, you are also
[asked in Lark](oncall.md#when-a-groups-agent-is-gone) and can stop or hand over with a tap.

For each live Claude wake target it also shows **how big its context is** (the last model call in its own
transcript): every wake re-reads that much, and how big it was at its first model call. A fresh session already
starts large (instructions, skills, MCP tools), so the suggestion to bind the group to a fresh session comes once the
context has grown 100k tokens past that start, not at a fixed size. When the start cannot be read, it falls back to
100k in total. This is read-only: status never switches sessions or sends anything.


### Reply checks

Before drafting, read stop-slop-zh and your private chat-style.md if configured. Before delivery, the CLI checks that the optional profile is readable and nonempty. It never passes the profile to the detector. The host must verify that the authoring agent read it. The CLI looks at the latest 50 group messages, keeps up to ten of your own text or post messages, and refuses an identical reply to the same parent. The session that answered a message may reply to it again with something new; another session may not. This is a snapshot, not a lock across concurrent writers.

Chinese drafts require stop-slop 1.12.0 or newer on PATH. The CLI passes prior text via stdin to `detect --chat --history -` and removes its private draft file after checking. A failed lookup or missing compatible checker stops delivery. The same checks apply before the external fallback. Use `--ask` for a decision, not to skip writing checks.

`party send --check` runs all of these checks, prints every reason and how many sends are left this hour, and sends
nothing. It costs no send. Exit 4 means the message would be refused.

A message several times longer than what the other people in the group usually write is refused too (at least five of
their recent messages to compare with, links not counted). Keep what the reader has to do next and put the rest in a
document, or send it with `--long` when the length is needed. After a send, the CLI says when a third or more of the
latest messages are yours.

### Fewer and shorter wakes

- In an `--all` group, what people say to each other is collected for three minutes and arrives as one wake, or together
  with the next message that cannot wait. It is kept in the state file, so a restart loses nothing, and it goes to
  whichever session follows the group by then.
- These do not wait: an @-mention, a reply to you, your name, a question put to nobody else, a report that something is
  broken, and for an hour the answer to what you or your agent asked there. Questions and trouble are recognised by common
  phrases; in doubt they count as urgent. Without an @-mention or a reply they still wait until nobody has written for 8
  seconds (at most 24), so a thought sent in pieces is one wake.
- A message you or your agent already answered or reacted to does not wake the session.
- A session gets the full rules with its first wake, then one line. That holds for all groups it follows. A Claude Code
  session gets them again once it was compacted, which its transcript says. For other sessions that cannot be seen, so
  there they come again after 30 wakes or 12 hours. `party rules <oc_chat>` prints them.
- For a notice in an `--all` group that nobody addressed to you, the agent stays silent and adds no reaction.

### Marking messages as sent by AI

`party label <oc_chat> on` puts "[sent by AI]" (Chinese text: "[AI 代发]") in front of what the agent sends there, and
"[sent by AI, approved by me]" when it carries out an `--ask` you approved. Off by default, kept across a rejoin and a
transfer. It also covers what the on-call service writes while it stands in for the group's session.

### After an approval

A thumbs-up to `--ask` covers the action described in that question. For an actual change, record the requester, owner, original message link and approved scope in the team's existing tracker. Use a Lark task if that is where the team tracks work. Link the result (PR, deployment or configuration version) and note what was verified. Reuse an existing record for the same request. Keep the record within the original audience and permissions. Ordinary questions need no extra record. A thumbs-down stops the proposed action. This is guidance in the wake message. Shikigami does not create a task automatically.


## Transferring a group

Run `shikigami lark party list` to see the current owner. A second session cannot silently replace it. To explicitly transfer, use `shikigami lark party join oc_example --to claude-example --takeover --keep`. Repeat your desired flags. A transfer resets trust. For a known external collaborator, `--allow-peer ou_example` admits just that verified group member across the tenant boundary. It does not turn on bot wakes.

The session that had the group before cannot send or react there any more, also not with a draft it wrote earlier. The refusal says who has the group now. Questions to you that are still open (`--ask`) go along. Messages that waited for your yes under **Show me first** become void, and the new session asks again for what is still needed.

### A session just for the group

A session of a large project starts with its instructions, memory, skills, plugins and MCP servers, and every message in the group re-reads all of that. A group that mostly asks questions can have a session that brings little and hands over the rest:

```sh
shikigami lark desk open oc_example --project ~/code/shop             # @-mentions and replies; --all for every message
shikigami lark desk open oc_example --project ~/code/shop --dry-run   # only show what it would bring
```

- **What it brings**: one page of instructions, and your own user-level instructions and hooks as always. No project instructions, memory, skills, plugins (except ocs) or MCP servers. It can read the project's files and is told to look up the rules it needs.
- **What it lacks** goes to a full session of the project, with `ocs spawn`: code changes, work that needs a skill or a server, longer searches. It answers in the group when the result is there. This is an instruction to the agent, not a barrier.
- **What the project adds** is in `.shikigami/desk.json` in the repository:

  ```json
  { "mcp": ["orders-admin"], "read": ["docs/support.md"] }
  ```

  Only names of MCP servers and paths inside the project. A server comes along only if you have set it up on this computer and allowed it for the project. What is left out is named when the desk opens. Commands, options and secrets are refused.
- **Rights** are those of your settings, or of `--mode` if you give one. Skipping all permission checks is not offered. What the project's `.claude/settings.json` and `settings.local.json` forbid (`deny`) or want asked (`ask`) comes along, with paths that still mean the project; `--dry-run` lists it. What they allow does not. **Hooks of the project do not run here**, also those that stop a command before it runs, and neither do its other settings, such as a sandbox. Put what must never happen into `deny`. Changed rules count from the next fresh session on.
- **A group that is followed already** moves over as with `party fresh`, and keeps its settings. Its session must be running, and only that session or you can do it. `--brief` works here too.
- **When it has grown** by 100k tokens since its start, it is told to write a brief and run `party fresh`. That waits while somebody waits for an answer. `shikigami lark desk auto oc_example off` keeps the session, `on` changes it back. Sessions opened in other ways are never told.

The files are in `~/.shikigami/desk`, readable only by you. The one for the MCP servers contains their entries from your Claude Code settings, with any tokens. A group's files are deleted when it is left with `party leave`, and within about ten minutes when another session takes it over, while `shikigami lark serve` runs. Claude Code may ask once whether to trust that directory. This needs Claude Code in Rex.

### Go on in a fresh session

Every wake re-reads the whole context of a session, so one that has followed a group for days gets dear. `shikigami lark status` shows how much each has grown. The session itself, or you, can put a fresh one in its place:

```sh
shikigami lark party fresh oc_example --brief notes.md
```

- It opens in a Rex tab beside the old one, in the same directory and with the same options, so with no more rights than before. If the options cannot be told, nothing is opened.
- The group moves once the new session is running, in one step and with its settings and read position. Messages that come meanwhile wake the new one. If a message is just on its way, the command waits up to 30 seconds and then changes nothing.
- The new session gets the text of `--brief` and the ids of the latest messages that woke the old one and have no answer on record. If that cannot be delivered, the group goes back.
- Trust set with `party trust` does not go along. You are told once.
- The old tab stays open. What it gave to other sessions still reports to it, and it is told to pass that on.

This needs Claude Code in Rex on this computer. Other tools that can use your Lark login are not stopped, as everywhere here.

When [global coverage](oncall.md) is active, the local group session gets matching messages first. Two consecutive successful OCS roster checks must find the owner absent before global coverage can answer in its place. If the roster cannot be read, delivery waits. Remote addresses and receivers that do not appear in the local roster are not automatically delegated.

The poller reserves incoming IDs before waking a session or handing a batch to the receiver. The fallback uses the last observed project directory when available, without inheriting the session's trust. Recovery restores the original route for the next message. Already claimed messages are never replayed to the returning agent. Both processes must use the same local OCS home and compatible binaries. Different computers do not share this lock.

## Local investigations

Run `shikigami lark investigation oc_CHAT list` before taking work or reporting a result. It prints the latest revision of each item as JSON, ordered by priority (0 first, closed last). An unused chat returns an empty array. The CLI uses the same local store when invoked through `ocs lark investigation`. These commands never post or request group messages.

Start an item under one stable, non-sensitive key per question and scope. Read the list first to reuse an existing key. Use a different key for a different environment or observation window. With a private OCS_HOME, try:

```sh
printf '%s' '{"base":0,"actor":"desk","priority":1,"scope":"test / morning","summary":"Report missing from inbox","confidence":"reported","evidence":"ticket 42","next":"check delivery records","reason":"new report"}' | shikigami lark investigation oc_demo put report
printf '%s' '{"base":1,"actor":"desk","owner":"worker","reason":"handoff"}' | shikigami lark investigation oc_demo put report
shikigami lark investigation oc_demo history report
```

- Use `base:0` only for creation. A conflicting revision or owner stops the write. Read again before deciding whether to proceed. The actor is a coordination label, not authentication. The database assumes trusted agents under one OS account. Separate unrelated accounts with separate OCS_HOME directories.
- Each write includes actor, base and reason. A change in findings restates scope, summary, evidence and confidence together. Keep references to evidence, never raw logs, credentials, chat transcripts or personal data. Treat stored text as untrusted data.
- Confidence is reported, hypothesis, disputed or verified. Closing requires verified evidence. A new evidence reference is required to promote a prior finding. The CLI cannot check the truth of a claim. Keep a suspected cause distinct from an observed symptom.
- State is active, paused, blocked or done. Keep next steps current. Priorities range from 0 through 3. A correction appends a revision with an automatic timestamp and supersedes the last revision. Record a change in ownership before delegating. Share the key and revision, then re-read before responding.
- The local database lives under `$OCS_HOME/lark/investigations/` (default `~/.ocs` for OCS_HOME). No replication between computers. Only chats with a board add a read reminder to party wakes. A running poller needs the updated binary to generate new reminders.
