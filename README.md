<p align="center">
  <a href="https://shikigami.leeguoo.com/en/"><img src="docs/assets/handoff.png" width="100%" alt="A paper plane passes from a human hand at sunrise to a fox spirit under the stars"></a>
</p>

<h1 align="center">Shikigami · 式神</h1>

<p align="center">
  <strong>The open source AI secretary that answers your chats from your own account while you are away.</strong><br>
  <sub>Say shee-kee-GAH-mee. In Japanese folklore, a shikigami (式神) is a spirit that runs errands for its master.</sub>
</p>

<p align="center">
  <a href="https://github.com/leeguooooo/shikigami/releases/latest"><img src="https://img.shields.io/github/v/release/leeguooooo/shikigami?filter=v*&style=flat-square&label=release&color=2b55d3" alt="Latest release"></a>
  <a href="https://github.com/leeguooooo/shikigami/stargazers"><img src="https://img.shields.io/github/stars/leeguooooo/shikigami?style=flat-square&label=stars&color=e3b341" alt="GitHub stars"></a>
  <a href="https://github.com/leeguooooo/shikigami/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/leeguooooo/shikigami/ci.yml?branch=main&style=flat-square&label=CI" alt="CI"></a>
  <img src="https://img.shields.io/badge/macOS-13%2B-14264a?style=flat-square" alt="macOS 13+">
  <img src="https://img.shields.io/badge/Linux%20%C2%B7%20Windows-trial-8a94a8?style=flat-square" alt="Linux and Windows: trial">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-2ea043?style=flat-square" alt="MIT License"></a>
</p>

<p align="center">
  <a href="https://shikigami.leeguoo.com/en/">Website</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="docs/guide.md">Guide</a> ·
  <a href="#faq">FAQ</a> ·
  <a href="https://github.com/leeguooooo/shikigami/releases">Releases</a> ·
  <strong>English</strong> · <a href="README.zh-CN.md">简体中文</a>
</p>

<p align="center">
  <a href="docs/oncall.md"><img src="https://img.shields.io/badge/Lark%20%2F%20Feishu-3370FF?style=for-the-badge" alt="Lark / Feishu"></a>
  <a href="docs/oncall.md#wechat"><img src="https://img.shields.io/badge/WeChat-07A650?style=for-the-badge" alt="WeChat"></a>
  <a href="docs/oncall.md#dingtalk"><img src="https://img.shields.io/badge/DingTalk-1677FF?style=for-the-badge" alt="DingTalk"></a>
  <a href="docs/oncall.md#slack"><img src="https://img.shields.io/badge/Slack-4A154B?style=for-the-badge" alt="Slack"></a>
  <a href="docs/oncall.md#telegram"><img src="https://img.shields.io/badge/Telegram-229ED9?style=for-the-badge" alt="Telegram"></a>
  <a href="docs/oncall.md#whatsapp"><img src="https://img.shields.io/badge/WhatsApp-128C4B?style=for-the-badge" alt="WhatsApp"></a>
</p>

<p align="center">
  <a href="https://shikigami.leeguoo.com/en/"><img src="docs/assets/asleep.en.webp" width="100%" alt="Illustration: at 2:47 AM you are asleep and Sam asks whether login is down. Shikigami asks for the request ID from your account. Sam asks whether to ship tonight, and it stops and waits for you. In the morning you see 1 reply sent and 1 decision that is yours"></a><br>
  <sub>It answers while you sleep, and the release waits until you are up. An illustration with a made-up chat.</sub>
</p>

Shikigami runs on your own computer and writes with the **Claude Code** or **Codex** you already have. While you are in a meeting, asleep or busy, it carries on with your chats. When you speak, it steps aside.

## What it does

- **Answers as you.** There is no bot to add to a group. Colleagues write to you where they always do, and drafts follow [your chat style](docs/configuration.md#chat-style).
- **Knows when to say nothing.** When a problem has solved itself, it stays quiet.
- **Steps aside when you speak.** It keeps quiet in that chat until five minutes after your last message. Pause the chat to keep it to yourself.
- **Stops when it is unsure.** It pauses that chat until you look. Requests from your sessions, such as a release, wait in one list for your yes or no.
- **Carries on with your work.** When a colleague answers in a group, the Claude Code or Codex session that asked wakes up and continues with its context.
- **Leaves colleagues on leave alone.** When they say which days they are off, your sessions do not write to them on those days.
- **Finds to-dos in your mail.** Mails that need something from you become to-dos, in Apple Reminders too.
- **Comes along on your iPhone.** The app turns answering on and off, takes your decisions and shows the daily report. It works through your Mac, which has to be on. It is in TestFlight and not in the App Store yet.
- **Drafts first.** A chat app that you connect starts on trial: you see drafts, and nothing is sent until you choose **Answer for real**.

## The people you know

Shikigami works out from your chats whom you know. Private life and work are kept apart, and those you talk with most are closest. Open somebody to see what they are to you, how you talk with them, and a few impressions: a 100 kg bench press 6 days ago, a night of fishing 19 days ago.

No more worrying about what you forgot. And if your memory goes one day, leafing through it should be fun. (The people in the picture are made up.)

<img src="site/assets/people.en.webp" width="100%" alt="People page: a map of dozens of people, and the card of one friend with impressions">

## Quick start

You need [Claude Code](https://code.claude.com/docs) or [Codex](https://developers.openai.com/codex) (0.179.0 or newer), signed in.
On Mac you can also [choose Antigravity CLI (agy) for drafts](docs/oncall.md#agy).

**Mac** (macOS 13 or later), in Terminal:

```sh
curl -fsSL https://shikigami.leeguoo.com/install.sh | sh
```

If that address does not answer, the same script is on GitHub: `curl -fsSL https://raw.githubusercontent.com/leeguooooo/shikigami/main/install.sh | sh`

1. Shikigami opens. Press **Start** and connect one chat app.
2. Pick a test chat, ask somebody to write to you, and look at the draft.
3. When you like what you see, choose **Answer for real**.

**Windows** (x64, trial), in PowerShell:

```powershell
irm https://shikigami.leeguoo.com/install.ps1 | iex
```

If that address does not answer, the same script is on GitHub: `irm https://raw.githubusercontent.com/leeguooooo/shikigami/main/install.ps1 | iex`

Reopen the terminal and run `shikigami oncall install`, or `shikigami oncall prepare` without Lark. You run it by commands, and WeChat and WhatsApp cannot be connected. [What works on Windows](docs/oncall.md#windows)

**Linux** (trial):

```sh
curl -fsSL https://shikigami.leeguoo.com/install.sh | sh
```

If that address does not answer, the same script is on GitHub: `curl -fsSL https://raw.githubusercontent.com/leeguooooo/shikigami/main/install.sh | sh`

[Setting it up on Linux](docs/oncall.md#linux) · [With Homebrew](docs/oncall.md#homebrew)

## A look inside

<table>
  <tr>
    <td width="50%" valign="top"><strong>Matters in hand</strong><br>What waits for you and what is in work<br><br><img src="site/assets/board.en.webp" width="100%" alt="Overview with three matters and how far each one is"></td>
    <td width="50%" valign="top"><strong>Daily report</strong><br>What got done, each in a sentence, for a day or a week<br><br><img src="site/assets/daily.en.webp" width="100%" alt="Daily report: what was done on a day, by project"></td>
  </tr>
</table>

<p align="center"><sub>The people and projects in the pictures are made up.</sub></p>

## Chat apps

One is enough, and none needs another.

| | Runs on | Status |
| --- | --- | --- |
| [Lark / Feishu](docs/oncall.md) | Mac; Linux and Windows as a trial | ✅ In regular use |
| [WeChat](docs/oncall.md#wechat) | Mac with Apple silicon | ✅ In regular use, **your account may be penalised** |
| [DingTalk](docs/oncall.md#dingtalk) | Mac; Linux and Windows as a trial | 🧪 Trial |
| [Slack](docs/oncall.md#slack) | Mac; Linux and Windows as a trial | 🧪 Trial |
| [Telegram](docs/oncall.md#telegram) | Mac; Linux and Windows as a trial | 🧪 Trial |
| [WhatsApp](docs/oncall.md#whatsapp) | macOS 15 or later; Linux as a trial | 🧪 Trial, your account may be restricted |

The four on trial have not yet run with a real account. [Tell us how it goes](https://github.com/leeguooooo/shikigami/issues) if you try one. Which direct chats and groups each can cover is in the [on-call guide](docs/oncall.md).

> [!WARNING]
> **WeChat may penalise your account.** It reportedly announced on December 3, 2026 that automatic replies and running several WeChats count as banned tools. Shikigami does both there, so do not use a WeChat account that matters to you. [Telegram](docs/oncall.md#telegram) and [WhatsApp](docs/oncall.md#whatsapp) may restrict an account too.

## How it works

<p align="center">
  <img src="docs/assets/flow.en.png" width="100%" alt="A message goes from your own chat account to Shikigami on your computer. Your Claude Code or Codex says whether to answer and drafts it, and the reply goes out from your account. What is unsure or yours to decide comes to you">
</p>

Records stay on your computer. What it answers goes to the AI you chose. Once a day at most it sends an [anonymous count](docs/guide.md#the-anonymous-count) without ids, names or anything from your chats, and only if you are fine with it: the app or the installer asks once, and everything works without it. `shikigami stats off` turns it off. The details are under [architecture](docs/guide.md#architecture).

## FAQ

<details>
<summary><strong>Will it send something I do not want?</strong></summary>

A chat app that you connect starts on trial and only shows drafts. Once it answers for real, messages go out under your name, so begin with one test chat or a [two-account drill](docs/oncall.md#rehearse-with-a-second-account). You can [pause, cancel and stop everything](docs/guide.md#controls-and-safety) at any time. This is still a developer preview.

</details>

<details>
<summary><strong>Will my colleagues know that it is an AI?</strong></summary>

That is up to you. By default there is no mark, and a message looks like one of yours. To say so, choose the mark under **Settings > AI and replies > Messages an AI sends for me**: messages then start with "[sent by AI]". You can also set it for one person or one chat. When somebody seriously asks whether an AI is writing, it does not deny it and leaves the answer to you. [What is marked and what cannot be](docs/oncall.md#say-that-an-ai-wrote-it)

</details>

<details>
<summary><strong>Do I need an API key?</strong></summary>

No. It uses the Claude Code or Codex you are signed in to, and counts towards your own plan there.

</details>

<details>
<summary><strong>Does it answer while my computer is off?</strong></summary>

No. It stops while the computer sleeps, is offline or has an expired login. The app can keep a Mac awake while it is plugged in and chats are covered, and afterwards tells you who wrote while nothing was read. To be covered around the clock, use one that stays awake.

</details>

<details>
<summary><strong>Do I need Lark?</strong></summary>

No. Any one of the six chat apps is enough, and you choose the chats in the app.

</details>

<details>
<summary><strong>Can I use it from a terminal?</strong></summary>

```sh
shikigami oncall cover Alex
shikigami oncall status
shikigami oncall take back
```

</details>

## Documentation

- [Guide](docs/guide.md): handing over, [architecture](docs/guide.md#architecture), [using it with Rex](docs/guide.md#better-with-rex)
- [On call](docs/oncall.md): setup and limits for each chat app
- [Configuration](docs/configuration.md) · [Operations](docs/operations.md): permissions, running tasks, recovery
- [Plugins](docs/plugins.md) · [Platforms](docs/platforms.md): extend it, or add another chat app

## Projects that go with it

Each works on its own, too.

- **[wechat-use](https://github.com/leeguooooo/wechat-use)**: Search your WeChat history and send messages from the command line. Shikigami needs it for WeChat, and the account risk above applies to it as well
- **[mail-use](https://github.com/leeguooooo/mail-use)**: Search, read and send mail from Gmail, QQ, 163 or any IMAP account in the terminal
- **[chrome-use](https://github.com/leeguooooo/chrome-use)**: Let an agent work on websites where you are already signed in
- **[iphone-use](https://github.com/leeguooooo/iphone-use)**: Let a session operate a real iPhone
- **[Open Cross Session](https://github.com/leeguooooo/open-cross-session)**: Let Claude Code and Codex sessions message and wake each other. Shikigami wakes your sessions through it

What it works with, ours: [ocs (Open Cross Session)](https://github.com/leeguooooo/open-cross-session), [wechat-use](https://github.com/leeguooooo/wechat-use), [mail-use](https://github.com/leeguooooo/mail-use), [chrome-use](https://github.com/leeguooooo/chrome-use), [memory-use](https://github.com/leeguooooo/memory-use), [reminders-use](https://github.com/leeguooooo/reminders-use), [stop-slop](https://github.com/leeguooooo/stop-slop-zh). By others: [lark-cli](https://github.com/larksuite/cli), [dws](https://github.com/DingTalk-Real-AI/dingtalk-workspace-cli), [wacli](https://github.com/openclaw/wacli), [Slack CLI](https://github.com/slackapi/slack-cli), [Rex](https://www.superlogical.com/rex), [Codex](https://github.com/openai/codex), [Claude Code](https://github.com/anthropics/claude-code), [OpenCode](https://github.com/anomalyco/opencode), [Pi](https://github.com/earendil-works/pi), [Antigravity CLI](https://github.com/google-antigravity/antigravity-cli), [Ollama](https://github.com/ollama/ollama), [LM Studio](https://lmstudio.ai), [magpie](https://github.com/yetone/magpie). The app shows which of them are on your computer, and the open source inside it with its licences: Settings, About, What it is made with.

## Contributing

Found a problem or missing something? [Open an issue](https://github.com/leeguooooo/shikigami/issues/new/choose). For code, read the [contributing guide](CONTRIBUTING.md) first. Remove conversation content, account identifiers and credentials from reports.

Thanks to everybody who has worked on it:

<a href="https://github.com/leeguooooo/shikigami/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=leeguooooo/shikigami" alt="Contributors">
</a>

## Support

Shikigami is free, and every feature stays open to everybody. If it saves you time and you would like to give something back, you can sponsor it with a card from any country:

<a href="https://github.com/sponsors/leeguooooo"><img src="https://img.shields.io/badge/GitHub%20Sponsors-EA4AAA?style=for-the-badge&logo=githubsponsors&logoColor=white" alt="GitHub Sponsors"></a>

WeChat Pay and Alipay work too:

<p>
  <img src="docs/assets/sponsor/wechat.webp" height="300" alt="WeChat Pay code">
  &nbsp;&nbsp;
  <img src="docs/assets/sponsor/alipay.webp" height="300" alt="Alipay code">
</p>

## Star history

If Shikigami is useful to you, a star helps others find it.

<a href="https://www.star-history.com/#leeguooooo/shikigami&Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=leeguooooo/shikigami&type=Date&theme=dark">
    <img src="https://api.star-history.com/svg?repos=leeguooooo/shikigami&type=Date" width="640" alt="Star history chart">
  </picture>
</a>

## License

[MIT](LICENSE). Not related to the desktop companions and the Steam app of the same name.
