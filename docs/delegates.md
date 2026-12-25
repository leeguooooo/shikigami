# Let somebody else decide

English · [简体中文](delegates.zh-CN.md)

Sessions put what they may not decide themselves [to you](oncall.md#decisions-that-sessions-need-from-you). If a colleague knows a group or a project better, let the sessions ask that person instead.

## Set it up

Tell a session: "for this group, ask Karl" or "ask Karl and Mia about project Starmap". It looks the people up in Lark and suggests them. The suggestion waits for you on the on-call tab under **People who decide for you**, and in the Mac app under **Settings > People who decide for you**. Read who it is and what they would decide, then agree. A suggestion lapses after three days.

| Setting | Counts for |
| --- | --- |
| A group | Requests about that group |
| A project | Requests of sessions that work in its repository, or that name the project. Projects are those of your [tags](oncall.md#tags). |
| Everywhere | All other requests of all sessions, whatever group or direct chat they come from |

The narrowest one counts: group, then project, then everywhere. Without any, you are asked as before. Up to five people can be in one setting.

**High-risk matters still come to you**: what cannot be undone, production releases, deleting data, spending, and access or secrets. Each setting has a switch, **Also what is high-risk**, that gives these to the people too. It is off at first, asks you to confirm, and goes off again when the people change.

Only you can set, change or end this, by a click on the on-call tab or in the Mac app. There is no command for it, and a paired phone cannot do it. The people you name cannot change it or pass it on.

## What they see

They are asked from your Lark account, in the words of the session:

- **The request is about a group and one of them is in it:** one message in that group, with an @-mention of each of them who is there. Everybody in the group can read it.
- **Otherwise:** a direct chat with the first person. After four hours without an answer the next person is asked.

They answer by replying to that message or with a reaction such as 👍 or 👎. In the direct chat, a plain message counts too if it is the only open question there. Only the accounts you named count, not others in the group and not bots.

Nothing goes out between 23:00 and 8:00. After four hours there is one reminder in the group. After 24 hours without an answer the request comes to you. No answer is never a yes.

Before it goes out, the text is checked. Internal ids, paths, session addresses, secrets, words that sound like a bot, and passages from your direct chats stop it. The session then has to write it anew.

## Who counts

- **The first answer counts.** Nobody gets a second message about it.
- **If somebody else then objects** before the session has begun, it stops and the request comes to you. If it has begun, the session is told to stop, and you are told as well.
- **Your own answer always counts**, also when somebody else answered in the last 24 hours. Reply in the group, or use the on-call tab or the app.

The on-call tab and the Mac app show whom a request waits for. End a setting there at any time. Requests that wait under it then come to you.

## For sessions

```sh
shikigami lark oncall delegate                                        # what is set
shikigami lark oncall delegate suggest --chat oc_example ou_example   # or --project <name>, or --all; the user confirms
shikigami lark oncall ask --chat oc_example '<text>'                  # about a group; --reply-to <om_…> answers a message there
shikigami lark oncall ask --project starmap '<text>'                  # default: the repository the session works in
shikigami lark oncall ask --user '<text>'                             # the user, whatever is set
shikigami lark oncall asked <id>                                      # who answered, and under which setting
shikigami lark oncall start <id>                                      # right before beginning
```

## What this does not stop

- A session says itself what a request is about, and high-risk matters are recognised by `--final` and by words. A request that hides what it does can reach the wrong person.
- Whether work has begun is known only from `oncall start`.
- In a group, an answer that is neither a reply to the message nor a reaction to it is not recognised.
- A program that can use your Lark login on this Mac, or write to Shikigami's files, can get around this. It is no protection against a hostile agent.
