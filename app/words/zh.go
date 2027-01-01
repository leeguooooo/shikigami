package words

import (
	"fmt"
	"time"

	"github.com/leeguooooo/shikigami/app/desk"
)

func fixed(s string) func(string) string  { return func(string) string { return s } }
func body(s string) func(desk.App) string { return func(desk.App) string { return s } }

// whole is for the reading of a whole app: WeChat tells all its chats, the
// others the latest of them.
func whole(wechat, others, then string) func(desk.App) string {
	return func(a desk.App) string {
		if a == desk.WeChat || a == "" {
			return wechat + then
		}
		return others + then
	}
}
func named(format string) func(string) string {
	return func(n string) string { return fmt.Sprintf(format, n) }
}

const stillAsks = "发生产、删数据、花钱、给权限或密钥，仍然先问你。"

var zh = Text{
	AI:       aiZh,
	Backup:   backupZh,
	Learn:    learnZh,
	Voice:    voiceZh,
	Stats:    statsZh,
	Problems: problemsZh,
	Made:     madeZh,
	Permits:  permitsZh,
	Locale:   "zh-Hans", AppName: "式神",
	AllTab: "全部", Covered: "已添加", NotCovered: "其他对话", SomeChats: "单独接管", Trusted: "可替你答应", TrustIt: "信任对方托的事",
	Sessions2: "会话", SearchSessions: "搜标题、目录或聊过的内容", NoSessions: "没有会话", NoSessionsSub: "在这台 Mac 上用过的 Claude Code 和 Codex 会话会列在这里",
	SessionsFailedOld: "没读到，下面还是上次的结果", SessionsFailed: "没读到会话记录", SessionsOld: "有些会话记录现在读不了，列出来的可能不是最新的",
	SessionsSub: "关掉的会话随时能从这里开回来，接着原来的对话。记录不会删。", ReadingSessions: "正在读这台 Mac 上的会话记录，先列出已经读到的", DirGone: "目录已经删掉，打不开",
	GoTo: "跳过去", CloseSession: "关闭", Pin: "置顶", Unpin: "取消置顶", Pinned: "置顶",
	ShowAll: "显示全部", ShowFewer: "收起", ShownAll: "现在列出的是全部会话，包括脚本跑的和几乎没内容的",
	Older:         func(n int) string { return fmt.Sprintf("另外 %d 个", n) },
	OlderProjects: func(n int) string { return fmt.Sprintf("一周没动过的项目 %d 个", n) },
	HiddenSessions: func(n int) string {
		return fmt.Sprintf("还有 %d 个没列出：脚本跑的，或者几乎没内容。搜得到", n)
	},
	MoreSessions: func(n int) string { return fmt.Sprintf("还有 %d 个更早的没列出，请用搜索找", n) },
	In:           func(app string) string { return "在 " + app + " 里" },
	Moved: func(dir string) string {
		if dir == "" {
			return "不知道它原来的目录，打不开"
		}
		return "打不开，原来的目录已经删掉了：" + dir
	},
	Elsewhere: func(app, tty string) string {
		if app == "" {
			app = "别的程序"
		}
		if tty != "" {
			tty = "（" + tty + "）"
		}
		return "它开在" + app + "里" + tty + "，没有再开第二个"
	},
	CloseWhy: func(why, chat string) string {
		if chat != "" {
			chat = "它在跟进「" + chat + "」，关掉后那里没有会话跟进。"
		}
		switch why {
		case "working":
			return "它正在干活，关掉会中断手上的事。" + chat
		case "unknown":
			return "看不出它是不是正在干活。" + chat
		}
		return chat
	},
	Open: "打开", OpenAgain: "重新打开", Follows: named("跟进「%s」"),
	Douyin:    douyinZh,
	WeCom:     wecomZh,
	Front:     frontZh,
	Memory:    memoryZh,
	Notes:     notesZh,
	Bring:     bringZh,
	Rec:       recordingsZh,
	Net:       netZh,
	Tune:      tuneZh,
	Assist:    assistZh,
	Round:     roundZh,
	Board:     boardZh,
	Dates:     datesZh,
	Agenda:    agendaZh,
	Draft:     draftZh,
	Follow:    followZh,
	Folks:     folksZh,
	Todos:     todosZh,
	Tools:     toolsZh,
	Notify:    notifyZh,
	Leaves:    leaveZh,
	Seek:      seekZh,
	Calendars: calendarsZh,
	Pace:      paceZh,
	Away:      awayZh, Handover: handoverZh, Decide: decideZh, Waits: waitsZh, Greet: greetZh, Talks: talksZh, Prons: pronZh, Hide: hideZh, Fit: fitZh, Shelves: shelvesZh, Support: supportZh, Recall: recallZh,
	Heard:   heardZh,
	Stuck:   stuckZh,
	Origin:  originZh,
	Allowed: allowedZh, Same: sameZh, SignIn: signInZh, Seal: sealZh, Back: backZh,
	InForce: inForceZh, NoMore: noMoreZh, Receive: receiveZh,
	Calm: calmZh, WxNews: weChatZh, Awake: awakeZh, Folder: folderZh, Island: islandZh,
	Daily:  dailyZh,
	Year:   yearZh,
	Update: updateZh, Menu: menuZh, Macs: macsZh,
	Apps: appsZh, First: firstZh, Extras: extrasZh,
	Mail: "邮件", MailWaits: "在等的邮件", MailSub: "对方一回信，就会叫醒那个会话。这里不显示邮件正文。",
	NoMail: "没有在等的邮件", NoMailSub: "跟会话说「发邮件问一下某某，等回信了接着做」，\n或者「某某来邮件就告诉我」，就会列在这里",
	NoSubject: "一封邮件", MailStopped: "现在没有在查新邮件，回信来了也不会叫醒会话。", MailStart: "开始查",
	MailUnread: "读不了邮箱，多半是授权码过期了。跟会话说一声「检查一下 mail-use 的登录」。", MailNone: "还没有回信", MailNotYet: "还没来", MailStop: "不等了…",
	NewMail: func(from, subject string) string {
		switch {
		case subject == "":
			return from + " 发来的新邮件"
		case from == "":
			return "标题有「" + subject + "」的新邮件"
		}
		return from + " 发来的、标题有「" + subject + "」的新邮件"
	},
	MailWith: named("和 %s 的邮件"), MailWakes: named("叫醒「%s」"), MailOnce: named("%s，来一封就停"),
	MailCame: func(n int, ago string) string { return fmt.Sprintf("来了 %d 封，最近一封 %s", n, ago) },
	MailLeft: func(d time.Duration) string {
		switch h := int(d.Hours()); {
		case h >= 48:
			return fmt.Sprintf("再等 %d 天", h/24)
		case h >= 1:
			return fmt.Sprintf("再等 %d 小时", h)
		}
		return "不到 1 小时后停"
	},
	Home: "总览", Chats: "对话", People: "人脉", Settings: "设置",

	OnDuty: "正在值班", PausedAll: "已全部暂停", Standby: "待命中", FaultTitle: "值班中断了", Trying: "试写中",
	LookingAfter:    func(n int) string { return fmt.Sprintf("正在接管 %d 个对话", n) },
	LookingAfterAll: "正在接管整个飞书",
	PausedSub:       "新消息不会自动回复，恢复后接着管原来的对话",
	StandbySub:      "还没有接管对话",
	TryingSub:       "只写草稿，不会发出去",
	Checked:         func(ago string) string { return ago + "检查过新消息" },
	FaultBody: map[desk.Fault]string{
		desk.Stopped: "值班服务没有在运行，新消息暂时没有人回。",
	},
	FaultFix: map[desk.Fault]string{desk.LarkOffline: "重新登录飞书", desk.Stopped: "启动值班"},
	PauseAll: "全部暂停", ResumeAll: "恢复值班",

	Loading: "正在读取值班状态",
	Failures: map[desk.Fault]Failure{
		desk.Missing:  {"这台 Mac 还没装式神", "App 只是开关，值班由式神的命令行程序来做。\n照安装说明装好以后，回到这里点「再看一次」。", "再看一次"},
		desk.NotSetUp: {"还没有开通值班", "在「终端」里运行一次：shikigami oncall prepare\n用哪个聊天软件都行，一个都没有也行。之后会自动显示在这里，不用重开 App。", "再看一次"},
		desk.TooOld:   {"式神的版本太旧", "这个 App 需要更新的版本。\n更新时，值班会自动换到新版本，接管的对话不变。", "更新式神"},
		desk.AppOld:   {"App 的版本太旧", "式神已经更新，这个 App 还不认识它。\n请更新 App，iPhone 上到 TestFlight 或 App Store 更新。值班照常，不受影响。", "再看一次"},
		desk.Silent:   {"连不上式神", "可能正在更新。App 会自己重试。\n终端里的值班标签不受影响。", "重试"},
		desk.Far:      {"连不上你的 Mac", "Mac 可能睡着了、断网了，或者重启后还没人登录。登录以后式神会自己接着运行。\n如果在 Mac 上移除过这台手机，请重新配对。", "重试"},
		desk.Unpaired: {"连接你的 Mac", "在 Mac 上打开式神，到「设置 > 设备和备份」点「显示二维码和链接」，再用这里扫一下。人不在 Mac 旁边，就跟会话说「给我手机的登录链接」，再点开它。", "扫码"},
	},
	HowTo:  "看安装说明",
	Failed: "没有改动，请再试一次",
	Maybe:  "没收到结果，不确定做没做成。先看一眼，再决定要不要重试", Late: "式神没有及时回应", Lost: "和式神的连接断了", Expired: "情况有变化，请重新确认",
	Blocked: "Rex 不让切换。请在 Rex 设置 > General > Client Info 打开 Remote Control", Gone: "打不开，可能已经关了或不在了", Unsure: "判断不了它是不是已经开着，所以没有打开", Copied: "已复制，粘贴到终端里运行",
	Behind: "后台的式神还是旧版，有些内容显示不出来", BehindNow: "正在自动更新，值班和接管的对话不变。", BehindSub: "更新以后就能看到完整的界面，值班和接管的对话不变。", BehindWait: "现在还没有更新的版本可装，过几小时再试。别的照常能用。", BehindDo: "更新式神",
	ReadOnly: "这个 App 是测试版，只能看，不能改", ReadOnlySub: "这是没有正式签名的测试版，只能看，不能改值班。要操作，请用终端里的值班标签。",
	DemoOpen: "演示数据，没有内容可以打开", CopyCommand: "复制恢复命令",

	ForYou: "等你决定", NothingWaits: "没有事等你决定", NothingWaitsSub: "要花钱、删东西这类事，会先来这里问你",
	Runs:        map[string]string{"starting": "正在启动", "accepted": "已启动，等它交回结果", "completed": "做完了", "failed": "没做成", "unknown": "不确定有没有启动"},
	WantsTo:     named("%s 想做一件事"),
	WantsToSend: func(who, chat string) string { return fmt.Sprintf("%s 想在「%s」发消息", who, chat) },
	Refuse:      "不同意", AgreeDots: "同意…", AskTomorrow: "明早再问我", WaitForYou: "等你回答的会话", InBackground: "后台还有命令在跑",
	Listening: "监听中", PutAway: "收起只在等消息的会话",
	PutAwaySub: func(n int) string {
		return fmt.Sprintf("Rex 里的 Claude 会话闲了 %d 分钟就收起，不占内存，来消息会自动打开", n)
	},
	AsksAgain: func(t time.Time) string { return since("zh-Hans", t) + " 再问你" },
	Look:      "需要你看一下",

	CoverChat: "去选对话", SearchChats: "搜索人或群", Searching: "正在找其他对话", NoMatch: "没有找到",

	Yours: "你在处理", OnHold: "你关的，AI 进不来", KeepOut: "不让 AI 进来",
	YoursUntil: func(t time.Time) string { return "你刚说过话，" + clock(t) + " 继续自动回" },
	Reasons: map[desk.Reason]string{
		desk.ReasonQuota: "{AI} 额度用完了，没有写", desk.ReasonModel: "{AI} 现在的模型用不了，没有写", desk.ReasonKey: "{AI} 缺 key，没有写。设置里写着缺哪个", desk.ReasonNet: "{AI} 连不上它的服务器，没有写。检查网络和代理", desk.ReasonSignIn: "{AI} 没有登录，没有写", desk.ReasonStart: "{AI} 打不开，没有写", desk.ReasonOld: "{AI} 版本太旧{OLD}，不支持受限运行，请先升级",
		desk.ReasonUnread: "有图片或文件，读不了", desk.ReasonChecks: "草稿没通过检查，没有发",
		desk.ReasonUnsure: "不确定有没有发出去", desk.ReasonOffline: "会话关掉了",
		desk.ReasonGap: "新消息太多，没读全", desk.ReasonRun: "草稿没写出来", desk.ReasonSender: "不确定是谁发的",
		desk.ReasonLimit: "这一小时的条数用完了", desk.ReasonLong: "消息太长", desk.ReasonPace: "再多发账号可能被限制，没有发，回复在提醒里", desk.ReasonFront: "微信窗口一直在最前面，没发出去",
		desk.ReasonOpen: "没有回，对方可能还在等", desk.ReasonLook: "已经应了一声，要你去处理", desk.ReasonRequest: "对方要你拿主意，没有替你答", desk.ReasonShown: "回复写好了，你点发送才会发", desk.ReasonTag: "按标签要你先看，请你来回",
	},

	Sessions: map[desk.Session]string{desk.NoSession: "没有开会话", desk.Idle: "空闲", desk.Waiting: "等你回答", desk.Working: "正在忙", desk.Closed: "已关闭"},

	Kind: func(app desk.App, scope desk.Scope) string {
		return map[desk.App]string{desk.Lark: "飞书", desk.WeChat: "微信", desk.DingTalk: "钉钉（试用）", desk.Slack: "Slack（试用）", desk.Telegram: "Telegram（试用）", desk.WhatsApp: "WhatsApp（试用）"}[app] + map[desk.Scope]string{desk.Person: "私聊", desk.Group: "群"}[scope]
	},
	OpenSession: "打开会话", NewSession: "开一个会话，先读聊天记录，再跟你一起处理", Reopen: "重新打开会话",
	OpenChat: map[desk.App]string{desk.Lark: "打开飞书", desk.WeChat: "打开微信", desk.DingTalk: "打开钉钉", desk.Slack: "打开 Slack", desk.Telegram: "打开 Telegram", desk.WhatsApp: "打开 WhatsApp"},
	Resume:   "恢复", Leave: "不再跟进…", Cover: "接管",

	Review:      "先给我看",
	TrustPerson: "信任这个人",

	More: "更多",

	PersonTab: "人", GroupTab: "群",

	PeopleTab: "人", RulesTab: "标签规则", SearchPeople: "搜索人或标签",
	Tags: "标签", OwnTag: "新标签，回车添加", Guess: "AI 猜的", Guessed: named("%s？"),
	Right: "对", Wrong: "不对", Remove: "删掉",

	RulesSub:   "决定会话给这些人发消息前，要不要先给你看",
	RulesNote:  "一个人有几个标签时，按最严的那条算。AI 猜的标签也算在内。",
	Rules:      map[desk.Rule]string{desk.RuleOff: "正常发", desk.RuleAsks: "要东西时先给我看", desk.RuleAll: "每条都先给我看"},
	RuleCount:  func(n int) string { return fmt.Sprintf("%d 人", n) },
	PresetTags: []string{"老板", "同事", "下属", "客户", "供应商", "朋友"},

	Scope: "接管范围", AllLark: "接管整个飞书", AllLarkSub: "所有私聊和群的新消息都自动回复",
	AllWeChat: "接管微信私聊", AllWeChatSub: "只回你说过话的人，公众号和陌生人不回，群要单独接管",
	TrialMode: "试写", TrialModeSub: "只写草稿，不发出去",
	FreeHand: "放手做", FreeSub: "能撤回的事，会话直接做，不再问你",
	FreeDone: func(n int) string {
		return "开着，已经做了 " + fmt.Sprint(n) + " 件。撤不回的仍然先问你"
	},
	TrustSection: "信任", TrustAll: "信任所有同事", TrustAllSub: "飞书里本公司的同事，不含外部的人",
	TrustedList: "单独信任", NobodyTrusted: "还没有。没信任的人要你答应什么，都会先问你",
	DelegateSection: "替你决定的人", NoDelegates: "还没有。跟会话说「这个群的事问某某」，它提出来，你在这里确认",
	GraveToo: "高风险的也由这个人定", GraveSub: "撤不回的事、发生产、删数据、花钱、给权限或密钥。关着时仍然问你",
	EndIt: "撤掉", LookAt: "看一下…", NotThem: "不用",
	ScopeName: func(scope, name string) string {
		switch scope {
		case "group":
			return fmt.Sprintf("群「%s」，不含私聊", name)
		case "direct":
			return fmt.Sprintf("和 %s 的私聊", name)
		case "project":
			return fmt.Sprintf("项目「%s」", name)
		}
		return "全局"
	},
	SuggestedBy: named("「%s」提的，等你确认"), WaitsFor: named("在等 %s 答复"),
	LearnSection: "熟悉分工", KeepLearning: "从聊天里记谁负责什么", LearnOff: "没有开。记住的会保留", LearnSoon: "正在数聊天",
	ForgetAll: "全部忘掉", ForgetSub: "删掉记住的分工和人脉，并停止梳理", Forget: "忘掉…",
	Learned: func(ago string) string { return ago + "读过一次，有新消息会接着读" },
	Reading: func(done, total int) string { return fmt.Sprintf("正在读聊天 %d/%d", done, total) },
	Look2:   "通用", Appearance: "外观", Appearances: [3]string{"跟随系统", "浅色", "深色"},
	Language: "语言",
	About:    "关于", AppVersion: "App 版本", CheckUpdates: "检查更新…", Version: "值班服务版本", Running: "运行时间", Health: "过去 24 小时正常", Demo: "演示数据，不会连接飞书或微信",
	Since: func(t time.Time) string { return since("zh-Hans", t) + " 启动" },

	ConnectPhone:    "连接手机",
	ConnectPhoneSub: "在手机上开关值班、处理请示。Mac 要开着，这个 App 也要在运行。",
	ScanTitle:       "用手机上的式神扫码",
	ScanSub:         "30 分钟内有效，只能连一台手机。扫完以后，两边会显示同一组数字。",
	CopyLink:        "复制链接",
	NoApp:           "iPhone 上还没装？",
	NoAppTitle:      "用 iPhone 的相机扫码",
	NoAppSub:        "会打开苹果的 TestFlight，在里面安装。现在是公开测试，还没有上架。",
	HaveApp:         "装好了，去连接",
	LinkCopied:      "已复制。只发给你自己的手机",
	AsksToPair:      named("「%s」想连接这台 Mac"),
	SameCode:        "手机上是同一组数字，才点「允许」。允许以后，它可以开关值班、同意请示。",
	Allow:           "允许",
	TurnAway:        "拒绝",
	Online:          "已连接",
	PhoneTrouble:    "没能打开手机连接。请检查网络，再试一次",
	PairedAgo:       named("%s配对"),
	ScanCode:        "扫码",
	PasteLink:       "粘贴链接",
	NotALink:        "这不是式神的配对链接",
	NoCamera:        "用不了相机。可以在 Mac 上点「复制链接」，再到这里粘贴",
	Connecting:      "正在连接…",
	CompareTitle:    "核对数字",
	CompareSub:      "和你在聊天软件里收到的、或者 Mac 上显示的是同一组数字，就在那里同意。去看的时候这里会等着。",
	TurnedAway:      "没有同意连接这台手机",
	NoAnswer:        "连不上 Mac。二维码或链接可能过期了，请重新取一个",
	MacSection:      "已配对的 Mac",
	Unpair:          "断开配对",
	UnpairSub:       "断开后，这台手机不能再开关值班",
	PairAgain:       "重新配对",
	TryDemo:         "先看看演示", LeaveDemo: "退出演示", GetMac: "给 Mac 装式神", Privacy: "隐私政策", ReadIt: "查看",
	AlreadyPaired: named("已经连着「%s」了。要换一台，先在设置里断开配对"),

	Cancel: "取消", Undo: "撤销",
	Ask: map[desk.Verb]Question{
		desk.SetAway:   {Title: fixed("就这样休假？"), Body: body("看完点「开始生效」。之后随时能改，也能提前结束。"), Yes: "开始生效"},
		desk.HandSend:  {Title: named("把交接单发给「%s」？"), Body: body("用你的飞书私聊发出，下面是全文。发出后这里不能再改。"), Yes: "发送"},
		desk.TodoLevel: {Title: fixed("打开后自己看新邮件？"), Body: body("每半小时看一次下面这些邮箱最近 7 天的新来信，先去掉群发的和你已经回过的，剩下的交给你选的 AI，一天最多问它 12 次。涉及密码和验证码的信，正文不交出去。\n\n要你回、要你办的记到「待办」，一天最多 10 条。陌生人的来信只列出来。装了 reminders-use 并允许以后，记下的标题、日期、发件人和邮箱会写进「提醒事项」，用 iCloud 的话会同步到你的手机。\n\n不回信，不付款，也不改邮箱里的任何东西。随时能关。"), Yes: "打开"},
		desk.DatesOn:   {Title: fixed("从消息里认出日程？"), Body: body("打开后会自己看下面这些地方的新消息：聊天每 10 分钟一次，邮件每半小时一次。带日期的消息和它前面几句会交给你选的 AI，涉及密码和验证码的不交。说定了的直接记下，对方改期或取消也跟着变，每一条都能撤销。没说定的不记，也不来问你。同事自己说了哪天休假的也记下，不记原因，会话那几天不去打扰，记下后告诉你一声。有钟点的写进飞书里单独的「式神」日历，第一次写的时候才建，只有你看得到；没有飞书就写进 macOS 日历。只有日期的进提醒事项。只写事情、时间和来源，不写原话。不回消息，也不改邮箱。"), Yes: "打开"},
		desk.MailRound: {Title: fixed("让 AI 过一遍邮件？"), Body: body("会读下面这些邮箱最近 7 天的收件，内容交给你选的 AI 处理，结果只留在这台 Mac。涉及密码和验证码的信，正文不交出去。不发送，也不改邮箱里的任何东西。以后再点就不问了，除非多了邮箱。"), Yes: "开始"},
		desk.HandOver: {Title: named("把「%s」交给另一个会话？"), Body: func(desk.App) string {
			return "以后这里的新消息会叫醒下面这个会话，原来的会话不再收到。原来会话在这个群里得到的信任不会带过去。"
		}, Yes: "交过去"},
		desk.Close: {Title: named("关闭「%s」？"), Body: body("对话记录会留着，随时能从这里开回来。"), Yes: "关闭"},
		desk.Open:  {Title: named("用默认参数打开「%s」？"), Body: body("它原来启动时带的参数这里不认识，没法照原样打开。对话会接着原来的。"), Yes: "打开"},
		desk.Agree: {Title: fixed("同意让它这样做？"), Body: body("只对这一次有效。做法变了，它会重新来问。"), Yes: "同意"},
		desk.CoverAll: {Title: fixed("接管全部？"), Body: func(a desk.App) string {
			if a == desk.WeChat {
				return "会用你的微信账号自动回复私聊。只回你说过话的人，群要单独接管。"
			}
			return "从现在起，飞书里所有私聊和群的新消息都会用你的账号自动回复。"
		}, Yes: "接管"},
		desk.GoLive:        {Title: fixed("开始正式代答？"), Body: body("从现在起，新消息会用你的账号自动回复。"), Yes: "正式代答"},
		desk.MailCut:       {Title: named("断开 %s？"), Body: body("只从 mail-use 里拿掉。"), Yes: "断开", Danger: true},
		desk.Unwatch:       {Title: named("不再为「%s」等这封邮件？"), Body: body("来了回信也不会叫醒它。要接着等，得让会话重新盯。邮件本身不动。"), Yes: "不等了"},
		desk.Leave:         {Title: named("不再跟进「%s」？"), Body: body("你仍在群里，会话也不会关。"), Yes: "不再跟进", Danger: true},
		desk.Trust:         {Title: named("信任「%s」？"), Body: body("对方托的事，AI 可以直接替你答应、直接做。" + stillAsks), Yes: "信任"},
		desk.Free:          {Title: fixed("打开「放手做」？"), Body: body("所有会话，能撤回的事都直接做，不再问你，包括发生产、改测试环境、临时放开权限。每件先记下怎么撤回，9 点和 21 点汇总给你。删数据、花钱、作废正在用的密钥，还有别的撤不回的事，会话不做，也不发消息问你，写进同一份汇总，你说一声才做。能不能撤回由会话自己判断。现在等你决定的请示会退回给会话，按这个规则重来。"), Yes: "打开"},
		desk.Appoint:       {Title: fixed("由这个人替你决定？"), Body: body("看清下面写的是哪些人、管哪些事。"), Yes: "同意"},
		desk.Grave:         {Title: fixed("高风险的也由这个人定？"), Body: body("平时这些事都要问你本人。"), Yes: "交给这个人", Danger: true},
		desk.DropPlugin:    {Title: named("移除插件「%s」？"), Body: body("会话不能再运行它。插件的文件不动，以后可以重新添加。"), Yes: "移除", Danger: true},
		desk.Include:       {Title: named("重新信任「%s」？"), Body: body("以后和其他同事一样，托的事 AI 可以直接替你答应、直接做。" + stillAsks), Yes: "信任"},
		desk.TrustAll:      {Title: fixed("信任所有同事？"), Body: body("飞书里本公司的同事托的事，AI 可以直接替你答应、直接做，外部的人除外。" + stillAsks), Yes: "信任所有同事"},
		desk.Learn:         {Title: fixed("开始梳理？"), Body: body("飞书读你最近 30 天说过话的聊天，最多 40 个。其他聊天软件只读交给式神接管的，和你选了要梳理的人。认出是家人朋友的，这里不读；你单独选来梳理的，还是会读。内容交给你选的 AI 处理，用的是你在那里的额度。结果只存在这台 Mac。"), Yes: "开始"},
		desk.OpenCopy:      {Title: named("用 %s 存的文件恢复？"), Body: body("接管、信任的人、设置、人脉、分工和跟进会变成文件里的样子。\n\n恢复后全部暂停，「放手做」也会关掉。动手前先把现在的存一份，能退回去。"), Yes: "恢复"},
		desk.Resume:        {Title: fixed("旧电脑上的值班停了吗？"), Body: body("这里的数据来自另一台电脑。两台都开着，对方会收到两遍回复。式神看不到那台的情况，请你确认。"), Yes: "已经停了"},
		desk.GoBack:        {Title: named("恢复到 %s？"), Body: body("接管、信任的人、设置、人脉、分工和跟进会变回那时的样子，之后改的就没了。日报、记忆、日程和待办不动。\n\n恢复后全部暂停，「放手做」也会关掉。动手前先把现在的存一份，随时能退回去。"), Yes: "恢复"},
		desk.ForgetThing:   {Title: fixed("忘掉这件事？"), Body: body("它的来龙去脉和关联会删掉，以后也不会再整理出来。日报、聊天和会话记录都还在。这一步不能撤销。"), Yes: "忘掉", Danger: true},
		desk.LearnAll:      {Title: named("梳理%s里的聊天？"), Body: whole("先在这台 Mac 上数你和谁聊得多，私聊和群都算，这台电脑上有多少看多少，这一步不用 AI。", "先看最近的几十个聊天，数你和谁聊得多，私聊和群都算，这一步不用 AI。", "再把最近的聊天交给你选的 AI，聊得多的先读，只有几句话的不读。语音如果这台电脑能转成文字，也一起读。第一遍尽量一天内读完，一天最多问 150 次。之后每天最多问 20 次。电脑忙、AI 额度快用完时会停下等。家人朋友也算在内，认出是家人的只记关系，之后不再读。不读的人只记名字和在哪聊的。结果只存在这台 Mac，不会用到飞书里。以后有新内容会接着读，随时能停。"), Yes: "开始"},
		desk.ForgetAll:     {Title: named("清掉从%s读到的？"), Body: body("从那里的聊天读到的会删掉，你自己写的留着。这一步不能撤销。"), Yes: "清掉", Danger: true},
		desk.Forget:        {Title: fixed("忘掉所有分工？"), Body: body("分工和人脉里记住的都会删掉，梳理也会停。这一步不能撤销。"), Yes: "全部忘掉", Danger: true},
		desk.AccountOn:     {Title: named("接管「%s」的抖音评论？"), Body: body("抖音可能限制自动操作的账号，风险不能排除。打开后式神会不定时看新评论，拟好回复给你看，不会自己发送。"), Yes: "接管"},
		desk.NotesStart:    {Title: fixed("开始用笔记？"), Body: body(""), Yes: "装上并开始"},
		desk.NotesConnect:  {Title: named("把笔记放进「%s」？"), Body: body(""), Yes: "接上"},
		desk.NotesNew:      {Title: fixed("在 GitHub 上建一个私有仓库？"), Body: body(""), Yes: "打开 GitHub"},
		desk.NotesRepos:    {Title: fixed("装 gh 并登录 GitHub？"), Body: body(""), Yes: "装上并登录"},
		desk.BringTake:     {Title: named("把 %s 条存进笔记？"), Body: body(""), Yes: "存进去"},
		desk.RecRead:       {Title: named("把 %s 个录音的总结交给 AI 读？"), Body: body(""), Yes: "开始读"},
		desk.RecSkip:       {Title: named("不读「%s」？"), Body: body(""), Yes: "不读"},
		desk.RecAuto:       {Title: named("以后新录音都交给 %s 读？"), Body: body(""), Yes: "打开"},
		desk.RecLocal:      {Title: func(string) string { return "录音总结只留在这台电脑？" }, Body: body(""), Yes: "不再同步"},
		desk.BringUndo:     {Title: named("撤回这次导入的 %s 条？"), Body: body(""), Yes: "撤回"},
		desk.ToolAdd:       {Title: named("装上「%s」？"), Body: body("东西从下面写的地方来，装好后会自己查一遍能不能用。"), Yes: "装上"},
		desk.ToolGuard:     {Title: fixed("以后取密码都先问你？"), Body: body("每次取密码要按触控 ID，会话用它登录网站时也一样。放进「memory」文件夹的不问。按下后密码库会锁上，要再解锁一次。"), Yes: "先问我"},
		desk.ToolRemove:    {Title: named("卸载「%s」？"), Body: body("你自己的数据留着不动，位置写在下面。"), Yes: "卸载", Danger: true},
		desk.ToolTry:       {Title: named("让 AI 试一下「%s」？"), Body: body("会开一个新会话真的去做，用你自己的 AI 额度"), Yes: "开始"},
		desk.AccountRemove: {Title: named("移除「%s」？"), Body: body("这里的评论和草稿会一起删掉。Chrome 里的登录和抖音上的内容不动，以后可以再添加。"), Yes: "移除"},
		desk.Cover:         {Title: named("接管「%s」？"), Body: body("新消息会用你的账号自动回复。你在聊天里说了话，它会让开五分钟。"), Yes: "接管"},
	},
	Done: map[desk.Verb]func(string) string{desk.HandOver: named("「%s」已交给另一个会话"),
		desk.Open: named("已打开「%s」"), desk.Close: named("已关闭「%s」，随时能开回来"),
		desk.Disallow: fixed(allowedZh.Ended), desk.DropPlugin: fixed(allowedZh.Dropped), desk.Include: fixed(allowedZh.Included), desk.RulePlain: fixed(allowedZh.Reset),
		desk.RuleBack: fixed(originZh.IsBack), desk.RuleKeep: fixed(originZh.Kept),
		desk.StayAwake: fixed(awakeZh.On), desk.MaySleep: fixed(awakeZh.Off),
		desk.Agree: fixed("已同意，会话会接着做"), desk.Refuse: fixed("已告诉会话不要做"), desk.NoticeTest: fixed(notifyZh.Tried), desk.FollowMove: fixed(followZh.Moved), desk.FollowSkip: fixed(followZh.Skipped), desk.FollowCancel: followZh.Cancelled, desk.MarkDone: fixed(dailyZh.Finished), desk.MarkOpen: fixed(dailyZh.NotFinished), desk.Reply: fixed(calmZh.Told), desk.SayWait: fixed(boardZh.Sent), desk.Later: fixed("明早 9 点再问你"),
		desk.Cover: named("已接管「%s」"), desk.Hold: named("已关掉「%s」，AI 进不去"), desk.Admit: named("AI 又可以进「%s」了"), desk.Leave: named("不再跟进「%s」"),
		desk.PickFor: fixed("已回给对方"), desk.SayFor: fixed("已回给对方"), desk.DropFor: fixed("收起了，没有回"), desk.NoAnswer: fixed("收起了，对方再说话会重新出来"),
		desk.HandSend: fixed("交接单发出去了"), desk.HandMake: fixed("在重新写了"),
		desk.SetAway: fixed("休假设好了"), desk.EndAbsence: fixed("记下了，已经回来了"), desk.EndAway: fixed("假期结束了"), desk.Unsettle: fixed("已改成不同意，会告诉会话"), desk.SeenAway: fixed("收起了"),
		desk.Appoint: fixed("设好了"), desk.Unappoint: fixed("撤掉了"),
		desk.MailCut: fixed("邮箱断开了"),
		desk.Unwatch: fixed("不等这封邮件了"), desk.ToolGuard: fixed("以后取密码会先问你"), desk.ToolFix: fixed("正在带你弄，看一下刚打开的窗口"), desk.MailStart: fixed("开始查新邮件了"),
		desk.BrowserConnect: fixed("看一下刚打开的 Chrome 窗口，连上以后点刷新"), desk.AccountOff: named("不再接管「%s」"), desk.AccountRemove: named("已移除「%s」"),
		desk.Reopen: named("「%s」的会话已重新打开"), desk.LearnAll: fixed("开始读了"), desk.StopAll: fixed("已停止"), desk.LearnAgain: fixed("开始重新数了"), desk.LearnMore: fixed("今天接着读"), desk.LearnOn: fixed("接着读了"), desk.ForgetAll: fixed("已清掉"), desk.Forget: fixed("已全部忘掉"), desk.OpenCopy: fixed("已恢复，现在全部暂停"), desk.SaveCopy: fixed("备份已存好"), desk.GoBack: fixed("已恢复，现在全部暂停"), desk.SameThing: fixed(memoryZh.SameDone), desk.OtherThing: fixed(memoryZh.OtherDone), desk.SplitThing: fixed(memoryZh.SplitDone), desk.NameWord: fixed(memoryZh.NamedWord), desk.DropWord: fixed(memoryZh.DroppedWord), desk.KeepWord: fixed(memoryZh.KeptWord), desk.ForgetThing: fixed("已忘掉"), desk.NameThing: fixed("已改名"), desk.Untie: fixed("已断开"),
	},

	OpenApp: "打开式神", Quit: "退出", MenuDuty: "值班", MenuView: "显示", MenuScenes: "演示",
	Search: "搜索或跳转…",

	Tray: func(state string, asks int) string {
		if asks > 0 {
			state += fmt.Sprintf("，%d 件事等你决定", asks)
		}
		return "式神：" + state
	},
	Scenes: map[string]string{"normal": "平常", "paused": "已暂停", "trial": "试写中", "offline": "飞书掉线", "failed": "连不上服务", "loading": "读取中", "empty": "刚装好", "nolark": "只用微信", "new": "全新的 Mac"},
	ToChat: named("要发到「%s」："),

	Ago: func(d time.Duration) string {
		switch {
		case d < 10*time.Second:
			return "刚刚"
		case d < time.Minute:
			return fmt.Sprintf("%d 秒前", int(d.Seconds()))
		case d < time.Hour:
			return fmt.Sprintf("%d 分钟前", int(d.Minutes()))
		case d < 24*time.Hour:
			return fmt.Sprintf("%d 小时前", int(d.Hours()))
		}
		return fmt.Sprintf("%d 天前", int(d.Hours()/24))
	},
}
