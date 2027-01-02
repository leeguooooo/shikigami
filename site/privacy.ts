// The policy of privacy, which the apps and the App Store link to. It has to say what the code does: app/pair, app/keep, app/phone/island for what shows outside of the phone's app, app/phone/voice for the microphone, src/stats.ts and stats/ for the anonymous count.
const GH = "https://github.com/leeguooooo/shikigami";
type Policy = { title: string; description: string; home: string; date: string; lead: string; parts: [string, string[]][] };

export const privacyZh: Policy = {
  title: "隐私政策 · 式神", description: "式神的 iPhone、Android 和 Mac App 会碰到哪些数据、存在哪里、经过谁。", home: "回首页", date: "2027 年 1 月 1 日起生效",
  lead: "式神不用注册账号，你的消息和联系人不经过我们的服务器，开发者也看不到。App 里没有广告，也不跟踪你。式神只收一份匿名统计，用来知道有多少台电脑在用。你愿意才开始，不愿意也什么都能用，随时能关。这个网站也数访问，同样不知道是谁。",
  parts: [
    ["匿名统计", [
      "每台电脑每天最多报一次，由式神的命令发出，App 和命令合起来只算一台。手机 App 不报。",
      "报的内容只有这些：式神和 Mac App 的版本，系统和芯片，界面语言，连了哪几种聊天软件，值班开没开，哪一周装的，是不是本周和本月第一次；设置走到了哪一步（装好、连上聊天软件、开了值班）；前一天有没有发过消息，有没有写过草稿，出过哪类故障（登录过期、读不到、发不出、AI 用不了、更新失败）；用的是 Claude、Codex、两个都用，还是都没用。为了知道前一天的情况，电脑上会记下每一类最近一次是什么时候，不记是哪个聊天。",
      "不报的：编号、账号、名字、聊天内容、文件路径、电脑名、报错原文。国家由服务器从网络地址认出来，地址不存。为了防止有人刷数，地址会在服务器内存里留大约一分钟，用来限制次数。",
      "什么时候开始：你选了「愿意」，再过 24 小时才报第一次。App 走完第一次设置后会弹窗问一次，写明报哪几项。没有 App 的，安装脚本在你自己的终端里问一次。选了不愿意、关掉窗口、直接回车、30 秒没回答，都不会报。选了不愿意，以后更新也不再问。以后要是多报一项，会重新问已经同意的人，愿意的话再等 24 小时才报新的那项。没选之前只报原来那些，选不愿意就全部停掉。以前的版本在终端里显示过说明就开始报，没有 App 的这些电脑现在先停下，重新问过、你愿意才报。AI 会话不能替你选。设置进度、发送和草稿、故障种类、用哪个 AI 是 2026 年 12 月 31 日加的，照这个规矩来。",
      "看报什么：App 的「设置 &gt; 关于和帮助 &gt; 匿名统计」，或者运行 <code>shikigami stats show</code>，显示的就是下一次要发的原文，其中前一天的情况以发出那时为准。",
      "怎么关：同一处的开关，或者 <code>shikigami stats off</code>。关掉以后什么都不发，也不会告诉我们有人关了。电脑上只留下「已关掉」这一条，升级后照样是关的。",
      "怎么彻底禁止：设环境变量 <code>DO_NOT_TRACK=1</code> 或 <code>SHIKIGAMI_NO_STATS=1</code>，或者建一个空文件 <code>~/.config/shikigami/no-stats</code>。管理员可以给整台电脑禁止：macOS 和 Linux 建 <code>/etc/shikigami/no-stats</code>，Windows 建 <code>%ProgramData%\\Shikigami\\no-stats</code>。文件在，升级和重装都不会重新打开。",
      "服务器上存的只有每天的合计，比如「今天用某个版本的有几台」「某一周装的电脑这周还有几台在用」，会一直留着。不存单独的某一份，也不记访问日志。人很少的时候，一个合计可能只来自一两台电脑，但里面没有东西能说明是谁的。",
      "服务器用的是 Cloudflare。它的数据库自带最多 30 天的恢复点，这个关不掉，里面同样只有合计。",
      "代码是公开的：<a href=\"https://github.com/leeguooooo/shikigami/blob/main/stats\">服务器和字段名单</a>。",
    ]],
    ["手机 App", [
      "它显示你自己那台 Mac 上的内容：对话的名字和状态、会话发来的请示，还有某一天的安排：你的飞书日历、从消息里找到或你记下的日期、同事休假。Mac 日历里的安排不会传过来。除了日报、「等你回」的列表和你跟助手的对话，这些内容不存在手机上，断开就没有了。连了微信时，「等你回」里还有别人在你发的朋友圈下面的留言：谁写的、写了什么、是哪一条朋友圈。它们跟着这个列表一起加密存在手机上。",
      "你在手机上打开「人脉」时，手机按页向 Mac 要名单，点开谁才要谁的卡片：名字、你怎么称呼、提到时用的代词、职位、团队、上级、城市、办公室、是否和你同一间、负责什么、跟你的关系、怎么认识的（可能带群名）、你给这个人记的一句话、聊得多不多、有几个共同的群、写消息的语气，还有对方说过的习惯、所在时区和哪天发现已经离职。新版手机点开卡片时还会显示印象及日期、手机号、邮箱和生日。配对手机按需显示最长边 96 像素的头像缩略图，不保存到手机。公司、头像原图、录音和聊天原话不会传到手机。手机不保存这份卡片。人脉卡片也会显示按群名归类的共同群数量和亲属关系提示。不会因同群就确认亲属关系。",
      "手机打开「记忆」时，按页向配对的 Mac 获取日报事项的标题、进展摘要、状态和日期。打开详情或关系图时，还会获取相关人物、主题、项目和进展时间线。搜索、按人筛选和摘要问答都在 Mac 上完成。手机会记住你选的图或列表。手机不保存这份列表，这个入口也不传录音、聊天原文或私人笔记。在手机上修改人脉或记忆，改动会保存到配对的 Mac。清除、删除、合并或拆分前会请你确认。",
      "手机上只存连接 Mac 用的密钥、那台 Mac 的名字、你选的语言，还有最近看过的 14 份日报、「等你回」的列表和你跟助手最近的对话。密钥在 iPhone 上放在钥匙串里，在 Android 上用系统密钥库加密，不会同步到别的设备。日报、列表和对话是加密的，解除配对时删掉。",
      "Android 如果开着系统备份，可能会把 App 的文件一起备份到你的 Google 账号。里面的密钥、日报、列表和对话都是加密的，能解开它们的密钥只留在手机上。",
      "离开 App 以后，iPhone 的锁屏和灵动岛、Android 的通知会显示有几件事等你。锁屏和通知里只有件数，没有名字和内容；会话的名字只在按住灵动岛时显示。提醒过哪几件，手机上只记编号。App 没开着时，系统会隔一阵让它连一次你的 Mac 更新件数。这些由手机自己显示，不经过苹果或 Google 的推送服务器。",
      "相机只用来扫配对二维码，画面不保存，也不发出去。点「粘贴链接」时才读剪贴板。",
      "在 iPhone 上跟助手说话时才用麦克风。声音不录、不存，也不传到 Mac，传过去的只有识别出的文字。能在手机上识别的就在手机上识别；有的语言在有的 iPhone 上只能联网识别，这时会先问你，你同意了才把声音发给 Apple，由 Apple 按它的<a href=\"https://www.apple.com/legal/privacy/\">隐私政策</a>处理，设置里随时能关。读回答用的是系统的声音。",
      "「先看看演示」里全是编的数据，不连接任何东西。",
    ]],
    ["手机和 Mac 之间", [
      "两台设备之间端到端加密，能直连就直连。连不上时经过 Tailscale 的中继服务器：它看得到两边的网络地址和流量大小，看不到内容。Tailscale 怎么处理这些信息，见它的<a href=\"https://tailscale.com/privacy-policy\">隐私政策</a>。",
      "手机要在 Mac 或你自己的飞书里经你同意，才能连上。",
    ]],
    ["Mac 上的式神", [
      "消息、草稿和设置存在你自己的 Mac 上。读写消息用的是你自己的飞书、微信、钉钉、Slack、Telegram、WhatsApp 和邮箱账号，那些平台照它们自己的规定处理。",
      "拟回复、认日程这些事要用 AI：相关的消息会交给你自己安装并登录的 Codex 或 Claude Code，由 OpenAI 或 Anthropic 按你和它们的约定处理。这些功能要你先打开。给朋友圈留言写回复时，交给 AI 的是这条留言、你那条朋友圈的文字，和你最近发给对方的几句话，点了「帮我写」才会交。",
      "Mac App 会到 GitHub 检查更新。",
    ]],
    ["Slack", [
      "连接 Slack 用的是你在自己工作区里创建的应用，只给你自己用。它能读你的私聊、看成员名单，并以你的名义发消息。只有你选了接频道，它才能读你所在的频道。",
      "token 存在你自己的 Mac 上，只有你的用户账号能读。式神直接连接 Slack，中间没有我们的服务器。",
      "你接管的私聊，还有频道里 @ 你的话题串，会存在这台 Mac 上，拟回复时交给上面说的 Codex 或 Claude Code。没接管的私聊，只在你点「帮我写」时才这样交出去。式神不拿这些消息训练模型。",
      "运行 <code>shikigami slack disconnect</code> 会删掉 token 并请 Slack 作废。应用本身在 <a href=\"https://api.slack.com/apps\">Slack 的应用页面</a>删除。",
    ]],
    ["Telegram 和 WhatsApp", [
      "都用你自己的账号登录，凭据和消息只存在你自己的电脑上，只有你的用户账号能读，中间没有我们的服务器。",
      "Telegram：登录凭据在 <code>~/.config/shikigami/telegram.json</code>，拿到它就能读写你的整个账号。两步验证密码只交给 Telegram，不存。群里只向 Telegram 要提到你、回复你的消息和你自己发的消息。",
      "WhatsApp：式神是你账号下的一台已关联设备。登录凭据和这台设备收到的消息都在 <code>~/.shikigami/oncall/whatsapp/store</code>，没有接管的聊天也在里面，因为 WhatsApp 会发给每台关联的设备。",
      "你接管的聊天，还有你点了「帮我写」的聊天，拟回复时会交给上面说的 Codex 或 Claude Code。Telegram 的条款要求先得到相关的人同意。",
      "断开：在 App 的「设置 &gt; 连接」里断开，或者运行 <code>shikigami telegram disconnect</code>、<code>shikigami whatsapp disconnect</code>。Telegram 会删掉登录凭据并退出登录，WhatsApp 会取消关联，并删掉上面那个文件夹。连不上对方服务器时，电脑上的照样删，再到手机的设备列表里移除一次。值班自己的记录和草稿还在 <code>~/.shikigami</code>，删掉那个文件夹才没有。",
    ]],
    ["这个网站", [
      "网站自己数访问，不用别人的统计脚本，计数不用 cookie，也不在浏览器里存东西。第一次离开首页或场景页时发一条：页面和语言，手机还是电脑，从哪类地方来（比如 GitHub、搜索），看到哪一屏，按了哪些按钮，停留时长分四档。",
      "没有编号，网络地址和完整来源网址不存。收到后只加进当天的合计，这一条本身不留。",
      "浏览器开了「不跟踪」或 GPC 就不发。",
      "从这个网站取安装脚本（install.sh 或 install.ps1）时，我们只数当天取了几次，不存网络地址，脚本本身在 GitHub 上。式神版本旧了或连不上 GitHub 时，会向这个网站问新版的内容，这个不计数，也不带你的任何信息。",
      "你在网站上换语言时，浏览器会记住这个选择（一个 cookie），只用来下次打开同一种语言。",
    ]],
    ["删除数据", [
      "手机：在「设置」里点「断开配对」，密钥就删掉了。在 iPhone 上只删 App 不一定会清掉钥匙串，所以请先断开。在 Mac 的「设置 &gt; 设备和备份」里也可以移除这台手机。",
      "Mac：数据在 <code>~/.shikigami</code> 和 <code>~/.ocs</code>，Slack 和 Telegram 的登录凭据在 <code>~/.config/shikigami</code>。先断开聊天软件，再删掉这三个文件夹，就没有了。",
      "撤回同意：在 iOS「设置」里可以关掉相机、麦克风、语音识别和本地网络权限，在 Android 的应用设置里可以关掉相机和通知权限。",
    ]],
    ["其他", [
      "如果你在 iOS 里打开了「与 App 开发者共享」，苹果会把崩溃报告给开发者，里面没有你的消息。Android App 不发崩溃报告。用 TestFlight 装的，苹果还会把使用次数、崩溃和你主动发的反馈给开发者。反馈里有你写的话、截图和设备型号，填了邮箱也会带上。截图里可能有聊天内容，发之前看一眼。",
      "式神是工作用的工具，不面向儿童。政策有改动会更新这一页，历史版本在 GitHub 上看得到。",
      `有问题请到 <a href="${GH}/issues">GitHub</a> 上提。那里是公开的，别贴聊天内容。`,
    ]],
  ],
};

export const privacyEn: Policy = {
  title: "Privacy policy · Shikigami", description: "What the Shikigami apps for iPhone, Android and Mac handle, where it is kept, and whom it passes through.", home: "Home", date: "In effect since January 1, 2027",
  lead: "Shikigami needs no account. Your messages and contacts do not pass through a server of ours, and its developer cannot see them. The apps have no ads and do not track you. All that Shikigami collects is an anonymous count, to know how many computers use it. It starts only after you said yes, everything works without it, and you can turn it off at any time. This website counts visits too, without knowing whose.",
  parts: [
    ["The anonymous count", [
      "Each computer reports once a day at most. Shikigami's command sends it, and the app and the command count as one computer. The phone app reports nothing.",
      "This is all it says: the versions of Shikigami and the Mac app, system and chip, language, which kinds of chat app are connected, whether on-call is on, the week it was installed in, and whether this is the first time this week and this month. Also how far the setup got (installed, a chat app connected, on-call switched on), whether anything was sent and whether anything was drafted in the last day, which kinds of fault there were in it (signed out, could not read, could not send, the AI did not work, an update failed), and whether it uses Claude, Codex, both or neither. For the last day, your computer notes when each of these last happened, not in which chat.",
      "It does not say: any id, account, name, anything from your chats, file paths, the computer's name, or what an error said. The server tells the country from the network address and does not store the address. To keep anybody from inflating the numbers, the address stays in the server's memory for about a minute, to limit how often it may report.",
      "When it starts: 24 hours after you said that you are fine with it. The app asks once, in a window that lists every item, when its first setup is done. Without the app, the installer asks once in your own terminal. If you decline, close the window, just press Return or do not answer within 30 seconds, nothing is sent. After a no, you are not asked again, also not after an update. If a later version is to report anything more, whoever agreed before is asked again, and the new item is sent from 24 hours after the yes. Until you choose, the report stays as it was, and a no ends all of it. Earlier versions began once a terminal had shown the explanation. Computers without the app where that happened stop now, and report again only after you are asked and say that you are fine with it. An AI session cannot agree for you. How far the setup got, sending and drafts, kinds of fault and which AI were added on December 31, 2026, in this way.",
      "See what is sent: Settings &gt; About and help &gt; Anonymous count in the app, or <code>shikigami stats show</code>. It is the very text that goes out next, with what happened in the last day as of the moment it is sent.",
      "Turn it off: the switch in the same place, or <code>shikigami stats off</code>. After that nothing is sent, not even that somebody turned it off. All that stays on the computer is that it is off, and updates keep it so.",
      "Block it for good: set <code>DO_NOT_TRACK=1</code> or <code>SHIKIGAMI_NO_STATS=1</code> in the environment, or make an empty file <code>~/.config/shikigami/no-stats</code>. An administrator can block it for a whole computer with <code>/etc/shikigami/no-stats</code> on macOS and Linux, or <code>%ProgramData%\\Shikigami\\no-stats</code> on Windows. While the file is there, neither an update nor a new installation turns it on again.",
      "The server stores only sums for each day, such as how many computers use a version, or how many of those installed in one week are still in use. They are kept without a time limit. No single report is stored, and there is no log of requests. While few people use Shikigami, a sum may come from one or two computers, but nothing in it says whose.",
      "The server runs on Cloudflare. Its database keeps restore points for up to 30 days, which cannot be turned off. They too hold only the sums.",
      "The code is public: <a href=\"https://github.com/leeguooooo/shikigami/blob/main/stats\">the server and the list of what may be sent</a>.",
    ]],
    ["The phone app", [
      "It shows what is on your own Mac: the names and states of chats, requests from your sessions, and what a day holds: your Lark calendar, dates found in messages or noted by you, and colleagues on leave. Your Mac calendars are not sent to it. Except for the daily reports, the list of who waits and what you said to the assistant, none of that is stored on the phone, and it is gone once you disconnect.",
      "When you open the people you know, the phone asks your Mac for a page of the list, and for a card only when you press it: name, nicknames, pronoun, title, team, manager, city, office, whether it is yours too, duties, your relation, how you met (which may name a group), the line you noted about them, how much you talk, how many groups you share, the tone you write in, how they want to be written to, their time zone, and the day they were found to have left the company. On a current phone, opening a card also shows impressions with dates, phone numbers, email addresses and birthdays. The paired phone displays thumbnails up to 96 pixels across on request without saving them to disk. Company details, original photos, recordings and original messages stay on the Mac. The phone does not save the card. Contact cards can show counts by shared group type and possible family ties. Group membership alone never confirms a family tie.",
      "When you open Memory, the phone requests a page of daily report topics, progress summaries, statuses and dates from the paired Mac. Details and maps also show related people, topics, projects and a timeline of progress. The Mac handles searches, filters by person and answers from report summaries. Your phone remembers whether you prefer the map or the list. The phone does not save this list. Recordings, original messages and private notes are not part of this view. Edits to People and Memory are saved on the paired Mac. Clearing, deleting, merging and splitting require confirmation.",
      "The phone keeps only the key that connects it to your Mac, the name of that Mac, the language you chose, the 14 daily reports you looked at last, the last list of who waits for your answer, and your last conversation with the assistant. The key is in the keychain on an iPhone and encrypted with the system's keystore on Android, and is not synced to other devices. The reports, the list and the conversation are encrypted, and deleted when you unpair.",
      "If backup is on in Android, it may copy the app's files to your Google account. The key, the reports, the list and the conversation are encrypted in it, and what decrypts them stays on the phone.",
      "After you leave the app, the lock screen and the Dynamic Island of an iPhone, or a notification on Android, show how many things wait for you. The lock screen and the notification have the number only, no names and nothing of what it is about; names of sessions show only while you hold the Dynamic Island. To know what it told you of already, the phone keeps ids and nothing else. While the app is closed, the system lets it connect to your Mac now and then to bring the number up to date. The phone itself shows all this, without the push servers of Apple or Google.",
      "The camera is used only to scan the pairing code. Its picture is neither saved nor sent. The clipboard is read only when you tap “Paste link”.",
      "The microphone is used only while you talk with the assistant on an iPhone. The sound is neither recorded nor kept nor sent to the Mac, which gets only the text. It is understood on the phone where the phone can do that. For some languages some iPhones need Apple's servers: then you are asked first, and only if you agree does the sound go to Apple, which handles it under its <a href=\"https://www.apple.com/legal/privacy/\">privacy policy</a>. You can turn that off in the settings at any time. Answers are read with a voice of the system.",
      "Everything in “Try it with made-up data” is invented, and it connects to nothing.",
    ]],
    ["Between the phone and the Mac", [
      "The connection is encrypted from one device to the other, and direct where the networks allow it. Otherwise it goes through relay servers of Tailscale, which see the network addresses of both sides and how much is sent, but not what. See <a href=\"https://tailscale.com/privacy-policy\">Tailscale's privacy policy</a>.",
      "A phone is connected only after you agree, on the Mac or in your own Lark.",
    ]],
    ["Shikigami on the Mac", [
      "Messages, drafts and settings are kept on your own Mac. Messages are read and sent with your own Lark, WeChat, DingTalk, Slack, Telegram, WhatsApp and mail accounts, which those services handle under their own terms.",
      "Drafting replies and finding dates use AI: the messages concerned go to the Codex or Claude Code that you installed and signed in to, and OpenAI or Anthropic handle them under your agreement with them. You turn these features on yourself. For an answer to a comment in WeChat Moments, the AI gets the comment, the text of your post and a few lines you lately wrote to that person, and only once you press Draft a reply.",
      "The Mac app looks for updates on GitHub.",
    ]],
    ["Slack", [
      "Slack is connected with an app that you create in your own workspace, for yourself alone. It can read your direct chats, see the list of members, and write messages as you. It can read the channels you are in only if you choose to have channels answered.",
      "The tokens are kept on your own Mac, where only your user account can read them. Shikigami talks to Slack directly, with no server of ours in between.",
      "Direct chats that you hand over, and threads in channels that mention you, are kept on this Mac and go to the Codex or Claude Code named above when a reply is drafted. A direct chat that you did not hand over goes there only when you press Draft a reply. Shikigami trains no model with them.",
      "<code>shikigami slack disconnect</code> deletes the tokens and asks Slack to end them. The app itself is deleted on <a href=\"https://api.slack.com/apps\">Slack's page for apps</a>.",
    ]],
    ["Telegram and WhatsApp", [
      "Both are signed in with your own account. The sign-in and the messages are kept only on your own computer, where only your user account can read them, with no server of ours in between.",
      "Telegram: the sign-in is in <code>~/.config/shikigami/telegram.json</code>. Whoever has that file can read and write your whole account. The password for two-step verification goes to Telegram only and is not kept. In groups, Shikigami asks Telegram only for messages that mention you or answer you, and for your own.",
      "WhatsApp: Shikigami is one of your linked devices. The sign-in and the messages that this device receives are in <code>~/.shikigami/oncall/whatsapp/store</code>. That includes chats you did not hand over, because WhatsApp sends them to every linked device.",
      "Chats that you hand over, and those in which you press Draft a reply, go to the Codex or Claude Code named above when a reply is drafted. Telegram's terms ask for the consent of the people concerned.",
      "Disconnecting: under Settings &gt; Connections in the app, or with <code>shikigami telegram disconnect</code> and <code>shikigami whatsapp disconnect</code>. For Telegram this deletes the sign-in and signs out. For WhatsApp it unlinks the device and deletes the folder named above. If their servers cannot be reached, what is on the computer is deleted all the same, and you remove the device once more on your phone. On-call's own records and drafts stay in <code>~/.shikigami</code> until you delete that folder.",
    ]],
    ["This website", [
      "The website counts visits itself, without anybody else's script and without cookies, and stores nothing in your browser for it. When you first leave the home page or a guide it sends one line: page and language, phone or computer, the kind of place you came from (such as GitHub or a search), how far down you got, which buttons you pressed, and one of four lengths of time.",
      "There is no number for you, and neither your network address nor the full address you came from is stored. The line is added to the sums of that day and not kept.",
      "With Do Not Track or Global Privacy Control on, nothing is sent.",
      "When an installer (install.sh or install.ps1) is fetched from this website, we only count how many times that happened on the day and store no network address. The script itself comes from GitHub. Shikigami asks this website what is new when it is behind or cannot reach GitHub. That is not counted, and it says nothing about you.",
      "When you change the language of the website, your browser remembers it in a cookie. It only opens the same language next time.",
    ]],
    ["Deleting data", [
      "Phone: “Unpair” in Settings deletes the key. On an iPhone, deleting only the app may leave it in the keychain, so unpair first. You can also remove the phone on the Mac, in Settings &gt; Devices and backup.",
      "Mac: the data is in <code>~/.shikigami</code> and <code>~/.ocs</code>, and the sign-ins for Slack and Telegram are in <code>~/.config/shikigami</code>. Disconnect the chat apps first, then delete these three folders, and it is gone.",
      "To withdraw a permission, turn off the camera, the microphone, speech recognition or the local network for Shikigami in iOS Settings, or the camera and notifications in the app's settings on Android.",
    ]],
    ["Other", [
      "If you turned on “Share With App Developers” in iOS, Apple passes crash reports to the developer. They do not contain your messages. The Android app sends no crash reports. If you installed the app with TestFlight, Apple also gives the developer the number of sessions, crashes and the feedback you choose to send: your words, the screenshot, the device, and your email address if you enter it. A screenshot may show your chats, so look at it first.",
      "Shikigami is a tool for work and is not meant for children. Changes to this policy appear on this page, and earlier versions can be seen on GitHub.",
      `Questions: <a href="${GH}/issues">GitHub</a>. It is public, so please do not post what is in your chats.`,
    ]],
  ],
};

export const privacyJa: Policy = {
  title: "プライバシーポリシー · 式神", description: "式神の iPhone・Android・Mac アプリが扱うデータ、保存場所、経由するもの。", home: "ホーム", date: "2027 年 1 月 1 日から有効",
  lead: "式神にアカウント登録は要りません。メッセージや連絡先が当方のサーバーを通ることはなく、開発者にも見えません。アプリに広告はなく、あなたを追跡しません。集めるのは、何台で使われているかを知るための匿名の集計だけです。同意したあとにだけ始まります。断ってもすべて使え、いつでもオフにできます。このサイトも訪問を数えますが、誰の訪問かは分かりません。",
  parts: [
    ["匿名の集計", [
      "1 台につき 1 日 1 回まで、式神のコマンドが送ります。アプリとコマンドは合わせて 1 台と数えます。スマホのアプリは何も送りません。",
      "送るのは次の内容だけです：式神と Mac アプリのバージョン、OS とチップ、表示言語、接続しているチャットアプリの種類、当番がオンかどうか、インストールした週、今週と今月で最初かどうか。ほかに、設定がどこまで進んだか（インストール、チャットアプリの接続、当番オン）、直近 1 日に送信したかどうか、下書きを作ったかどうか、起きた不具合の種類（ログイン切れ、読めない、送れない、AI が使えない、更新の失敗）、Claude と Codex のどちらを使っているか、両方か、どちらも使っていないか。直近 1 日の状況を知るため、それぞれが最後に起きた時刻をパソコンに記録します。どのチャットかは記録しません。",
      "送らないもの：番号、アカウント、名前、チャットの内容、ファイルの場所、パソコンの名前、エラーの文面。国はサーバーがネットワークアドレスから判断し、アドレスは保存しません。数の水増しを防ぐため、回数の制限用にアドレスがサーバーのメモリに約 1 分だけ残ります。",
      "始まる時期：「かまいません」を選んでから 24 時間後に、初めて送ります。アプリでは最初の設定が終わると、送る項目を並べたウインドウで一度だけ確認します。アプリがない場合は、インストーラーが自分のターミナルで一度だけ確認します。断る、ウインドウを閉じる、Enter だけを押す、30 秒答えない、のどの場合も何も送りません。断ると、更新後も確認しません。今後送る項目が増えるときは、すでに同意した人にもう一度確認し、新しい項目を送るのは同意から 24 時間後です。選ぶまではこれまでの項目だけを送り、断るとすべて止まります。以前のバージョンは、ターミナルに説明を表示しただけで送り始めていました。アプリのないそのようなパソコンではいったん止め、あらためて確認し、同意した場合にだけ送ります。AI のセッションが代わりに同意することはできません。設定の進み具合、送信と下書き、不具合の種類、使っている AI は 2026 年 12 月 31 日にこの手順で加えました。",
      "送る内容の確認：アプリの「設定 &gt; 情報とヘルプ &gt; 匿名の集計」、または <code>shikigami stats show</code>。次に送る文面がそのまま表示されます。直近 1 日の状況は、送る時点のものになります。",
      "オフにする：同じ場所のスイッチ、または <code>shikigami stats off</code>。オフにすると何も送りません。オフにしたこと自体も送りません。パソコンには「オフ」という記録だけが残り、更新してもオフのままです。",
      "完全に禁止する：環境変数 <code>DO_NOT_TRACK=1</code> か <code>SHIKIGAMI_NO_STATS=1</code> を設定するか、空のファイル <code>~/.config/shikigami/no-stats</code> を作ります。管理者はパソコン全体で禁止できます。macOS と Linux は <code>/etc/shikigami/no-stats</code>、Windows は <code>%ProgramData%\\Shikigami\\no-stats</code> です。ファイルがある間は、更新や再インストールをしても有効になりません。",
      "サーバーに保存するのは 1 日ごとの合計だけです。たとえば、あるバージョンを使っている台数や、ある週にインストールしたうち今も使われている台数です。期限なしで残します。1 件ごとの記録やアクセスログは残しません。利用者が少ないうちは、合計が 1、2 台だけのこともありますが、誰のものかを示す情報は含みません。",
      "サーバーは Cloudflare で動いています。データベースには最長 30 日の復元ポイントがあり、これは無効にできません。中身は同じく合計だけです。",
      "コードは公開しています：<a href=\"https://github.com/leeguooooo/shikigami/blob/main/stats\">サーバーと送信項目の一覧</a>。",
    ]],
    ["スマホのアプリ", [
      "自分の Mac にある内容を表示します。会話の名前と状態、セッションからの依頼、そしてその日の予定（Lark のカレンダー、メッセージから見つけた日付や自分で記録した日付、同僚の休暇）です。Mac のカレンダーの予定は送りません。日報、「返信待ち」の一覧、アシスタントとの会話を除いてスマホには保存せず、接続が切れると消えます。",
      "「人脈」を開くと、スマホは一覧を 1 ページずつ Mac に求め、カードは押したときにその人の分だけ求めます。名前、呼び名、代名詞、役職、チーム、上司、都市、オフィス、あなたと同じオフィスか、担当、あなたとの関係、知り合ったきっかけ（グループ名を含むことがあります）、あなたが書いたひとこと、やり取りの多さ、共通のグループの数、書くときの口調、本人が伝えた連絡の希望、タイムゾーン、退職が分かった日です。新しいアプリでカードを開くと印象とその日付、電話番号、メールアドレス、誕生日も表示されます。ペアリングしたスマホには必要なときだけ最大 96 ピクセルのサムネイルを表示し、保存しません。会社、元の写真、録音、チャットの原文は Mac に残ります。スマホにはカードを保存しません。共通グループの種類ごとの件数や親族関係の候補も表示します。同じグループにいるだけでは親族と判断しません。",
      "メモリを開くと、ペアリングした Mac から日報の件名、経過の要約、状態、日付をページごとに取得します。詳細やマップには関係する人物、話題、プロジェクト、経過の履歴も表示します。検索、人物による絞り込み、日報の要約に基づく回答は Mac で処理します。マップと一覧のどちらを選んだかはスマホに保存します。この一覧はスマホに保存しません。録音、会話の原文、個人のメモは取得しません。人脈や記憶の編集はペアリングした Mac に保存します。消去、削除、統合、分割の前に確認します。",
      "スマホに残るのは、Mac につなぐための鍵、その Mac の名前、選んだ言語、最近見た日報 14 件、最後に見た「返信待ち」の一覧、アシスタントとの最近の会話だけです。鍵は iPhone ではキーチェーンに置き、Android ではシステムのキーストアで暗号化し、ほかのデバイスには同期しません。日報、一覧、会話は暗号化し、ペアリングを解除すると削除します。",
      "Android でバックアップをオンにしていると、アプリのファイルが自分の Google アカウントにコピーされることがあります。鍵、日報、一覧、会話は暗号化されたままで、復号に使う鍵はスマホから出ません。",
      "アプリを離れると、iPhone ではロック画面と Dynamic Island に、Android では通知に、返事を待っている件数が出ます。ロック画面と通知に出るのは件数だけで、名前や内容は出ません。セッションの名前が出るのは、Dynamic Island を長押ししたときだけです。どれを知らせたかは、番号だけをスマホに残します。アプリを閉じている間も、システムがときどき Mac に接続させて件数を更新します。表示はスマホ自身が行い、Apple や Google のプッシュサーバーは通りません。",
      "カメラはペアリングのコードを読み取るときだけ使います。映像は保存も送信もしません。クリップボードは「リンクを貼り付け」を押したときだけ読みます。",
      "マイクは、iPhone でアシスタントと話している間だけ使います。音声は録音も保存もせず、Mac にも送りません。送るのは認識した文字だけです。iPhone だけで認識できる場合は端末内で処理します。言語と機種によっては Apple のサーバーが必要で、その場合は先に確認し、同意したときだけ音声を Apple に送ります。Apple での扱いは同社の<a href=\"https://www.apple.com/legal/privacy/\">プライバシーポリシー</a>に従います。設定でいつでもオフにできます。返事の読み上げにはシステムの音声を使います。",
      "デモに出てくるのは架空のデータで、どこにも接続しません。",
    ]],
    ["スマホと Mac の間", [
      "2 台の間は端から端まで暗号化し、できるときは直接つなぎます。できないときは Tailscale の中継サーバーを通ります。中継サーバーに見えるのは双方のネットワークアドレスと通信量で、内容は見えません。<a href=\"https://tailscale.com/privacy-policy\">Tailscale のプライバシーポリシー</a>をご覧ください。",
      "スマホは、Mac か自分の Lark で許可したときだけつながります。",
    ]],
    ["Mac の式神", [
      "メッセージ、下書き、設定は自分の Mac に保存します。メッセージの読み書きには自分の Lark、WeChat、DingTalk、Slack、Telegram、WhatsApp、メールのアカウントを使い、各サービスはそれぞれの規約に従って扱います。",
      "返信の下書きや予定の読み取りには AI を使います。関係するメッセージは、自分でインストールしてログインした Codex または Claude Code に渡り、OpenAI または Anthropic があなたとの契約に従って扱います。これらの機能は自分でオンにするものです。WeChat モーメンツのコメントへの返信では、そのコメント、自分の投稿の文章、最近その人に送った数行が AI に渡ります。「下書きを頼む」を押したときだけです。",
      "Mac アプリは GitHub で更新を確認します。",
    ]],
    ["Slack", [
      "Slack には、自分のワークスペースに自分専用で作ったアプリで接続します。ダイレクトメッセージを読み、メンバーの一覧を見て、あなたの名前で送信できます。参加中のチャンネルを読めるのは、チャンネルの対応を選んだときだけです。",
      "トークンは自分の Mac に保存し、自分のユーザーだけが読めます。式神は Slack に直接つながり、間に当方のサーバーはありません。",
      "任せたダイレクトメッセージと、チャンネルであなた宛てのスレッドはこの Mac に保存し、返信の下書きのときに上記の Codex または Claude Code に渡します。任せていないダイレクトメッセージは、「下書きを頼む」を押したときだけ渡します。式神がこれらでモデルを学習させることはありません。",
      "<code>shikigami slack disconnect</code> でトークンを削除し、Slack に無効化を依頼します。アプリ自体は <a href=\"https://api.slack.com/apps\">Slack のアプリのページ</a>で削除します。",
    ]],
    ["Telegram と WhatsApp", [
      "どちらも自分のアカウントでログインします。ログイン情報とメッセージは自分のコンピューターだけに保存し、自分のユーザーだけが読めます。間に当方のサーバーはありません。",
      "Telegram：ログイン情報は <code>~/.config/shikigami/telegram.json</code> にあります。このファイルがあればアカウント全体を読み書きできます。2 段階認証のパスワードは Telegram にだけ渡し、保存しません。グループでは、あなた宛てのメッセージ、あなたへの返信、あなた自身のメッセージだけを Telegram に求めます。",
      "WhatsApp：式神はリンク済みデバイスの 1 台になります。ログイン情報と、このデバイスが受け取ったメッセージは <code>~/.shikigami/oncall/whatsapp/store</code> にあります。WhatsApp はリンク済みのすべてのデバイスに送るため、任せていないチャットも含みます。",
      "任せたチャットと、「下書きを頼む」を押したチャットは、返信の下書きのときに上記の Codex または Claude Code に渡します。Telegram の規約は、関係する人の同意を求めています。",
      "接続の解除：アプリの「設定 &gt; 接続」か、<code>shikigami telegram disconnect</code>、<code>shikigami whatsapp disconnect</code> で行います。Telegram はログイン情報を削除してログアウトします。WhatsApp はリンクを解除し、上記のフォルダを削除します。相手のサーバーにつながらないときもコンピューター側は削除するので、スマホのデバイス一覧からも外してください。当番自身の記録と下書きは <code>~/.shikigami</code> に残り、このフォルダを削除すると消えます。",
    ]],
    ["このサイト", [
      "このサイトは訪問を自分で数えます。他社の計測スクリプトや Cookie は使わず、そのためにブラウザへ何かを保存することもありません。トップページやガイドを最初に離れるときに 1 件だけ送ります。内容は、ページと言語、スマホかパソコンか、どんな所から来たか（GitHub や検索など）、どこまで見たか、押したボタン、4 段階の滞在時間です。",
      "訪問者の番号はなく、ネットワークアドレスと参照元の完全な URL は保存しません。受け取ったらその日の合計に足すだけで、1 件ごとの記録は残しません。",
      "Do Not Track か Global Privacy Control がオンなら送りません。",
      "このサイトからインストール用スクリプト（install.sh または install.ps1）を取得したときは、その日の回数だけを数え、ネットワークアドレスは保存しません。スクリプト本体は GitHub にあります。式神は、版が古いときや GitHub に接続できないとき、新しい版の内容をこのサイトに問い合わせます。これは数えず、あなたの情報も送りません。",
      "サイトの言語を切り替えると、その選択をブラウザの Cookie に残します。次に同じ言語で開くためだけに使います。",
    ]],
    ["データの削除", [
      "スマホ：「設定」でペアリングを解除すると鍵を削除します。iPhone ではアプリを消すだけだとキーチェーンに残ることがあるので、先に解除してください。Mac の「設定 &gt; デバイスとバックアップ」からこのスマホを外すこともできます。",
      "Mac：データは <code>~/.shikigami</code> と <code>~/.ocs</code> に、Slack と Telegram のログイン情報は <code>~/.config/shikigami</code> にあります。先にチャットアプリの接続を解除し、この 3 つのフォルダを削除すれば残りません。",
      "許可の取り消し：iOS の「設定」でカメラ、マイク、音声認識、ローカルネットワークを、Android のアプリ設定でカメラと通知をオフにできます。",
    ]],
    ["その他", [
      "iOS で「App デベロッパと共有」をオンにしていると、Apple がクラッシュレポートを開発者に渡します。メッセージは含みません。Android アプリはクラッシュレポートを送りません。TestFlight で入れた場合は、使用回数、クラッシュ、自分で送ったフィードバックも Apple から開発者に渡ります。フィードバックには、書いた文章、スクリーンショット、機種と、入力した場合はメールアドレスが含まれます。スクリーンショットにチャットが写っていないか、送る前に確かめてください。",
      "式神は仕事のための道具で、子ども向けではありません。方針を変えるときはこのページを更新します。以前の版は GitHub で見られます。",
      `お問い合わせは <a href="${GH}/issues">GitHub</a> へ。公開の場所なので、チャットの内容は書かないでください。`,
    ]],
  ],
};

export const privacyEs: Policy = {
  title: "Política de privacidad · Shikigami", description: "Qué datos manejan las apps de Shikigami para iPhone, Android y Mac, dónde se guardan y por dónde pasan.", home: "Inicio", date: "En vigor desde el 1 de enero de 2027",
  lead: "Shikigami no necesita ninguna cuenta. Tus mensajes y contactos no pasan por ningún servidor nuestro, y su desarrollador no puede verlos. Las apps no tienen anuncios y no te rastrean. Solo recogemos un recuento anónimo, para saber en cuántos ordenadores se usa. Empieza solo si aceptas, todo funciona igual si prefieres que no, y puedes desactivarlo cuando quieras. Esta web también cuenta visitas, sin saber de quién.",
  parts: [
    ["El recuento anónimo", [
      "Cada ordenador informa como mucho una vez al día. Lo envía el comando de Shikigami, y la app y el comando cuentan como un solo ordenador. La app del teléfono no envía nada.",
      "Solo dice esto: las versiones de Shikigami y de la app para Mac, el sistema y el chip, el idioma, qué tipos de app de chat están conectados, si la guardia está activa, la semana en que se instaló y si es la primera vez en esta semana y en este mes. También hasta dónde llegó la configuración (instalado, una app de chat conectada, guardia activada), si en el último día se envió algo y si se escribió algún borrador, qué tipos de fallo hubo en él (sesión caducada, no se pudo leer, no se pudo enviar, la IA no funcionó, falló una actualización) y si usa Claude, Codex, ambos o ninguno. Para lo del último día, tu ordenador anota cuándo ocurrió cada cosa por última vez, no en qué chat.",
      "No dice: identificadores, cuentas, nombres, nada de tus chats, rutas de archivos, el nombre del ordenador ni el texto de los errores. El servidor deduce el país de la dirección de red y no guarda la dirección. Para que nadie infle las cifras, la dirección queda alrededor de un minuto en la memoria del servidor, solo para limitar la frecuencia.",
      "Cuándo empieza: 24 horas después de que elijas «Me parece bien». La app pregunta una vez, en una ventana que enumera cada dato, al terminar la primera configuración. Sin la app, el instalador pregunta una vez en tu propia terminal. Si prefieres que no, cierras la ventana, pulsas solo Intro o no respondes en 30 segundos, no se envía nada. Tras un no, no se te vuelve a preguntar, tampoco después de actualizar. Si una versión posterior va a enviar algo más, se pregunta otra vez a quien ya aceptó, y el dato nuevo se envía a partir de 24 horas después del sí. Hasta que elijas se envía lo mismo que antes, y un no lo detiene todo. Las versiones anteriores empezaban en cuanto una terminal mostraba la explicación. En esos ordenadores sin la app el envío se detiene ahora, y solo vuelve si se te pregunta y te parece bien. Una sesión de IA no puede aceptar por ti. Hasta dónde llegó la configuración, los envíos y borradores, los tipos de fallo y la IA que se usa se añadieron así el 31 de diciembre de 2026.",
      "Ver qué se envía: Ajustes &gt; Información y ayuda &gt; Recuento anónimo en la app, o <code>shikigami stats show</code>. Es el texto exacto del próximo envío, con lo del último día tal como esté en ese momento.",
      "Desactivarlo: el interruptor del mismo sitio, o <code>shikigami stats off</code>. Después no se envía nada, ni siquiera que alguien lo desactivó. En el ordenador solo queda anotado que está desactivado, y las actualizaciones lo respetan.",
      "Bloquearlo del todo: define <code>DO_NOT_TRACK=1</code> o <code>SHIKIGAMI_NO_STATS=1</code> en el entorno, o crea un archivo vacío <code>~/.config/shikigami/no-stats</code>. Un administrador puede bloquearlo para todo el ordenador con <code>/etc/shikigami/no-stats</code> en macOS y Linux, o <code>%ProgramData%\\Shikigami\\no-stats</code> en Windows. Mientras el archivo exista, ni una actualización ni una reinstalación lo activan de nuevo.",
      "El servidor guarda solo sumas por día, como cuántos ordenadores usan una versión o cuántos de los instalados en una semana siguen en uso. Se conservan sin límite de tiempo. No se guarda ningún informe suelto ni hay registro de peticiones. Mientras haya pocos usuarios, una suma puede venir de uno o dos ordenadores, pero nada en ella dice de quién.",
      "El servidor funciona en Cloudflare. Su base de datos conserva puntos de restauración de hasta 30 días, que no se pueden desactivar. También contienen solo las sumas.",
      "El código es público: <a href=\"https://github.com/leeguooooo/shikigami/blob/main/stats\">el servidor y la lista de lo que se puede enviar</a>.",
    ]],
    ["La app del teléfono", [
      "Muestra lo que hay en tu propio Mac: los nombres y estados de los chats, las peticiones de tus sesiones y lo que hay en un día: tu calendario de Lark, las fechas encontradas en mensajes o anotadas por ti y las vacaciones de tus compañeros. Los calendarios del Mac no se envían. Salvo los informes diarios, la lista de quién espera y lo que hablaste con el asistente, nada de eso se guarda en el teléfono, y desaparece al desconectar.",
      "Cuando abres Conocidos, el teléfono pide a tu Mac una página de la lista, y una ficha solo cuando la pulsas: nombre, apodos, pronombre, cargo, equipo, responsable, ciudad, oficina, si es también la tuya, de qué se encarga, vuestra relación, cómo os conocisteis (puede incluir el nombre de un grupo), la línea que anotaste, cuánto habláis, cuántos grupos compartís, el tono con que escribes, cómo prefiere que le escriban, su zona horaria y el día en que se supo que dejó la empresa. Al abrir una ficha en la nueva versión verás también impresiones con fecha, teléfonos, correos y cumpleaños. El móvil enlazado muestra miniaturas de hasta 96 píxeles cuando hacen falta y no las guarda. La empresa, las fotos originales, las grabaciones y los mensajes originales se quedan en el Mac. El móvil no guarda la ficha. Las fichas muestran cantidades por tipo de grupo y posibles vínculos familiares. Compartir un grupo no confirma parentesco.",
      "Cuando abres Memoria, el teléfono solicita por páginas el título, el resumen del avance, el estado y la fecha de los asuntos de los informes diarios. Los detalles y el mapa también muestran personas, temas y proyectos relacionados, así como la cronología de los avances. El Mac enlazado busca, filtra por persona y responde a partir de los resúmenes. El teléfono recuerda si prefieres el mapa o la lista. Esta vista no se guarda en el teléfono ni incluye grabaciones, mensajes originales o notas privadas. Los cambios en contactos y recuerdos se guardan en el Mac enlazado. Se pide confirmación antes de borrar, combinar o separar.",
      "El teléfono guarda solo la clave que lo conecta con tu Mac, el nombre de ese Mac, el idioma elegido, los 14 últimos informes diarios que viste, la última lista de quién espera tu respuesta y tu última conversación con el asistente. En un iPhone la clave está en el llavero; en Android va cifrada con el almacén de claves del sistema. No se sincroniza con otros dispositivos. Los informes, la lista y la conversación están cifrados y se borran al desvincular.",
      "Si tienes activada la copia de seguridad de Android, puede copiar los archivos de la app a tu cuenta de Google. La clave, los informes, la lista y la conversación van cifrados, y lo que los descifra no sale del teléfono.",
      "Al salir de la app, la pantalla de bloqueo y la Dynamic Island del iPhone, o una notificación en Android, muestran cuántos asuntos te esperan. En la pantalla de bloqueo y en la notificación solo está el número, sin nombres ni contenido; los nombres de las sesiones solo se ven al mantener pulsada la Dynamic Island. Para saber de qué te avisó ya, el teléfono guarda solo identificadores. Con la app cerrada, el sistema la deja conectarse a tu Mac de vez en cuando para actualizar el número. Todo esto lo muestra el propio teléfono, sin pasar por los servidores push de Apple ni de Google.",
      "La cámara se usa solo para escanear el código de vinculación. La imagen no se guarda ni se envía. El portapapeles se lee solo cuando tocas el botón de pegar el enlace.",
      "El micrófono se usa solo mientras hablas con el asistente en un iPhone. El sonido no se graba, no se guarda ni se envía al Mac, que recibe solo el texto. Se reconoce en el teléfono cuando este puede hacerlo. En algunos iPhone y para algunos idiomas hacen falta los servidores de Apple: entonces se te pregunta antes, y solo si aceptas el sonido va a Apple, que lo trata según su <a href=\"https://www.apple.com/legal/privacy/\">política de privacidad</a>. Puedes desactivarlo en los ajustes cuando quieras. Las respuestas se leen con una voz del sistema.",
      "En la demostración todos los datos son inventados, y no se conecta a nada.",
    ]],
    ["Entre el teléfono y el Mac", [
      "La conexión va cifrada de un dispositivo al otro, y es directa cuando las redes lo permiten. Si no, pasa por servidores de Tailscale, que ven las direcciones de red de ambos lados y cuánto se envía, pero no el contenido. Consulta la <a href=\"https://tailscale.com/privacy-policy\">política de privacidad de Tailscale</a>.",
      "Un teléfono se conecta solo si lo aceptas, en el Mac o en tu propio Lark.",
    ]],
    ["Shikigami en el Mac", [
      "Los mensajes, borradores y ajustes se guardan en tu propio Mac. Los mensajes se leen y se envían con tus propias cuentas de Lark, WeChat, DingTalk, Slack, Telegram, WhatsApp y correo, que esos servicios tratan según sus condiciones.",
      "Redactar respuestas y encontrar fechas usa IA: los mensajes necesarios van al Codex o Claude Code que instalaste y con el que iniciaste sesión, y OpenAI o Anthropic los tratan según tu acuerdo con ellos. Estas funciones las activas tú. Para responder a un comentario en Momentos de WeChat, la IA recibe el comentario, el texto de tu publicación y unas líneas que escribiste hace poco a esa persona, solo cuando pulsas Redactar.",
      "La app para Mac busca actualizaciones en GitHub.",
    ]],
    ["Slack", [
      "Slack se conecta con una app que creas en tu propio espacio de trabajo, solo para ti. Puede leer tus chats directos, ver la lista de miembros y escribir en tu nombre. Solo puede leer los canales en los que estás si eliges que se atiendan canales.",
      "Los tokens se guardan en tu propio Mac, donde solo tu usuario puede leerlos. Shikigami habla con Slack directamente, sin ningún servidor nuestro en medio.",
      "Los chats directos que entregas y los hilos de canales que te mencionan se guardan en este Mac y van al Codex o Claude Code citado arriba cuando se redacta una respuesta. Un chat directo que no entregaste solo va allí cuando pulsas Redactar. Shikigami no entrena ningún modelo con ellos.",
      "<code>shikigami slack disconnect</code> borra los tokens y pide a Slack que los anule. La app en sí se borra en la <a href=\"https://api.slack.com/apps\">página de apps de Slack</a>.",
    ]],
    ["Telegram y WhatsApp", [
      "Los dos usan tu propia cuenta. El acceso y los mensajes se guardan solo en tu propio ordenador, donde solo tu usuario puede leerlos, sin ningún servidor nuestro en medio.",
      "Telegram: el acceso está en <code>~/.config/shikigami/telegram.json</code>. Quien tenga ese archivo puede leer y escribir en toda tu cuenta. La contraseña de la verificación en dos pasos va solo a Telegram y no se guarda. En los grupos, Shikigami pide a Telegram solo los mensajes que te mencionan o te responden, y los tuyos.",
      "WhatsApp: Shikigami es uno de tus dispositivos vinculados. El acceso y los mensajes que recibe ese dispositivo están en <code>~/.shikigami/oncall/whatsapp/store</code>. Eso incluye chats que no entregaste, porque WhatsApp los envía a todos los dispositivos vinculados.",
      "Los chats que entregas, y aquellos en los que pulsas Redactar, van al Codex o Claude Code citado arriba cuando se redacta una respuesta. Las condiciones de Telegram piden el consentimiento de las personas afectadas.",
      "Desconectar: en Ajustes &gt; Conexiones, o con <code>shikigami telegram disconnect</code> y <code>shikigami whatsapp disconnect</code>. En Telegram se borra el acceso y se cierra la sesión. En WhatsApp se desvincula el dispositivo y se borra la carpeta citada. Si no se puede llegar a sus servidores, lo del ordenador se borra igualmente, y quitas el dispositivo también en el teléfono. Los registros y borradores propios de la guardia quedan en <code>~/.shikigami</code> hasta que borres esa carpeta.",
    ]],
    ["Esta web", [
      "La web cuenta las visitas por sí misma, sin scripts de terceros ni cookies, y no guarda nada en tu navegador para ello. Cuando sales por primera vez de la página de inicio o de una guía envía una sola línea: página e idioma, móvil u ordenador, de qué tipo de sitio vienes (como GitHub o un buscador), hasta dónde llegaste, qué botones pulsaste y una de cuatro duraciones.",
      "No llevas ningún número, y no se guardan ni tu dirección de red ni la dirección completa de la que vienes. La línea se suma al total del día y no se conserva.",
      "Con Do Not Track o Global Privacy Control no se envía nada.",
      "Cuando se descarga un instalador (install.sh o install.ps1) desde esta web, solo contamos cuántas veces ocurrió ese día y no guardamos la dirección de red. El script en sí está en GitHub. Si Shikigami está atrasado o no llega a GitHub, pregunta a esta web qué hay de nuevo. Eso no se cuenta y no dice nada de ti.",
      "Si cambias el idioma de la web, tu navegador lo recuerda en una cookie. Solo sirve para abrir el mismo idioma la próxima vez.",
    ]],
    ["Borrar los datos", [
      "Teléfono: desvincular en Ajustes borra la clave. En un iPhone, si solo borras la app, puede quedar en el llavero, así que desvincula antes. También puedes quitar el teléfono en el Mac, en Ajustes &gt; Dispositivos y copias.",
      "Mac: los datos están en <code>~/.shikigami</code> y <code>~/.ocs</code>, y los accesos de Slack y Telegram en <code>~/.config/shikigami</code>. Desconecta antes las apps de chat, borra esas tres carpetas y no queda nada.",
      "Para retirar un permiso, desactiva la cámara, el micrófono, el reconocimiento de voz o la red local para Shikigami en los Ajustes de iOS, o la cámara y las notificaciones en los ajustes de la app en Android.",
    ]],
    ["Otros", [
      "Si activaste en iOS compartir datos con los desarrolladores de apps, Apple entrega los informes de fallos al desarrollador. No contienen tus mensajes. La app para Android no envía informes de fallos. Si instalaste la app con TestFlight, Apple también entrega al desarrollador el número de sesiones, los fallos y los comentarios que decidas enviar: tu texto, la captura, el dispositivo y tu correo si lo escribes. Una captura puede mostrar tus chats: mírala antes de enviarla.",
      "Shikigami es una herramienta de trabajo y no está pensada para niños. Los cambios de esta política aparecen en esta página, y las versiones anteriores se pueden ver en GitHub.",
      `Preguntas: <a href="${GH}/issues">GitHub</a>. Es público, así que no pegues el contenido de tus chats.`,
    ]],
  ],
};

/** In every language of the app. tongues: the links to the others. */
export const privacyKo: Policy = {
  title: "개인정보 처리방침 · 시키가미", description: "시키가미의 iPhone, Android, Mac 앱이 어떤 데이터를 다루고, 어디에 보관하며, 어디를 거치는지.", home: "홈으로", date: "2027년 1월 1일부터 적용",
  lead: "시키가미는 계정이 필요 없습니다. 메시지와 연락처는 저희 서버를 거치지 않으며 개발자는 볼 수 없습니다. 앱에는 광고가 없고 사용자를 추적하지 않습니다. 시키가미가 모으는 것은 몇 대의 컴퓨터에서 쓰이는지 알기 위한 익명 집계뿐입니다. 동의한 뒤에만 시작하고, 거절해도 모든 기능을 쓸 수 있으며, 언제든 끌 수 있습니다. 이 웹사이트도 누구인지 모르는 채로 방문 수를 셉니다.",
  parts: [
    ["익명 집계", [
      "컴퓨터 한 대가 하루에 최대 한 번 보냅니다. 시키가미 명령이 보내며, 앱과 명령을 합쳐 한 대로 셉니다. 휴대폰 앱은 아무것도 보내지 않습니다.",
      "보내는 것은 이것이 전부입니다. 시키가미와 Mac 앱의 버전, 시스템과 칩, 언어, 연결한 채팅 앱의 종류, 당번이 켜져 있는지, 설치한 주, 그리고 이번 주와 이번 달에 처음인지. 또한 설정이 어디까지 진행됐는지(설치, 채팅 앱 연결, 당번 켜기), 지난 하루 동안 메시지를 보냈는지와 초안을 썼는지, 어떤 종류의 문제가 있었는지(로그인 만료, 읽기 실패, 보내기 실패, AI 사용 불가, 업데이트 실패), Claude와 Codex 중 무엇을 쓰는지, 둘 다인지, 둘 다 아닌지. 지난 하루의 상황을 알기 위해 각각이 마지막으로 일어난 시각을 컴퓨터에 적어 두며, 어느 대화인지는 적지 않습니다.",
      "보내지 않는 것: 식별 번호, 계정, 이름, 대화 내용, 파일 경로, 컴퓨터 이름, 오류의 문구. 서버는 네트워크 주소로 나라를 판단하고 주소는 저장하지 않습니다. 숫자를 부풀리지 못하도록 보내는 횟수를 제한하는데, 이를 위해 주소가 약 1분 동안 서버의 메모리에 남습니다.",
      "시작하는 때: 동의하고 24시간 뒤입니다. 앱은 첫 설정이 끝나면 보내는 항목을 모두 적은 창으로 한 번 묻습니다. 앱이 없으면 설치 스크립트가 직접 쓰는 터미널에서 한 번 묻습니다. 거절하거나, 창을 닫거나, Enter만 누르거나, 30초 동안 답하지 않으면 아무것도 보내지 않습니다. 거절하면 업데이트 뒤에도 다시 묻지 않습니다. 나중 버전에서 보내는 항목이 늘면 이미 동의한 사람에게 다시 묻고, 새 항목은 동의한 지 24시간 뒤부터 보냅니다. 선택하기 전에는 이전 항목만 보내고, 거절하면 모두 멈춥니다. 이전 버전은 터미널에 설명을 보여 준 것만으로 보내기 시작했습니다. 앱이 없는 그런 컴퓨터에서는 이제 멈추고, 다시 물어 동의한 경우에만 보냅니다. AI 세션이 대신 동의할 수 없습니다. 설정 진행 단계, 보내기와 초안, 문제의 종류, 쓰는 AI는 2026년 12월 31일에 이 방식으로 추가했습니다.",
      "무엇을 보내는지 보기: 앱의 Settings &gt; About and help &gt; Anonymous count, 또는 <code>shikigami stats show</code>. 다음에 보낼 내용이 그대로 나옵니다. 지난 하루의 상황은 보내는 시점을 기준으로 합니다.",
      "끄기: 같은 곳의 스위치, 또는 <code>shikigami stats off</code>. 그 뒤로는 아무것도 보내지 않으며, 껐다는 사실도 보내지 않습니다. 컴퓨터에는 꺼져 있다는 것만 남고, 업데이트해도 그대로입니다.",
      "완전히 막기: 환경 변수 <code>DO_NOT_TRACK=1</code> 또는 <code>SHIKIGAMI_NO_STATS=1</code>을 설정하거나, 빈 파일 <code>~/.config/shikigami/no-stats</code>를 만듭니다. 관리자는 macOS와 Linux에서 <code>/etc/shikigami/no-stats</code>, Windows에서 <code>%ProgramData%\\Shikigami\\no-stats</code>로 컴퓨터 전체를 막을 수 있습니다. 파일이 있는 동안에는 업데이트하거나 다시 설치해도 켜지지 않습니다.",
      "서버에는 어떤 버전을 몇 대가 쓰는지, 어떤 주에 설치한 컴퓨터 중 몇 대가 아직 쓰는지 같은 하루 합계만 저장합니다. 보관 기간에 제한은 없습니다. 보낸 내용 하나하나는 저장하지 않고 요청 기록도 남기지 않습니다. 쓰는 사람이 적을 때는 합계가 컴퓨터 한두 대에서 나온 것일 수 있지만, 누구의 것인지 알려 주는 내용은 없습니다.",
      "서버는 Cloudflare에서 돌아갑니다. 데이터베이스는 복원 지점을 최대 30일 동안 보관하며 이 기능은 끌 수 없습니다. 거기에도 합계만 있습니다.",
      "코드는 공개되어 있습니다: <a href=\"https://github.com/leeguooooo/shikigami/blob/main/stats\">서버와 보낼 수 있는 항목의 목록</a>.",
    ]],
    ["휴대폰 앱", [
      "내 Mac에 있는 내용, 곧 대화의 이름과 상태, 세션이 보낸 요청, 그리고 하루 일정(Lark 캘린더, 메시지에서 찾았거나 직접 적어 둔 날짜, 동료의 휴가)을 보여 줍니다. Mac 캘린더의 일정은 보내지 않습니다. 일일 보고서, 답장 대기 목록, 어시스턴트와 나눈 대화를 빼면 휴대폰에 저장하지 않으며, 연결을 끊으면 사라집니다.",
      "휴대폰에서 아는 사람 목록을 열면 목록을 한 페이지씩 Mac에 요청하고, 카드는 누른 사람 것만 요청합니다. 이름, 부르는 이름, 대명사, 직함, 팀, 상사, 도시, 사무실, 나와 같은 사무실인지, 맡은 일, 나와의 관계, 알게 된 계기(그룹 이름이 들어갈 수 있음), 내가 적어 둔 한 줄, 얼마나 자주 이야기하는지, 함께 있는 그룹 수, 메시지를 쓰는 말투, 본인이 밝힌 연락 방식, 시간대, 퇴사한 것을 알게 된 날입니다. 새 버전에서 카드를 열면 인상과 기록 날짜, 전화번호, 메일 주소, 생일도 표시합니다. 페어링된 휴대폰은 필요할 때만 최대 96픽셀의 썸네일을 표시하고 저장하지 않습니다. 회사와 원본 사진, 녹음, 대화 원문은 Mac에 남습니다. 카드를 휴대폰에 저장하지 않습니다. 공통 그룹 유형별 수와 가족 관계 후보도 표시합니다. 같은 그룹이라는 이유만으로 가족으로 확정하지 않습니다.",
      "기억을 열면 휴대폰은 페어링된 Mac에서 일일 보고서의 항목 제목, 진행 요약, 상태와 날짜를 한 페이지씩 요청합니다. 검색과 인물별 필터링은 Mac에서 이루어집니다. 이 목록은 휴대폰에 저장되지 않으며 녹음, 대화 원문, 비공개 메모는 포함하지 않습니다.",
      "휴대폰에는 Mac에 연결하는 키, 그 Mac의 이름, 고른 언어, 최근에 본 일일 보고서 14개, 마지막으로 본 답장 대기 목록, 어시스턴트와 나눈 최근 대화만 보관합니다. 키는 iPhone에서는 키체인에 있고 Android에서는 시스템 키 저장소로 암호화되며, 다른 기기와 동기화되지 않습니다. 보고서, 목록, 대화는 암호화되며 페어링을 해제하면 지워집니다.",
      "Android에서 백업을 켜 두었다면 앱의 파일이 내 Google 계정에 복사될 수 있습니다. 키, 보고서, 목록, 대화는 암호화된 상태이며, 이를 푸는 키는 휴대폰 밖으로 나가지 않습니다.",
      "앱을 벗어나면 iPhone의 잠금 화면과 Dynamic Island, Android의 알림에 나를 기다리는 일이 몇 건인지 표시됩니다. 잠금 화면과 알림에는 건수만 있고 이름이나 내용은 없습니다. 세션 이름은 Dynamic Island를 길게 누를 때만 보입니다. 무엇을 알렸는지는 번호만 휴대폰에 남깁니다. 앱이 닫혀 있을 때도 시스템이 가끔 Mac에 연결하게 해 건수를 새로 고칩니다. 모두 휴대폰이 직접 표시하며 Apple이나 Google의 푸시 서버를 거치지 않습니다.",
      "카메라는 페어링 코드를 찍을 때만 씁니다. 화면은 저장하지도 보내지도 않습니다. 클립보드는 링크 붙여 넣기를 누를 때만 읽습니다.",
      "마이크는 iPhone에서 어시스턴트와 말하는 동안에만 씁니다. 소리는 녹음하지도 저장하지도 않고 Mac으로 보내지도 않습니다. Mac에는 인식한 글자만 갑니다. 휴대폰에서 인식할 수 있으면 휴대폰에서 처리합니다. 일부 iPhone과 언어는 Apple 서버가 필요한데, 이때는 먼저 묻고 동의한 경우에만 소리를 Apple로 보냅니다. Apple은 자체 <a href=\"https://www.apple.com/legal/privacy/\">개인정보 처리방침</a>에 따라 처리합니다. 설정에서 언제든 끌 수 있습니다. 답은 시스템 음성으로 읽습니다.",
      "지어낸 데이터로 둘러보는 화면은 모두 가짜이며 어디에도 연결하지 않습니다.",
    ]],
    ["휴대폰과 Mac 사이", [
      "두 기기 사이는 종단 간 암호화되며, 네트워크가 허용하면 직접 연결합니다. 그렇지 않으면 Tailscale의 중계 서버를 거칩니다. 중계 서버는 양쪽의 네트워크 주소와 데이터 양은 볼 수 있지만 내용은 볼 수 없습니다. <a href=\"https://tailscale.com/privacy-policy\">Tailscale의 개인정보 처리방침</a>을 참고하세요.",
      "휴대폰은 Mac이나 내 Lark에서 직접 승인해야만 연결됩니다.",
    ]],
    ["Mac의 시키가미", [
      "메시지, 초안, 설정은 내 Mac에 보관합니다. 메시지는 내 Lark, WeChat, DingTalk, Slack, Telegram, WhatsApp, 메일 계정으로 읽고 보내며, 각 서비스는 자체 약관에 따라 처리합니다.",
      "답장 초안을 쓰고 일정을 찾을 때는 AI를 씁니다. 관련 메시지는 내가 설치하고 로그인한 Codex나 Claude Code로 넘어가고, OpenAI나 Anthropic이 나와 맺은 약관에 따라 처리합니다. 이 기능들은 직접 켜야 합니다. WeChat 모멘트 댓글에 대한 답글을 쓸 때는 그 댓글, 내 게시물의 글, 최근 그 사람에게 보낸 몇 줄이 AI에 전달되며, 초안 작성 버튼을 눌렀을 때만 전달됩니다.",
      "Mac 앱은 GitHub에서 업데이트를 확인합니다.",
    ]],
    ["Slack", [
      "Slack은 내 워크스페이스에 나만 쓰는 앱을 직접 만들어 연결합니다. 이 앱은 내 개인 대화를 읽고, 멤버 목록을 보고, 내 이름으로 메시지를 쓸 수 있습니다. 채널에도 답하도록 고른 경우에만 내가 속한 채널을 읽을 수 있습니다.",
      "토큰은 내 Mac에 보관하며 내 사용자 계정만 읽을 수 있습니다. 시키가미는 Slack에 직접 연결하고, 중간에 저희 서버는 없습니다.",
      "맡긴 개인 대화와 채널에서 나를 멘션한 스레드는 이 Mac에 보관하며, 답장 초안을 쓸 때 위에서 말한 Codex나 Claude Code로 넘어갑니다. 맡기지 않은 개인 대화는 앱에서 초안을 부탁할 때만 넘어갑니다. 시키가미는 이 메시지로 모델을 학습시키지 않습니다.",
      "<code>shikigami slack disconnect</code>는 토큰을 지우고 Slack에 폐기를 요청합니다. 앱 자체는 <a href=\"https://api.slack.com/apps\">Slack의 앱 페이지</a>에서 삭제합니다.",
    ]],
    ["Telegram과 WhatsApp", [
      "둘 다 내 계정으로 로그인합니다. 로그인 정보와 메시지는 내 컴퓨터에만 보관하고 내 사용자 계정만 읽을 수 있습니다. 중간에 저희 서버는 없습니다.",
      "Telegram: 로그인 정보는 <code>~/.config/shikigami/telegram.json</code>에 있습니다. 이 파일을 가진 사람은 계정 전체를 읽고 쓸 수 있습니다. 2단계 인증 비밀번호는 Telegram에만 보내고 보관하지 않습니다. 그룹에서는 나를 멘션하거나 내게 답한 메시지와 내가 쓴 메시지만 Telegram에 요청합니다.",
      "WhatsApp: 시키가미는 연결된 기기 중 하나가 됩니다. 로그인 정보와 이 기기가 받은 메시지는 <code>~/.shikigami/oncall/whatsapp/store</code>에 있습니다. WhatsApp은 연결된 모든 기기에 메시지를 보내므로 맡기지 않은 대화도 들어 있습니다.",
      "맡긴 대화와 앱에서 초안을 부탁한 대화는 답장 초안을 쓸 때 위에서 말한 Codex나 Claude Code로 넘어갑니다. Telegram 약관은 관련된 사람들의 동의를 요구합니다.",
      "연결 해제: 앱의 Settings &gt; Connections, 또는 <code>shikigami telegram disconnect</code>와 <code>shikigami whatsapp disconnect</code>. Telegram은 로그인 정보를 지우고 로그아웃합니다. WhatsApp은 기기 연결을 해제하고 위의 폴더를 지웁니다. 서버에 연결할 수 없어도 컴퓨터에 있는 것은 지우므로, 휴대폰의 기기 목록에서도 없애 주세요. 당번 자체의 기록과 초안은 <code>~/.shikigami</code>에 남으며, 그 폴더를 지우면 사라집니다.",
    ]],
    ["이 웹사이트", [
      "웹사이트는 방문 수를 스스로 셉니다. 다른 회사의 스크립트나 쿠키를 쓰지 않고, 이를 위해 브라우저에 아무것도 저장하지 않습니다. 첫 화면이나 안내 글을 처음 떠날 때 한 줄을 보냅니다. 페이지와 언어, 휴대폰인지 컴퓨터인지, 어떤 곳에서 왔는지(GitHub이나 검색 등), 어디까지 봤는지, 누른 버튼, 네 단계로 나눈 머문 시간입니다.",
      "방문자 번호는 없으며, 네트워크 주소와 들어온 곳의 전체 주소는 저장하지 않습니다. 받은 줄은 그날의 합계에 더할 뿐 남기지 않습니다.",
      "Do Not Track이나 Global Privacy Control이 켜져 있으면 아무것도 보내지 않습니다.",
      "이 웹사이트에서 설치 스크립트(install.sh 또는 install.ps1)를 받으면 그날 받은 횟수만 세고 네트워크 주소는 저장하지 않습니다. 스크립트 자체는 GitHub에 있습니다. Shikigami는 버전이 오래되었거나 GitHub에 연결할 수 없을 때 이 웹사이트에 새 버전의 내용을 물어봅니다. 이 요청은 세지 않으며 사용자에 대한 정보도 담지 않습니다.",
      "웹사이트의 언어를 바꾸면 브라우저가 쿠키로 기억합니다. 다음에 같은 언어로 여는 데만 씁니다.",
    ]],
    ["데이터 삭제", [
      "휴대폰: Settings에서 페어링을 해제하면 키가 지워집니다. iPhone에서는 앱만 지우면 키가 키체인에 남을 수 있으니 먼저 해제하세요. Mac의 Settings &gt; Devices and backup에서도 이 휴대폰을 없앨 수 있습니다.",
      "Mac: 데이터는 <code>~/.shikigami</code>와 <code>~/.ocs</code>에, Slack과 Telegram의 로그인 정보는 <code>~/.config/shikigami</code>에 있습니다. 먼저 채팅 앱의 연결을 해제한 다음 이 세 폴더를 지우면 모두 사라집니다.",
      "권한을 거두려면 iOS 설정에서 시키가미의 카메라, 마이크, 음성 인식, 로컬 네트워크 권한을 끄고, Android에서는 앱 설정에서 카메라와 알림 권한을 끕니다.",
    ]],
    ["기타", [
      "iOS에서 앱 개발자와 공유를 켜 두었다면 Apple이 충돌 보고서를 개발자에게 전달합니다. 메시지는 들어 있지 않습니다. Android 앱은 오류 보고서를 보내지 않습니다. TestFlight로 설치했다면 Apple이 사용 횟수, 충돌, 직접 보낸 피드백도 개발자에게 전달합니다. 피드백에는 쓴 글, 스크린샷, 기기 종류가 들어가고, 이메일 주소를 입력했다면 그것도 들어갑니다. 스크린샷에 대화가 보일 수 있으니 보내기 전에 확인하세요.",
      "시키가미는 업무용 도구이며 어린이를 대상으로 하지 않습니다. 이 방침이 바뀌면 이 페이지를 고치며, 이전 버전은 GitHub에서 볼 수 있습니다.",
      `문의는 <a href="${GH}/issues">GitHub</a>에 남겨 주세요. 공개된 곳이니 대화 내용은 붙이지 마세요.`,
    ]],
  ],
};

/** The look of the pages that are only text. */
export const PLAIN = `:root{color-scheme:light dark;--bg:#fbf2df;--text:#0a1c55}
@media (prefers-color-scheme:dark){:root{--bg:#050d2e;--text:#fff6e3}}
body{margin:0;background:var(--bg);color:var(--text);font:17px/1.7 -apple-system,BlinkMacSystemFont,"PingFang SC","Noto Sans SC","Microsoft YaHei","Segoe UI",sans-serif}
main{max-width:42rem;margin:0 auto;padding:2rem 1.25rem 4rem}
nav{display:flex;flex-wrap:wrap;gap:.25rem 1.5rem;font-size:15px}
h1{font-size:2rem;line-height:1.25;margin:2rem 0 .25rem}h2{font-size:1.25rem;margin:2.25rem 0 .5rem}
a{color:inherit;text-underline-offset:.25em}ul{padding-left:1.2em;margin:0}li{margin:.5rem 0}small{opacity:.75}code{font-size:.9em}`;

export const privacyPage = (p: Policy, lang: string, home: string, tongues: string): string => `<!doctype html>
<html lang="${lang}">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${p.title}</title>
<meta name="description" content="${p.description}">
<style>
${PLAIN}
</style>
<main>
<nav><a href="${home}">${p.home}</a>${tongues}</nav>
<h1>${p.title.split(" · ")[0]}</h1>
<small>${p.date}</small>
<p>${p.lead}</p>
${p.parts.map(([h, list]) => `<h2>${h}</h2>\n<ul>${list.map((x) => `<li>${x}</li>`).join("\n")}</ul>`).join("\n")}
</main>
</html>
`;
