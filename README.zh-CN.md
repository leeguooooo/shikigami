<p align="center">
  <a href="https://shikigami.leeguoo.com/"><img src="docs/assets/handoff.png" width="100%" alt="从朝阳到星夜，一根红线连接手中的纸飞机与式神狐狸"></a>
</p>

<h1 align="center">Shikigami · 式神</h1>

<p align="center">
  <strong>开源的 AI 秘书，你不在的时候，用你自己的账号替你回消息。</strong><br>
  <sub>式神读 shì shén，英文名 Shikigami 读 shee-kee-GAH-mee</sub>
</p>

<p align="center">
  <a href="https://github.com/leeguooooo/shikigami/releases/latest"><img src="https://img.shields.io/github/v/release/leeguooooo/shikigami?filter=v*&style=flat-square&label=release&color=2b55d3" alt="最新版本"></a>
  <a href="https://github.com/leeguooooo/shikigami/stargazers"><img src="https://img.shields.io/github/stars/leeguooooo/shikigami?style=flat-square&label=stars&color=e3b341" alt="GitHub Star 数"></a>
  <a href="https://github.com/leeguooooo/shikigami/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/leeguooooo/shikigami/ci.yml?branch=main&style=flat-square&label=CI" alt="CI"></a>
  <img src="https://img.shields.io/badge/macOS-13%2B-14264a?style=flat-square" alt="macOS 13+">
  <img src="https://img.shields.io/badge/Linux%20%C2%B7%20Windows-%E8%AF%95%E7%94%A8-8a94a8?style=flat-square" alt="Linux 和 Windows 试用">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-2ea043?style=flat-square" alt="MIT License"></a>
</p>

<p align="center">
  <a href="https://shikigami.leeguoo.com/">官网</a> ·
  <a href="#快速开始">快速开始</a> ·
  <a href="docs/guide.zh-CN.md">使用指南</a> ·
  <a href="#常见问题">常见问题</a> ·
  <a href="https://github.com/leeguooooo/shikigami/releases">更新记录</a> ·
  <a href="README.md">English</a> · <strong>简体中文</strong>
</p>

<p align="center">
  <a href="docs/oncall.zh-CN.md"><img src="https://img.shields.io/badge/%E9%A3%9E%E4%B9%A6%20%2F%20Lark-3370FF?style=for-the-badge" alt="飞书 / Lark"></a>
  <a href="docs/oncall.zh-CN.md#微信"><img src="https://img.shields.io/badge/%E5%BE%AE%E4%BF%A1-07A650?style=for-the-badge" alt="微信"></a>
  <a href="docs/oncall.zh-CN.md#钉钉"><img src="https://img.shields.io/badge/%E9%92%89%E9%92%89-1677FF?style=for-the-badge" alt="钉钉"></a>
  <a href="docs/oncall.zh-CN.md#slack"><img src="https://img.shields.io/badge/Slack-4A154B?style=for-the-badge" alt="Slack"></a>
  <a href="docs/oncall.zh-CN.md#telegram"><img src="https://img.shields.io/badge/Telegram-229ED9?style=for-the-badge" alt="Telegram"></a>
  <a href="docs/oncall.zh-CN.md#whatsapp"><img src="https://img.shields.io/badge/WhatsApp-128C4B?style=for-the-badge" alt="WhatsApp"></a>
</p>

<p align="center">
  <a href="https://shikigami.leeguoo.com/"><img src="docs/assets/asleep.zh-CN.webp" width="100%" alt="示意动画：凌晨 2:47 你睡着了，小林问登录是不是挂了，式神用你的账号要 request ID；小林再问今晚能不能发版，它停下等你；早上你看到替你回了 1 条，1 件等你定"></a><br>
  <sub>你睡着时它替你回，要不要发版等你醒来定。示意动画，对话是编的。</sub>
</p>

式神跑在你自己的电脑上，回复由你已经装好的 **Claude Code** 或 **Codex** 来写。你开会、睡觉或者手上有事时，它接着回消息；你一开口，它就让开。

## 它能做什么

- **用你自己的账号回。** 不用拉机器人进群，同事照常找你。草稿按[你的聊天习惯](docs/configuration.zh-CN.md#聊天风格)写。
- **知道什么时候不用回。** 问题已经解决，或者只是随口一句，它就不出声。
- **你一开口它就让开。** 从你最后一句算起，它在这个聊天里安静五分钟。想一直自己聊，点「暂停」。
- **拿不准就停下等你。** 某个聊天它拿不准，就先停下。发版这类事，会话会先请示，都列在一处等你点。
- **接着办手上的事。** 同事在群里回了话，原来那个 Claude Code 或 Codex 会话会被叫醒，带着上下文接着做。
- **同事休假就不打扰。** 同事说了哪天休假，那几天会话就不去找。
- **邮件里的事也不漏。** 要你办的邮件会变成待办，能同步到提醒事项。
- **iPhone 上也能管。** 开关代答、答复请示、看日报。手机连的是你的 Mac，Mac 要开着。iPhone 版还在 TestFlight 内测，没有上架。
- **先试写，再真发。** 新接的聊天软件先只写草稿给你看，你点了「直接替我回」才真的发。

## 人脉

式神会从聊天里把认识的人理出来，生活和工作分开，常聊的离得近。点开一个人，能看到是什么关系、平时怎么说话，还有几条印象，比如 6 天前卧推破了一百公斤，19 天前一起去夜钓。

再也不用担心忘事。哪天老年痴呆了，回来翻翻应该会觉得很有意思。（图里的人都是编的）

<img src="site/assets/people.zh.webp" width="100%" alt="人脉页：左边是几十个人的关系图，右边是一个朋友的资料和印象">

## 快速开始

先装好并登录 [Claude Code](https://code.claude.com/docs) 或 [Codex](https://developers.openai.com/codex)（0.179.0 或更新）。
Mac 上也可以[选择 Antigravity CLI（agy）来写草稿](docs/oncall.zh-CN.md#agy)。

**Mac**（macOS 13 以上），在终端里运行：

```sh
curl -fsSL https://shikigami.leeguoo.com/install.sh | sh
```

这个网址打不开时，用 GitHub 上的同一个脚本：`curl -fsSL https://raw.githubusercontent.com/leeguooooo/shikigami/main/install.sh | sh`

1. 装完「式神」会自己打开，点**开始**，连上一个聊天软件。
2. 选一个测试聊天，请人发条消息，看看它写的草稿。
3. 满意了，点**直接替我回**。

**Windows**（x64，试用版），在 PowerShell 里运行：

```powershell
irm https://shikigami.leeguoo.com/install.ps1 | iex
```

这个网址打不开时，用 GitHub 上的同一个脚本：`irm https://raw.githubusercontent.com/leeguooooo/shikigami/main/install.ps1 | iex`

装完重新打开终端，运行 `shikigami oncall install`，没有飞书就运行 `shikigami oncall prepare`。Windows 上主要用命令操作，微信和 WhatsApp 还接不了。[Windows 上能用什么](docs/oncall.zh-CN.md#windows)

**Linux**（试用版）：

```sh
curl -fsSL https://shikigami.leeguoo.com/install.sh | sh
```

这个网址打不开时，用 GitHub 上的同一个脚本：`curl -fsSL https://raw.githubusercontent.com/leeguooooo/shikigami/main/install.sh | sh`

[在 Linux 上设置](docs/oncall.zh-CN.md#linux) · [用 Homebrew 安装](docs/oncall.zh-CN.md#用-homebrew-安装)

## 看看界面

<table>
  <tr>
    <td width="50%" valign="top"><strong>待办和进度</strong><br>等你定的、在办的、别人回了的，都在一处<br><br><img src="site/assets/board.zh.webp" width="100%" alt="总览：在办的三件事，各自到了哪一步"></td>
    <td width="50%" valign="top"><strong>日报</strong><br>一天或一周做成了哪些事，每件一句话<br><br><img src="site/assets/daily.zh.webp" width="100%" alt="日报页：按项目写当天做成的事"></td>
  </tr>
</table>

<p align="center"><sub>截图里的人和项目都是编的。</sub></p>

## 支持的聊天软件

连上一个就能用，互相不依赖。

| | 能在哪跑 | 状态 |
| --- | --- | --- |
| [飞书 / Lark](docs/oncall.zh-CN.md) | Mac，Linux 和 Windows 试用 | ✅ 正式 |
| [微信](docs/oncall.zh-CN.md#微信) | Apple 芯片的 Mac | ✅ 正式，**账号有被处置的风险** |
| [钉钉](docs/oncall.zh-CN.md#钉钉) | Mac，Linux 和 Windows 试用 | 🧪 试用 |
| [Slack](docs/oncall.zh-CN.md#slack) | Mac，Linux 和 Windows 试用 | 🧪 试用 |
| [Telegram](docs/oncall.zh-CN.md#telegram) | Mac，Linux 和 Windows 试用 | 🧪 试用 |
| [WhatsApp](docs/oncall.zh-CN.md#whatsapp) | macOS 15 以上，Linux 试用 | 🧪 试用，账号可能被限制 |

标「试用」的四个还没用真实账号跑过，[欢迎试了告诉我们](https://github.com/leeguooooo/shikigami/issues)。每个软件能接哪些私聊和群，见[值班说明](docs/oncall.zh-CN.md)。

> [!WARNING]
> **微信账号有被处置的风险。** 据报道，微信 2026 年 12 月 3 日公告把自动回复和账号多开列为外挂，式神在微信里两样都沾，重要的微信号别用。[Telegram](docs/oncall.zh-CN.md#telegram) 和 [WhatsApp](docs/oncall.zh-CN.md#whatsapp) 也可能限制账号。

## 它怎么工作

<p align="center">
  <img src="docs/assets/flow.zh-CN.png" width="100%" alt="新消息从你自己的聊天账号到你电脑上的式神，由你的 Claude Code 或 Codex 判断要不要回并写草稿，再从你的账号回出去；拿不准的和要你定的交给你">
</p>

记录留在你的电脑上。要回的内容会交给你选的那个 AI。每天最多发一次[匿名计数](docs/guide.zh-CN.md#匿名统计)，不含账号、名字和聊天内容，你愿意才开始：App 或安装脚本会问一次，不愿意也什么都能用。`shikigami stats off` 关掉。更细的结构见[系统架构](docs/guide.zh-CN.md#系统架构)。

## 常见问题

<details>
<summary><strong>它会不会乱发？</strong></summary>

新接的聊天软件先是试写，只给你看草稿。真发以后，消息就以你的名义发出去，所以先拿一个测试聊天试，或者[用另一个账号演练](docs/oncall.zh-CN.md#用另一个账号演练)。随时能[暂停、取消、全部停掉](docs/guide.zh-CN.md#控制与安全)。现在还是开发预览版。

</details>

<details>
<summary><strong>同事会知道是 AI 么？</strong></summary>

你来定。默认不标，消息看起来就是你发的。想标明，就在「设置 > AI 和回复 > AI 替我发的消息」里打开，前面会加上「[AI 代发]」，也能按人、按聊天单独设。有人认真问是不是 AI 在回，它不会否认，留给你自己答。[哪些会标，哪些标不了](docs/oncall.zh-CN.md#替你发的消息要不要标明是-ai)

</details>

<details>
<summary><strong>要另外买 API key 么？</strong></summary>

不用。它用你已经登录的 Claude Code 或 Codex，用量算在你自己的账号上。

</details>

<details>
<summary><strong>电脑关了还能回么？</strong></summary>

不能。电脑休眠、断网或者登录过期时，值班会中断。要 24 小时值班，得有一台不休眠的电脑。

</details>

<details>
<summary><strong>不用飞书能用么？</strong></summary>

能。六个软件连上任意一个就行，在 App 里选聊天。

</details>

<details>
<summary><strong>能在终端里用么？</strong></summary>

```sh
shikigami oncall 接管小林
shikigami oncall 状态
shikigami oncall 我回来了
```

</details>

## 文档

- [使用指南](docs/guide.zh-CN.md)：怎么交接、[系统架构](docs/guide.zh-CN.md#系统架构)、[配 Rex 用](docs/guide.zh-CN.md#推荐配-rex-用)
- [24 小时值班](docs/oncall.zh-CN.md)：每个聊天软件怎么连，有哪些限制
- [配置](docs/configuration.zh-CN.md) · [运维](docs/operations.zh-CN.md)：权限、执行任务、出问题后怎么恢复
- [插件](docs/plugins.zh-CN.md) · [平台](docs/platforms.zh-CN.md)：加功能，或者接另一个聊天软件

## 一起用的项目

都能单独用。

- **[wechat-use](https://github.com/leeguooooo/wechat-use)**：在命令行里查微信记录、发消息。式神接微信要用它，上面的账号风险同样适用
- **[mail-use](https://github.com/leeguooooo/mail-use)**：在终端里查、读、发邮件，支持 Gmail、QQ、163 和其他 IMAP 邮箱
- **[chrome-use](https://github.com/leeguooooo/chrome-use)**：让 AI 在你已经登录的网站上干活
- **[iphone-use](https://github.com/leeguooooo/iphone-use)**：让会话操作真的 iPhone
- **[Open Cross Session](https://github.com/leeguooooo/open-cross-session)**：让 Claude Code 和 Codex 的会话互相发消息、互相叫醒。式神靠它叫醒你的会话

它和这些工具一起干活。我们做的：[ocs (Open Cross Session)](https://github.com/leeguooooo/open-cross-session)、[wechat-use](https://github.com/leeguooooo/wechat-use)、[mail-use](https://github.com/leeguooooo/mail-use)、[chrome-use](https://github.com/leeguooooo/chrome-use)、[memory-use](https://github.com/leeguooooo/memory-use)、[reminders-use](https://github.com/leeguooooo/reminders-use)、[stop-slop](https://github.com/leeguooooo/stop-slop-zh)。别人做的：[lark-cli](https://github.com/larksuite/cli)、[dws](https://github.com/DingTalk-Real-AI/dingtalk-workspace-cli)、[wacli](https://github.com/openclaw/wacli)、[Slack CLI](https://github.com/slackapi/slack-cli)、[Rex](https://www.superlogical.com/rex)、[Codex](https://github.com/openai/codex)、[Claude Code](https://github.com/anthropics/claude-code)、[OpenCode](https://github.com/anomalyco/opencode)、[Pi](https://github.com/earendil-works/pi)、[Antigravity CLI](https://github.com/google-antigravity/antigravity-cli)、[Ollama](https://github.com/ollama/ollama)、[LM Studio](https://lmstudio.ai)、[magpie](https://github.com/yetone/magpie)。App 里看得到哪些已经装在你的电脑上，还有内置的开源软件和许可：设置 > 关于和帮助 > 用到的技术。

## 参与

碰到问题或者想要什么功能，[提个 issue](https://github.com/leeguooooo/shikigami/issues/new/choose)。想改代码，先看[贡献指南](CONTRIBUTING.zh-CN.md)。贴日志前请去掉聊天内容、账号标识和密钥。

谢谢参与过的每个人：

<a href="https://github.com/leeguooooo/shikigami/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=leeguooooo/shikigami" alt="贡献者">
</a>

## 赞助

式神免费，功能对所有人都一样。要是它帮你省了时间，想请作者喝杯咖啡，可以扫码：

<p>
  <img src="docs/assets/sponsor/wechat.webp" height="300" alt="微信支付收款码">
  &nbsp;&nbsp;
  <img src="docs/assets/sponsor/alipay.webp" height="300" alt="支付宝收款码">
</p>

在国外可以用银行卡走 GitHub Sponsors：

<a href="https://github.com/sponsors/leeguooooo"><img src="https://img.shields.io/badge/GitHub%20Sponsors-EA4AAA?style=for-the-badge&logo=githubsponsors&logoColor=white" alt="GitHub Sponsors"></a>

## Star 趋势

觉得有用，欢迎点个 Star，更多人能看到它。

<a href="https://www.star-history.com/#leeguooooo/shikigami&Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=leeguooooo/shikigami&type=Date&theme=dark">
    <img src="https://api.star-history.com/svg?repos=leeguooooo/shikigami&type=Date" width="640" alt="Star 趋势图">
  </picture>
</a>

## 许可证

[MIT](LICENSE)。与同名的桌面宠物和 Steam 应用无关。
